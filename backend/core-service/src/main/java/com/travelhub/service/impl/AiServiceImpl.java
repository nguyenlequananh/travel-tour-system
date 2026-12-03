package com.travelhub.service.impl;

import com.travelhub.dto.request.AiChatRequest;
import com.travelhub.dto.request.AiCompareRequest;
import com.travelhub.dto.request.AiCustomTourPlanRequest;
import com.travelhub.dto.response.AiChatResponse;
import com.travelhub.dto.response.AiChatResponse.RecommendedTourCard;
import com.travelhub.entity.Tour;
import com.travelhub.entity.TourDeparture;
import com.travelhub.entity.TourItinerary;
import com.travelhub.entity.TourPolicy;
import com.travelhub.enums.DepartureStatus;
import com.travelhub.enums.PolicyType;
import com.travelhub.enums.TourStatus;
import com.travelhub.repository.ReviewRepository;
import com.travelhub.repository.TourDepartureRepository;
import com.travelhub.repository.TourItineraryRepository;
import com.travelhub.repository.TourPolicyRepository;
import com.travelhub.repository.TourRepository;
import com.travelhub.service.AiService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiServiceImpl implements AiService {

    private final TourRepository tourRepository;
    private final TourDepartureRepository tourDepartureRepository;
    private final ReviewRepository reviewRepository;
    private final TourPolicyRepository tourPolicyRepository;
    private final TourItineraryRepository tourItineraryRepository;

    @Value("${gemini.api.key}")
    private String geminiApiKey;

    @Value("${gemini.api.url}")
    private String geminiApiUrl;

    private static final Pattern RECOMMENDED_TAG_PATTERN =
            Pattern.compile("\\[\\[RECOMMENDED_CODES\\s*:\\s*([^\\]]+)\\]\\]", Pattern.CASE_INSENSITIVE);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    // ================= 1. TRỢ LÝ AI CHAT KÈM THẺ TOUR TƯƠNG TÁC =================
    @Override
    @Transactional(readOnly = true)
    public AiChatResponse getAiTourAdvice(AiChatRequest request) {
        try {
            List<Tour> activeTours = tourRepository.findAll()
                    .stream()
                    .filter(t -> t.getStatus() == TourStatus.ACTIVE)
                    .toList();

            Map<String, RecommendedTourCard> cardByCode = new LinkedHashMap<>();
            StringBuilder tourContext = new StringBuilder(
                    "Danh sách các tour du lịch đang mở bán thật tại TravelHub:\n");

            for (Tour t : activeTours) {
                RecommendedTourCard card = buildTourCard(t);
                if (t.getTourCode() != null) {
                    cardByCode.put(t.getTourCode().trim().toUpperCase(), card);
                }

                String priceStr = card.getMinPrice() != null
                        ? formatVnd(card.getMinPrice())
                        : "Liên hệ";
                String nextDateStr = card.getNextDepartureDate() != null
                        ? card.getNextDepartureDate().format(DATE_FMT)
                        : "Linh hoạt";
                String ratingStr = card.getAverageRating() != null && card.getAverageRating() > 0
                        ? String.format(Locale.US, "%.1f/5 sao", card.getAverageRating())
                        : "Mới mở bán";

                tourContext.append(String.format(
                        "- Mã: %s | Tên: %s | Loại: %s | Điểm đi: %s | Điểm đến: %s | Thời gian: %dN%dĐ | Giá từ: %s | Khởi hành gần nhất: %s | Đánh giá: %s | Tóm tắt: %s\n",
                        t.getTourCode(),
                        t.getName(),
                        t.getTourType() != null ? t.getTourType().name() : "DOMESTIC",
                        t.getDepartureCity(),
                        t.getDestinationCity(),
                        t.getDurationDays(),
                        t.getDurationNights(),
                        priceStr,
                        nextDateStr,
                        ratingStr,
                        t.getSummary() != null ? t.getSummary() : ""
                ));
            }

            String prompt = String.format(
                    "Bạn là chuyên viên tư vấn du lịch AI cao cấp của TravelHub.\n" +
                    "%s\n" +
                    "Khách hàng hỏi: \"%s\"\n\n" +
                    "Yêu cầu:\n" +
                    "1. Trả lời thân thiện, súc tích, dễ đọc bằng tiếng Việt (không dùng quá nhiều ký tự markdown rườm rà).\n" +
                    "2. Gợi ý 1 đến 3 tour phù hợp nhất từ danh sách trên (chỉ dùng dữ liệu thật có trong danh sách, tuyệt đối không bịa tour hay giá).\n" +
                    "3. Nêu rõ lý do phù hợp (điểm đến, thời gian, giá vé thực tế).\n" +
                    "4. BẮT BUỘC kết thúc câu trả lời bằng ĐÚNG 1 dòng cuối cùng theo định dạng sau để hệ thống hiển thị thẻ đặt tour:\n" +
                    "[[RECOMMENDED_CODES: MA_TOUR_1, MA_TOUR_2]]\n" +
                    "(Ví dụ: [[RECOMMENDED_CODES: TOUR-DN-01, TOUR-PQ-02]]. Nếu câu hỏi chỉ là chào hỏi không liên quan tour nào thì ghi: [[RECOMMENDED_CODES: NONE]]).",
                    tourContext, request.getMessage()
            );

            String rawReply = callGeminiApi(prompt);
            List<RecommendedTourCard> recommendedCards = extractRecommendedCards(rawReply, cardByCode);
            String cleanReply = stripRecommendedTag(rawReply);

            return AiChatResponse.builder()
                    .replyMessage(cleanReply)
                    .recommendedTours(recommendedCards)
                    .build();

        } catch (Exception e) {
            log.error("Lỗi gọi Gemini AI tư vấn tour: ", e);
            return AiChatResponse.builder()
                    .replyMessage("Xin lỗi, hiện tại trợ lý AI đang bận. Bạn vui lòng thử lại sau ít phút nhé!")
                    .recommendedTours(Collections.emptyList())
                    .build();
        }
    }

    // ================= 2. SO SÁNH 2–3 TOUR THÔNG MINH BẰNG GEMINI AI =================
    @Override
    @Transactional(readOnly = true)
    public AiChatResponse compareToursWithAi(AiCompareRequest request) {
        List<Long> uniqueIds = request.getTourIds().stream().distinct().toList();
        if (uniqueIds.size() < 2 || uniqueIds.size() > 3) {
            throw new RuntimeException("Vui lòng chọn từ 2 đến 3 tour khác nhau để so sánh!");
        }

        List<Tour> tours = new ArrayList<>();
        for (Long id : uniqueIds) {
            Tour tour = tourRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy tour có ID: " + id));
            tours.add(tour);
        }

        List<RecommendedTourCard> cards = new ArrayList<>();
        StringBuilder compareContext = new StringBuilder("Thông tin chi tiết các tour cần so sánh:\n\n");

        for (int i = 0; i < tours.size(); i++) {
            Tour t = tours.get(i);
            RecommendedTourCard card = buildTourCard(t);
            cards.add(card);

            List<TourDeparture> departures = tourDepartureRepository.findAllByTourId(t.getId());
            List<TourItinerary> itineraries = tourItineraryRepository.findAllByTourId(t.getId());
            List<TourPolicy> policies = tourPolicyRepository.findAllByTourId(t.getId());

            String adultPriceStr = card.getMinPrice() != null ? formatVnd(card.getMinPrice()) : "Liên hệ";
            String childPriceStr = departures.stream()
                    .filter(d -> d.getChildPrice() != null)
                    .map(TourDeparture::getChildPrice)
                    .min(BigDecimal::compareTo)
                    .map(this::formatVnd)
                    .orElse("Liên hệ");
            String includedStr = policies.stream()
                    .filter(p -> p.getPolicyType() == PolicyType.INCLUDED)
                    .limit(3)
                    .map(TourPolicy::getContent)
                    .collect(Collectors.joining("; "));
            String highlightsStr = itineraries.stream()
                    .limit(4)
                    .map(it -> "Ngày " + it.getDayNumber() + ": " + it.getTitle())
                    .collect(Collectors.joining(" | "));

            compareContext.append(String.format(
                    "TOUR %d: [%s] %s\n" +
                    "- Loại: %s | Khởi hành: %s -> Điểm đến: %s | Thời lượng: %d ngày %d đêm\n" +
                    "- Giá người lớn từ: %s | Giá trẻ em từ: %s | Đánh giá: %.1f/5 sao\n" +
                    "- Điểm nhấn lịch trình: %s\n" +
                    "- Bao gồm nổi bật: %s\n\n",
                    i + 1,
                    t.getTourCode(),
                    t.getName(),
                    t.getTourType() != null ? t.getTourType().name() : "DOMESTIC",
                    t.getDepartureCity(),
                    t.getDestinationCity(),
                    t.getDurationDays(),
                    t.getDurationNights(),
                    adultPriceStr,
                    childPriceStr,
                    card.getAverageRating() != null ? card.getAverageRating() : 0.0,
                    highlightsStr.isEmpty() ? (t.getSummary() != null ? t.getSummary() : "Đang cập nhật") : highlightsStr,
                    includedStr.isEmpty() ? "Theo tiêu chuẩn TravelHub" : includedStr
            ));
        }

        String userCriteria = (request.getCriteria() != null && !request.getCriteria().isBlank())
                ? request.getCriteria().trim()
                : "Khách hàng chưa nêu tiêu chí cụ thể — hãy phân tích khách quan cho từng nhóm nhu cầu (tiết kiệm, gia đình, trải nghiệm cao cấp).";

        String prompt = String.format(
                "Bạn là chuyên gia tư vấn so sánh tour du lịch của TravelHub.\n\n" +
                "%s" +
                "Nhu cầu / Tiêu chí ưu tiên của khách hàng: \"%s\"\n\n" +
                "Hãy viết bài phân tích so sánh thật súc tích, rõ ràng bằng tiếng Việt theo đúng 3 phần ngắn gọn:\n" +
                "1. Điểm nổi bật & Khác biệt chính (giá cả, thời gian, phong cách trải nghiệm của từng tour).\n" +
                "2. Kết luận: Nên chọn tour nào? (chỉ rõ tên tour phù hợp nhất với tiêu chí của khách và lý do).\n" +
                "3. Mẹo nhỏ trước khi đặt (chú ý giấy tờ, ngân sách hoặc thời điểm đi).\n" +
                "Trình bày gọn gàng, tối đa 220 từ, không bịa thông tin ngoài dữ liệu cung cấp.",
                compareContext, userCriteria
        );

        try {
            String aiReply = callGeminiApi(prompt);
            return AiChatResponse.builder()
                    .replyMessage(aiReply)
                    .recommendedTours(cards)
                    .build();
        } catch (Exception e) {
            log.error("Lỗi gọi Gemini AI so sánh tour: ", e);
            return AiChatResponse.builder()
                    .replyMessage("Hiện tại trợ lý AI đang bận, bạn có thể đối chiếu trực tiếp bảng giá và chính sách các tour ngay phía trên nhé!")
                    .recommendedTours(cards)
                    .build();
        }
    }

    // ================= 3. PHÁC THẢO LỊCH TRÌNH & DỰ TRÙ CHI PHÍ TOUR ĐOÀN B2B =================
    @Override
    @Transactional(readOnly = true)
    public AiChatResponse generateCustomTourPlan(AiCustomTourPlanRequest request) {
        String destination = request.getDestination().trim();
        int days = request.getDurationDays();
        int nights = Math.max(0, days - 1);
        int guests = request.getGuests();

        String budgetPerPersonStr = request.getBudgetPerPerson() != null
                ? formatVnd(request.getBudgetPerPerson())
                : "Linh hoạt theo tiêu chuẩn doanh nghiệp";
        String totalBudgetStr = request.getBudgetPerPerson() != null
                ? formatVnd(request.getBudgetPerPerson().multiply(BigDecimal.valueOf(guests)))
                : "Báo giá sau khi chốt phương án";
        String specialReq = (request.getSpecialRequirements() != null && !request.getSpecialRequirements().isBlank())
                ? request.getSpecialRequirements().trim()
                : "Kết hợp tham quan, gắn kết đội nhóm (Team Building) và tiệc Gala Dinner";

        // Tìm thêm 1-2 tour mở bán thật cùng điểm đến để khách tham khảo (nếu có)
        String destLower = destination.toLowerCase();
        List<RecommendedTourCard> relatedTours = tourRepository.findAll().stream()
                .filter(t -> t.getStatus() == TourStatus.ACTIVE)
                .filter(t -> (t.getDestinationCity() != null && destLower.contains(t.getDestinationCity().toLowerCase()))
                        || (t.getName() != null && t.getName().toLowerCase().contains(destLower))
                        || (t.getDestinationCity() != null && t.getDestinationCity().toLowerCase().contains(destLower)))
                .limit(2)
                .map(this::buildTourCard)
                .toList();

        String prompt = String.format(
                "Bạn là Giám đốc điều hành Tour Doanh nghiệp (MICE / Team Building) của TravelHub.\n" +
                "Hãy phác thảo nhanh phương án Tour Đoàn riêng cho yêu cầu sau:\n" +
                "- Điểm đến: %s\n" +
                "- Thời lượng: %d ngày %d đêm\n" +
                "- Quy mô đoàn: %d khách\n" +
                "- Ngân sách dự kiến: %s / khách (Tổng đoàn khoảng: %s)\n" +
                "- Yêu cầu đặc biệt: %s\n\n" +
                "Hãy trình bày ngắn gọn, chuyên nghiệp bằng tiếng Việt theo đúng 3 mục rõ ràng (tối đa 280 từ):\n" +
                "1. LỊCH TRÌNH ĐỀ XUẤT (%dN%dĐ): Tóm tắt Sáng/Chiều/Tối nổi bật từng ngày (từ Ngày 1 đến Ngày %d).\n" +
                "2. DỰ TRÙ PHÂN BỔ NGÂN SÁCH / KHÁCH: Chia tỷ lệ hợp lý (Lưu trú, Ăn uống & Gala, Vận chuyển & Vé tham quan, Team Building & Dự phòng).\n" +
                "3. GỢI Ý TỐI ƯU CHO ĐOÀN %d KHÁCH: 2 lưu ý thực tế về xe/khách sạn hoặc hoạt động gắn kết.",
                destination, days, nights, guests, budgetPerPersonStr, totalBudgetStr, specialReq,
                days, nights, days, guests
        );

        try {
            String aiPlan = callGeminiApi(prompt);
            return AiChatResponse.builder()
                    .replyMessage(aiPlan)
                    .recommendedTours(relatedTours)
                    .build();
        } catch (Exception e) {
            log.error("Lỗi gọi Gemini AI phác thảo tour đoàn: ", e);
            return AiChatResponse.builder()
                    .replyMessage("Hiện tại trợ lý AI đang bận. Bạn vẫn có thể gửi trực tiếp form bên trên để chuyên viên B2B của TravelHub lên phương án chi tiết trong 2 giờ nhé!")
                    .recommendedTours(relatedTours)
                    .build();
        }
    }

    // ================= HELPER NỘI BỘ =================

    private RecommendedTourCard buildTourCard(Tour tour) {
        List<TourDeparture> departures = tourDepartureRepository.findAllByTourId(tour.getId());
        LocalDate today = LocalDate.now();

        List<TourDeparture> openUpcoming = departures.stream()
                .filter(d -> d.getStatus() == DepartureStatus.OPEN
                        && d.getDepartureDate() != null
                        && !d.getDepartureDate().isBefore(today))
                .toList();

        List<TourDeparture> sourceDeps = openUpcoming.isEmpty() ? departures : openUpcoming;

        BigDecimal minPrice = sourceDeps.stream()
                .map(TourDeparture::getAdultPrice)
                .filter(Objects::nonNull)
                .min(BigDecimal::compareTo)
                .orElse(null);

        LocalDate nextDate = sourceDeps.stream()
                .map(TourDeparture::getDepartureDate)
                .filter(Objects::nonNull)
                .min(LocalDate::compareTo)
                .orElse(null);

        Double avgRating = reviewRepository.getAverageRatingByTourId(tour.getId());

        return RecommendedTourCard.builder()
                .id(tour.getId())
                .tourCode(tour.getTourCode())
                .name(tour.getName())
                .featuredImage(tour.getFeaturedImage())
                .departureCity(tour.getDepartureCity())
                .destinationCity(tour.getDestinationCity())
                .durationDays(tour.getDurationDays())
                .durationNights(tour.getDurationNights())
                .tourType(tour.getTourType() != null ? tour.getTourType().name() : "DOMESTIC")
                .minPrice(minPrice)
                .nextDepartureDate(nextDate)
                .averageRating(avgRating != null ? Math.round(avgRating * 10.0) / 10.0 : 0.0)
                .build();
    }

    List<RecommendedTourCard> extractRecommendedCards(String rawReply, Map<String, RecommendedTourCard> cardByCode) {
        if (rawReply == null || cardByCode.isEmpty()) {
            return Collections.emptyList();
        }

        List<RecommendedTourCard> result = new ArrayList<>();
        Set<Long> addedIds = new HashSet<>();

        // Ưu tiên 1: đọc chính xác từ tag [[RECOMMENDED_CODES: ...]]
        Matcher matcher = RECOMMENDED_TAG_PATTERN.matcher(rawReply);
        if (matcher.find()) {
            String rawCodes = matcher.group(1).trim();
            if ("NONE".equalsIgnoreCase(rawCodes)) {
                return Collections.emptyList();
            }
            String[] parts = rawCodes.split("[,;\\s]+");
            for (String code : parts) {
                String cleanCode = code.trim().toUpperCase().replaceAll("[^A-Z0-9-]", "");
                RecommendedTourCard card = cardByCode.get(cleanCode);
                if (card != null && addedIds.add(card.getId())) {
                    result.add(card);
                    if (result.size() >= 3) break;
                }
            }
            return result;
        }

        // Ưu tiên 2 (Fallback): quét mã tour xuất hiện tự nhiên trong nội dung trả lời của AI
        String upperReply = rawReply.toUpperCase();
        for (Map.Entry<String, RecommendedTourCard> entry : cardByCode.entrySet()) {
            if (upperReply.contains(entry.getKey()) && addedIds.add(entry.getValue().getId())) {
                result.add(entry.getValue());
                if (result.size() >= 3) break;
            }
        }
        return result;
    }

    String stripRecommendedTag(String rawReply) {
        if (rawReply == null) return "";
        return RECOMMENDED_TAG_PATTERN.matcher(rawReply).replaceAll("").trim();
    }

    @SuppressWarnings("unchecked")
    private String callGeminiApi(String prompt) {
        Map<String, Object> requestMap = new HashMap<>();
        Map<String, Object> partMap = new HashMap<>();
        partMap.put("text", prompt);
        Map<String, Object>[] partsArray = new Map[]{partMap};
        Map<String, Object> contentMap = new HashMap<>();
        contentMap.put("parts", partsArray);
        requestMap.put("contents", new Map[]{contentMap});

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("x-goog-api-key", geminiApiKey);

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(requestMap, headers);
        RestTemplate restTemplate = new RestTemplate();

        ResponseEntity<Map> responseEntity = restTemplate.postForEntity(geminiApiUrl, entity, Map.class);
        Map<String, Object> apiResponse = responseEntity.getBody();
        return extractTextFromGeminiResponse(apiResponse);
    }

    @SuppressWarnings("unchecked")
    private String extractTextFromGeminiResponse(Map<String, Object> response) {
        try {
            List<Map<String, Object>> candidatesList = (List<Map<String, Object>>) response.get("candidates");
            Map<String, Object> firstCandidate = candidatesList.get(0);
            Map<String, Object> content = (Map<String, Object>) firstCandidate.get("content");
            List<Map<String, Object>> parts = (List<Map<String, Object>>) content.get("parts");
            Map<String, Object> firstPart = parts.get(0);
            return (String) firstPart.get("text");
        } catch (Exception e) {
            return "Xin lỗi, tôi chưa hiểu rõ yêu cầu của bạn lắm!";
        }
    }

    private String formatVnd(BigDecimal amount) {
        NumberFormat nf = NumberFormat.getInstance(new Locale("vi", "VN"));
        return nf.format(amount) + " đ";
    }
}
