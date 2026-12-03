# Tài Liệu Đọc Hiểu Code & Luồng Xử Lý Backend — TravelHub

> **Mục tiêu tài liệu**: Giúp bạn nắm chắc **100% luồng code Backend của 8 chức năng trọng tâm sẽ Demo**. Mỗi luồng đều ghi rõ: **Đường đi từ Controller → Service → Repository/DB**, **File & số dòng chính xác**, **Đối tượng/Annotation dùng để làm gì**, và **Câu hỏi "Nếu thầy yêu cầu sửa 1 xíu tại chỗ thì sửa ở đâu?"**.

---

## Luồng 1 — API Gateway (WebFlux/Netty), Eureka & Bảo mật JWT tập trung

### 1.1. Đường đi của Request
```text
React Frontend (:5173)
  │  Mọi API đều gọi vào 1 cổng duy nhất: http://localhost:8088
  ▼
API Gateway (:8088 — Spring WebFlux / Netty)
  ├─► Bước 1: AdminEmailLogAuthFilter (GlobalFilter, order = -1)
  │     • Nếu path != /api/v1/email-logs/**  ──► cho đi qua luôn (để core-service tự check Spring Security)
  │     • Nếu method == OPTIONS (CORS)       ──► cho đi qua luôn
  │     • Nếu path == /api/v1/email-logs/**  ──► tách "Bearer <token>", verify chữ ký bằng JWT_SECRET,
  │                                              kiểm tra claim roles.contains("ROLE_ADMIN")
  │                                              - Thiếu/sai/hết hạn token ──► chặn ngay 401 Unauthorized
  │                                              - Token Customer/Guide    ──► chặn ngay 403 Forbidden
  │                                              - Token Admin hợp lệ      ──► đi tiếp
  ├─► Bước 2: Tra danh bạ Eureka Server (:8761) qua tiền tố lb://
  │     • /api/v1/email-logs/** ──► lb://NOTIFICATION-SERVICE (:8082)
  │     • /api/v1/**, /ws/**, /oauth2/** ──► lb://CORE-SERVICE (:8081)
```

### 1.2. File & Dòng code quan trọng
- **`backend/api-gateway/src/main/resources/application.yml`**: Cấu hình `server.port: 8088`, danh sách `routes` (`lb://NOTIFICATION-SERVICE` đặt **trước** `lb://CORE-SERVICE` vì `/api/v1/email-logs/**` cụ thể hơn `/api/v1/**`), `globalcors` + `DedupeResponseHeader` (chống trùng header CORS).
- **`backend/api-gateway/src/main/java/com/travelhub/gateway/filter/AdminEmailLogAuthFilter.java`**:
  - **Dòng 24**: `implements GlobalFilter, Ordered` — bộ lọc toàn cục chạy cho mọi request đi qua Gateway.
  - **Dòng 30**: Trả về `Mono<Void>` — đây là kiểu dữ liệu Reactive (Non-blocking) của **Spring WebFlux**.
  - **Dòng 39–41**: Bỏ qua `HttpMethod.OPTIONS` để trình duyệt gửi CORS Preflight không bị chặn `401`.
  - **Dòng 53–58**: Dùng `Jwts.parserBuilder().setSigningKey(...).parseClaimsJws(token)` với chung khóa `JWT_SECRET` (nạp từ `.env` qua `@Value("${jwt.secret}")`) để xác minh chữ ký chống giả mạo.
  - **Dòng 61–65**: Đọc `claims.get("roles", List.class)` kiểm tra `ROLE_ADMIN` → **không cần truy vấn DB**.
  - **Dòng 86–88**: `getOrder()` trả về `-1` để Filter này **luôn chạy trước** bước định tuyến sang `notification-service`.

### 1.3. Đối tượng / Khái niệm thầy hay hỏi
- **Tại sao dùng `WebFlux / Netty` cho Gateway mà không dùng `Tomcat`?** → Gateway chỉ làm nhiệm vụ I/O mạng (kiểm tra header + đẩy request đi), Netty chạy Non-blocking Event Loop chịu tải hàng nghìn kết nối đồng thời với rất ít RAM.
- **Tại sao phải đặt route `NOTIFICATION-SERVICE` trước `CORE-SERVICE`?** → Vì Spring Cloud Gateway khớp route từ trên xuống dưới; nếu đặt `/api/v1/**` lên trước thì `/api/v1/email-logs` sẽ bị hút nhầm sang `core-service` (lỗi 404).

### 1.4. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Muốn cho cả `ROLE_GUIDE` xem được nhật ký email?"* → Sửa **dòng 62** `AdminEmailLogAuthFilter.java`: thêm `&& !roles.contains("ROLE_GUIDE")`.
- *"Muốn thêm 1 Microservice thứ 5 (VD `ai-service`)?"* → Chỉ cần thêm 1 block `- id: ai-service-route`, `uri: lb://AI-SERVICE`, `predicates: Path=/api/v1/ai/**` vào `application.yml` (đặt **trước** `core-service-route`).

---

## Luồng 2 — Đặt Tour, Chống Bán Vượt Chỗ (`PESSIMISTIC_WRITE`) & Tự Hủy Quá Hạn 15 Phút

### 2.1. Đường đi của Request
```text
POST /api/v1/bookings  ──► CustomerBookingController.createBooking (dòng 28)
  │
  ▼
BookingServiceImpl.createBooking (dòng 98)  [@Transactional(rollbackFor = Exception.class)]
  1. Tìm User (dòng 102)
  2. Tìm & KHÓA CỨNG dòng TourDeparture bằng findByWithLock(departureId) (dòng 105)
     └── SQL thật gửi MariaDB: SELECT ... FROM tour_departures WHERE id = ? FOR UPDATE
  3. Kiểm tra ngày khởi hành chưa qua (dòng 109) & status == OPEN (dòng 114)
  4. Kiểm tra totalGuest <= availableSeats (dòng 120)
  5. Trừ ghế: availableSeats -= totalGuest; nếu về 0 -> đổi status = SOLD_OUT (dòng 125–129)
  6. Kiểm tra Voucher (hạn dùng, usedCount < usageLimit, isActive) & tính giá từng hành khách + phụ thu phòng đơn (dòng 132–232)
  7. Lưu Booking (PENDING / UNPAID) + BookingPassenger
  8. Producer đẩy JSON BookingEmailMessage vào RabbitMQ queue "booking_email_queue" (dòng 243–253)
  9. Bắn thông báo WebSocket Real-time lên /topic/admin/notifications (dòng 256–264)
  └── Kết thúc hàm -> Spring COMMIT transaction -> MariaDB nhả khóa FOR UPDATE cho luồng kế tiếp!
```

### 2.2. File & Dòng code quan trọng
- **`TourDepartureRepository.java` (dòng 22–24)**:
  ```java
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT d FROM TourDeparture d WHERE d.id = :id")
  Optional<TourDeparture> findByWithLock(@Param("id") Long id);
  ```
- **`BookingServiceImpl.java`**:
  - **Dòng 98**: `@Transactional(rollbackFor = Exception.class)` — nếu bất kỳ bước nào ném lỗi (hết ghế, sai voucher, lỗi lưu hành khách...), **toàn bộ số ghế đã trừ tự động ROLLBACK nguyên vẹn** (đã được chứng minh bằng `@MockitoSpyBean` trong Integration Test!).
  - **Dòng 105**: Gọi `findByWithLock` lấy khóa bi quan.
  - **Dòng 125–129**: Trừ ghế và tự đổi `DepartureStatus.SOLD_OUT` khi `availableSeats == 0`.
  - **Dòng 215–218**: Áp trần `maxDiscountAmount` khi giảm giá theo `%` (không để giảm vượt mức tối đa).
- **`BookingScheduler.java`**:
  - **Dòng 26–57 (`autoCancelExpiredBookings`)**: `@Scheduled(fixedRate = 60000)` chạy mỗi **60 giây**, tìm đơn `PENDING + UNPAID` tạo quá **15 phút** (`LocalDateTime.now().minusMinutes(15)` ở **dòng 29**), chuyển thành `CANCELLED`, cộng trả ghế vào `availableSeats` (**dòng 46**) và tự mở lại `OPEN` nếu trước đó bị `SOLD_OUT` (**dòng 48–51**).
  - **Dòng 59–80 (`autoClosePastDepartures`)**: `@Scheduled(cron = "0 0 0 * * ?")` chạy lúc **00:00 mỗi đêm** để tự khóa sổ (`CLOSED`) các chuyến đã qua ngày khởi hành.

### 2.3. Tại sao chọn Khóa bi quan (`PESSIMISTIC_WRITE`) thay vì Khóa lạc quan (`@Version`)?
- Khi 10 khách cùng tranh nhau 3 ghế cuối (xung đột ghi rất cao), **Optimistic Lock (`@Version`)** sẽ cho 10 luồng cùng đọc rồi 9 luồng bị văng `OptimisticLockException` phải viết logic retry phức tạp; còn **Pessimistic Lock (`FOR UPDATE`)** xếp hàng tuần tự ngay tại MariaDB nên **3 luồng đầu lần lượt thắng gọn gàng, 7 luồng sau đọc đúng số ghế = 0 và nhận thông báo hết chỗ sạch sẽ**!

### 2.4. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Đổi thời gian giữ chỗ từ 15 phút lên 30 phút?"* → Sửa **dòng 29** `BookingScheduler.java`: `minusMinutes(15)` → `minusMinutes(30)` (và sửa tương ứng `cld.add(Calendar.MINUTE, 15)` tại **dòng 71** `VnPayServiceImpl.java`).
- *"Muốn kiểm tra xem không dùng Lock thì sao?"* → Nếu đổi `findByWithLock` (dòng 105) thành `findById` thường rồi bắn Tool Python 10 luồng, nhiều luồng cùng đọc thấy `availableSeats = 6` và trừ chồng lên nhau dẫn tới bán vượt chỗ (Lost Update)!

---

## Luồng 3 — Giao tiếp Bất đồng bộ RabbitMQ (Retry 3x + DLQ) & Notification Service

### 3.1. Đường đi của Bản tin (Event-Driven)
```text
core-service (:8081 — Producer)
  │  rabbitTemplate.convertAndSend("booking_email_queue", BookingEmailMessage)
  │  (chuyển Java Object -> JSON nhờ Jackson2JsonMessageConverter, gắn header __TypeId__)
  ▼
RabbitMQ Server (:5672)
  │  Hàng đợi bền vững (durable = true): booking_email_queue / refund_email_queue
  ▼
notification-service (:8082 — Consumer độc lập)
  │  @RabbitListener lắng nghe trong BookingEmailConsumer (dòng 21) / RefundEmailConsumer
  ▼
EmailServiceImpl.sendBookingConfirmationEmail (dòng 31–53)
  ├─► Thành công: JavaMailSender gửi HTML Gmail -> saveLog(..., "SENT", null) vào travel_notification_db.email_logs
  └─► Thất bại (mất mạng/sai SMTP):
        1. Vẫn saveLog(..., "FAILED", e.getMessage()) (dòng 48–49)
        2. Ném lại RuntimeException (dòng 51) để kích hoạt cơ chế Retry 3 lần (3s -> 6s -> 10s)
        3. Sau 3 lần vẫn lỗi -> RepublishMessageRecoverer (RabbitMQConfig dòng 76–87)
           đẩy tin nhắn sang travelhub_dead_letter_exchange -> booking_email_dlq / refund_email_dlq!
```

### 3.2. File & Dòng code quan trọng
- **`core-service` — `BookingServiceImpl.java` (dòng 243–253)** & **`BookingCancellationServiceImpl.java` (dòng 174–184)**: Chỉ đẩy tin nhắn lên RabbitMQ (đã gỡ bỏ toàn bộ Consumer khỏi `core-service`).
- **`notification-service` — `RabbitMQConfig.java`**:
  - **Dòng 30–38**: Khai báo 2 Queue chính (`durable = true` để không mất tin khi restart RabbitMQ).
  - **Dòng 40–67**: Khai báo `DirectExchange` DLX + 2 hàng đợi lỗi `booking_email_dlq`, `refund_email_dlq` và `Binding`.
  - **Dòng 70–72**: `Jackson2JsonMessageConverter` — **Lý do 2 service phải giữ trùng package `com.travelhub.dto.message`**: vì Spring AMQP gắn tên class vào header `__TypeId__`, trùng package thì Consumer tự deserialize thẳng về đúng object `BookingEmailMessage`!
  - **Dòng 76–87**: `RepublishMessageRecoverer` tùy biến `doSend` kiểm tra tin lỗi đến từ queue nào (`booking` hay `refund`) để điều hướng đúng sang `booking_email_dlq` hoặc `refund_email_dlq`.
- **`notification-service` — `EmailServiceImpl.java`**:
  - **Dòng 31–53 & 56–78**: Gửi HTML email bằng `JavaMailSender` + `MimeMessageHelper(..., "UTF-8")` và ghi nhận kết quả (`SENT` / `FAILED`) vào DB riêng `travel_notification_db` (bảng `email_logs`, liên kết mềm bằng `booking_code`, **không FK chéo DB**).
- **`notification-service` — `application.properties`**: Cấu hình chính sách Retry (`max-attempts=3`, `initial-interval=3000`, `multiplier=2.0`, `max-interval=10000`).

### 3.3. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Đổi số lần Retry từ 3 lên 5 lần?"* → Sửa `spring.rabbitmq.listener.simple.retry.max-attempts=5` trong `backend/notification-service/src/main/resources/application.properties`.
- *"Nếu không ném lại `RuntimeException` ở dòng 51 `EmailServiceImpl.java` thì sao?"* → RabbitMQ sẽ tưởng Consumer đã xử lý thành công (gửi ACK), nên sẽ **không Retry và không đẩy vào DLQ**!

---

## Luồng 4 — Thanh toán VNPay Sandbox & Xác thực Chữ ký HMAC-SHA512

### 4.1. Đường đi của Request
```text
1. Tạo Link thanh toán: POST /api/v1/payments/vnpay/create
   ──► VnPayServiceImpl.createPaymentUrl (dòng 39–113)
       • Kiểm tra đơn chưa PAID và chưa CANCELLED (dòng 43–49)
       • Nhân 100 số tiền theo chuẩn VNPay (dòng 51)
       • Gán vnp_TxnRef = booking.getBookingCode() (dòng 59)
       • Sắp xếp toàn bộ key tham số theo thứ tự alphabet A->Z (dòng 76–77 — BẮT BUỘC của VNPay)
       • Băm HMAC-SHA512 với VNPAY_HASH_SECRET (dòng 109) -> ghép &vnp_SecureHash=... trả URL

2. Xác thực Callback từ VNPay: GET /api/v1/payments/vnpay-callback
   ──► VnPayServiceImpl.processPaymentCallback (dòng 117–226) [@Transactional]
       • Tách vnp_SecureHash ra khỏi Map tham số (dòng 125–129)
       • Sắp xếp A->Z và băm lại HMAC-SHA512 -> đối chiếu equalsIgnoreCase (dòng 154–160)
         (Nếu khách tự sửa URL trên trình duyệt -> chữ ký lệch -> trả false ngay!)
       • Chống xử lý lặp (Idempotency) ở dòng 170:
         if (booking.getPaymentStatus() == PAID || paymentRepository.existsByTransactionCode("VNP-" + transactionNo)) return true;
       • Nếu vnp_ResponseCode == "00" (dòng 174):
         - Đổi Booking -> PAID + CONFIRMED (dòng 176–178)
         - Lưu Payment status = SUCCESS (dòng 180–190)
         - Bắn WebSocket real-time tới cả Khách (/queue/notifications) và Admin (/topic/admin/notifications) (dòng 191–207)
       • Nếu khác "00" (hủy/lỗi thẻ): Lưu Payment status = FAILED, giữ nguyên Booking UNPAID (dòng 209–225).
```

### 4.2. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Tại sao phải nhân `100` ở dòng 51?"* → Theo tài liệu API VNPay v2.1.0, VNPay quy định bỏ phần thập phân bằng cách nhân 100 (VD `1.000.000 VNĐ` phải gửi `100000000`).
- *"Khách bấm F5 trang `/payment-callback` 5 lần có bị tạo 5 dòng Payment không?"* → Không, vì **dòng 170** kiểm tra `PAID` và `existsByTransactionCode`, đồng thời cột `transaction_code` có ràng buộc `UNIQUE` ở DB.

---

## Luồng 5 — Hủy Tour Tự Động Tính Phí Phạt & Duyệt Hoàn Tiền

### 5.1. File & Dòng code quan trọng — `BookingCancellationServiceImpl.java`
1. **Khách gửi yêu cầu hủy (`requestCancellation`, dòng 68–145)**:
   - Kiểm tra chưa hủy, chưa hoàn thành, chưa có đơn hủy trùng (**dòng 71–80**).
   - **Khóa dòng `TourDeparture` bằng `findByWithLock`** (**dòng 81**) để cộng trả ghế an toàn tránh xung đột với người đang đặt mới!
   - Tính số ngày trước ngày khởi hành bằng `ChronoUnit.DAYS.between(today, departureDate)` (**dòng 91**) và áp khung phạt tự động (**dòng 93–102**):
     - `>= 15 ngày`: phạt `0%` (hoàn 100%)
     - `7 – 14 ngày`: phạt `30%`
     - `3 – 6 ngày`: phạt `70%`
     - `< 3 ngày`: phạt `100%`
   - Nếu đơn chưa thanh toán (`UNPAID`): tiền hoàn = `0đ` (**dòng 111–113**) và tự đặt trạng thái `APPROVED` (**dòng 132–133**); ngược lại đặt `PENDING` chờ Admin duyệt hoàn tiền.
   - Cộng trả `totalPassengers` vào `availableSeats`, mở lại `OPEN` nếu đang `SOLD_OUT` (**dòng 116–120**).
   - Bắn thông báo WebSocket khẩn tới Admin `/topic/admin/notifications` (**dòng 135–142**).
2. **Admin xác nhận hoàn tiền (`confirmRefund`, dòng 149–187)**:
   - Đổi `cancellation.status = REFUNDED` (**dòng 158**) và `booking.paymentStatus = REFUNDED` (**dòng 162**).
   - Bắn WebSocket báo cho Khách (**dòng 164–172**).
   - Đẩy `RefundEmailMessage` sang RabbitMQ `refund_email_queue` (**dòng 174–184**) để `notification-service` gửi email biên lai hoàn tiền và ghi `email_logs`!

### 5.2. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Đổi chính sách miễn phí hủy từ trước 15 ngày xuống còn trước 10 ngày?"* → Sửa **dòng 94** `if (daysBeforeDeparture >= 10)`.

---

## Luồng 6 — Spring Batch 6 Import CSV (`Chunk + Skip`) & Bảng Lịch Khởi Hành Tổng (`JOIN FETCH`)

### 6.1. Dây chuyền Spring Batch 6 (3 mắt xích)
```text
POST /api/v1/admin/batch/departures/import (MultipartFile .csv)
  ──► BatchImportServiceImpl (lưu file tạm + truyền filePath & runId vào JobParameters -> gọi JobOperator/JobLauncher)
       │
       ▼ [DepartureBatchConfig.java]
       1. ItemReader (dòng 40–51): FlatFileItemReader đọc CSV UTF-8, bỏ qua dòng tiêu đề (linesToSkip(1)),
          ánh xạ 6 cột: tourCode, departureDate, adultPrice, childPrice, singleRoomSupplement, maxSeats -> DepartureCsvRow.
       2. ItemProcessor (DepartureItemProcessor.java dòng 26–93):
          • Loại bỏ ký tự BOM (\uFEFF) đầu file UTF-8 (dòng 28)
          • Tra Tour theo tourCode (sai mã -> ném IllegalArgumentException -> bị Skip!)
          • Parse ngày YYYY-MM-DD & chặn ngày quá khứ (dòng 42–49)
          • Kiểm tra giá > 0, maxSeats >= 1 (dòng 64–75)
          • Tự tính returnDate = departureDate.plusDays(durationDays - 1) (dòng 80)
          • Gán availableSeats = maxSeats, status = OPEN (dòng 90–91)
       3. ItemWriter (dòng 55–57): Gom từng lô 10 dòng hợp lệ (.chunk(10) ở dòng 92) rồi saveAll xuống MariaDB!
       4. Fault-Tolerant Skip + SkipListener (dòng 62–100):
          .faultTolerant().skip(Exception.class).skipLimit(100)
          -> Dòng lỗi được bỏ qua (không hủy cả file!) và gom lý do chi tiết vào BatchErrorCollector theo runId trả về UI!
```

### 6.2. Bảng Điều phối Lịch Khởi Hành Tổng (`GET /api/v1/admin/departures`)
- **`TourDepartureRepository.java`**: Dùng `@Query("SELECT d FROM TourDeparture d JOIN FETCH d.tour ORDER BY d.departureDate ASC, d.id ASC")` — **`JOIN FETCH`** giúp Hibernate tải luôn đối tượng `Tour` trong **1 câu SQL duy nhất**, tránh hoàn toàn bài toán **N+1 Query**!
- **`TourDepartureServiceImpl.java` (`getAllDepartures`)**: Sắp xếp chuyến sắp đi (`>= hôm nay`) gần nhất lên đầu, chuyến đã qua xuống dưới, rồi gọi `tourGuideRepository.findByDepartureIdAndIsLeadGuideTrue(...)` để hiển thị tên & SĐT Trưởng đoàn (`⭐`).

### 6.3. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Đổi kích thước lô (chunk) từ 10 lên 50 dòng?"* → Sửa `.chunk(50)` ở **dòng 92** `DepartureBatchConfig.java`.
- *"Đổi giới hạn bỏ qua dòng lỗi tối đa lên 500?"* → Sửa `.skipLimit(500)` ở **dòng 99** `DepartureBatchConfig.java`.

---

## Luồng 7 — Trợ Lý Gemini AI Thế Hệ 2 (3 Chức Năng Trong `AiServiceImpl.java`)

### 7.1. Nguyên lý chung: **SQL-based Context Injection + Grounding**
- Chính **Backend (`AiServiceImpl`)** đọc dữ liệu thật từ MariaDB (Gemini **không** tự kết nối DB).
- Gọi API `gemini-2.5-flash` bằng `RestTemplate` + header `x-goog-api-key` (**dòng 353–370**).

### 7.2. Chi tiết 3 Endpoint trong `AiChatController.java` → `AiServiceImpl.java`
1. **Chat kèm Thẻ Tour bấm đặt ngay (`POST /api/v1/ai/chat` → `getAiTourAdvice`, dòng 60–129)**:
   - Đọc tất cả tour `ACTIVE`, gọi `buildTourCard(t)` lấy `minPrice` từ `tour_departures`, `nextDepartureDate`, và `averageRating` từ `reviews`.
   - Đưa vào Prompt kèm yêu cầu kết thúc bằng dòng tag ẩn `[[RECOMMENDED_CODES: TOUR-DN-01, ...]]`.
   - `extractRecommendedCards` (**dòng 320–350**): Dùng Regex đọc tag ẩn (có fallback tự quét mã tour trong văn bản nếu AI quên gắn tag) rồi **tra ngược trong Map dữ liệu thật từ DB** (tối đa 3 thẻ) — **chống AI bịa giá / bịa link**!
   - `stripRecommendedTag` (**dòng 352–355**): Xóa dòng tag kỹ thuật để khách chỉ thấy văn bản tự nhiên.
2. **So sánh 2–3 Tour (`POST /api/v1/ai/compare` → `compareToursWithAi`, dòng 133–234)**:
   - Xác thực `2 <= uniqueIds.size() <= 3`, nạp đủ giá NL/TE, lịch trình từng ngày, chính sách `INCLUDED`, số sao + tiêu chí `criteria` của khách → gửi Gemini viết phân tích gọn 3 phần.
3. **Phác thảo Tour Khách Đoàn B2B (`POST /api/v1/ai/plan-custom-tour` → `generateCustomTourPlan`, dòng 238–289)**:
   - Nhận điểm đến, số ngày, số khách, ngân sách/người, yêu cầu đặc biệt → tính tổng ngân sách đoàn, tìm thêm 1–2 tour ghép mở bán thật cùng điểm đến → gọi Gemini dựng lịch trình + dự trù phân bổ chi phí.

### 7.3. Nếu thầy yêu cầu sửa nhanh tại chỗ
- *"Cho phép hiển thị tối đa 5 thẻ tour gợi ý thay vì 3?"* → Sửa `if (result.size() >= 3)` thành `>= 5` trong `extractRecommendedCards` của `AiServiceImpl.java`.
- *"Đổi sang model Gemini khác?"* → Chỉ cần sửa biến `GEMINI_API_URL` trong file `.env` ở thư mục gốc (không cần sửa code Java!).

---

## Luồng 8 — Hướng Dẫn Viên (`/guide`), Vé Điện Tử PDF Tiếng Việt & Báo Cáo Excel

### 8.1. Điều hành Hướng dẫn viên (`GuideServiceImpl.java`)
- **`getMyAssignedDepartures` (dòng 33–94)**: Kiểm tra tài khoản có quyền `ROLE_GUIDE`/`ROLE_ADMIN`, lấy các chuyến trong `tour_guides`, đếm tổng hành khách từ đơn `CONFIRMED/COMPLETED`, và sắp xếp **chuyến sắp đi (`>= hôm nay`) gần nhất lên trên**, chuyến đã qua xếp bên dưới.
- **`getDeparturePassengers` (dòng 101–164)**:
  - **Bảo mật tầng dữ liệu (dòng 117–120)**: Kiểm tra `tourGuideRepository.existsByDepartureIdAndGuideId(departureId, guide.getId())` — **HDV không thể xem trộm danh sách khách của chuyến mình không được phân công!**
  - **Trải phẳng (Flatten) hành khách** từ các đơn đã xác nhận (**dòng 126–150**).
  - **Thuật toán sắp xếp điểm danh (dòng 153–161)**: Dùng `Comparator.comparing(getPickupTime, Comparator.nullsLast(...)).thenComparing(getBookingCode)` → khách đón giờ sớm (`05:00`) đứng trên, đón trễ (`05:45`) đứng giữa, khách **Tự túc (`pickupTime == null`) tự động đẩy xuống cuối**, khách chung mã đơn đứng sát nhau!

### 8.2. Xuất Vé PDF Tiếng Việt Chuẩn Unicode & Excel (`ExportServiceImpl.java`)
- **Vé điện tử PDF (`exportBookingTicketPdf`, dòng 252–353)** & **`createUnicodeFont` (dòng 355–371)**:
  - Đóng gói 2 file font `arial.ttf` và `arialbd.ttf` vào `src/main/resources/fonts/`.
  - Nạp font bằng `ClassPathResource` + **`BaseFont.IDENTITY_H`** (bảng mã Unicode đầy đủ cho tiếng Việt `Đ`, `ễ`, `đ`...) + **`BaseFont.EMBEDDED`** (nhúng font trực tiếp vào file PDF để mở trên mọi máy Windows/Linux/macOS đều không lỗi font!).
- **Xuất Excel Apache POI (`XSSFWorkbook`)**:
  - `exportMonthlyFinancialReport` (**dòng 66–175**): Lọc giao dịch `Payment` theo tháng/năm, định dạng tiền `#,##0 "đ"`, tính tổng doanh thu các giao dịch `SUCCESS` và `autoSizeColumn`.
  - `exportGuideDepartureManifest` (**dòng 180–245**): Gọi lại `guideService.getDeparturePassengers(...)` để giữ nguyên kiểm tra phân quyền + thứ tự giờ đón, xuất bảng có cột `[   ]` ký nhận lên xe!

---

## LUỒNG 9: TRIỂN KHAI CLOUD VPS + CADDY HTTPS + GOOGLE OAUTH2 SAU REVERSE PROXY

### 9.1. Đường đi Request thực tế trên Cloud (`https://103-82-195-201.sslip.io`)
```text
Browser (HTTPS :443)
  ──▶ Caddy Server (Host Ubuntu 22.04 — tự cấp SSL Let's Encrypt)
        ├── /api/v1/*, /oauth2/authorization/*, /login/oauth2/*, /ws*
        │     ──▶ 127.0.0.1:8088 (Container travelhub-api-gateway)
        │           ──▶ lb://CORE-SERVICE (127.0.0.1:8081)
        │           └── lb://NOTIFICATION-SERVICE (127.0.0.1:8082)
        └── Mọi route khác (/, /tours/:id, /oauth2/redirect, /admin/*)
              ──▶ 127.0.0.1:8080 (Container travelhub-frontend Nginx SPA)
```

### 9.2. Các điểm kỹ thuật quan trọng (dễ bị thầy hỏi khi demo Cloud!)
1. **Tại sao cần `server.forward-headers-strategy=framework`** (ở `backend/api-gateway/src/main/resources/application.yml` dòng 3 và `backend/core-service/src/main/resources/application.properties` dòng 2)?
   - Khi chạy sau Reverse Proxy (Caddy HTTPS `:443` → Gateway HTTP `:8088` → Core HTTP `:8081`), nếu thiếu cấu hình này, Spring Security sẽ tưởng server đang chạy `http://172.x.x.x:8081` và tạo sai `redirect_uri` cho Google OAuth2 (gây lỗi `400 redirect_uri_mismatch`).
   - Bật `forward-headers-strategy=framework` giúp Spring đọc cặp header `X-Forwarded-Proto: https` và `X-Forwarded-Host: 103-82-195-201.sslip.io` từ Caddy → sinh chuẩn `https://103-82-195-201.sslip.io/login/oauth2/code/google`!
2. **Tại sao phải sửa `eureka.client.service-url.defaultZone=${EUREKA_CLIENT_SERVICEURL_DEFAULTZONE:http://localhost:8761/eureka/}`**?
   - Trong Docker, mỗi container có `localhost` riêng nên service không thể đăng ký vào `localhost:8761` mà phải gọi qua tên container `http://travelhub-eureka:8761/eureka/`. Do key `defaultZone` trong Spring Map phân biệt hoa/thường, khai báo tường minh placeholder `${...}` đảm bảo vừa chạy Localhost vừa chạy Docker mượt mà.
3. **Bảo mật mạng tầng Cloud VPS (`docker-compose.yml`)**:
   - Toàn bộ cổng nội bộ MariaDB (`127.0.0.1:3306`), RabbitMQ AMQP (`127.0.0.1:5672`), Core (`127.0.0.1:8081`), Notification (`127.0.0.1:8082`) chỉ lắng nghe trên loopback `127.0.0.1` — chặn tuyệt đối bot từ Internet quét tấn công DB; 7 container vẫn giao tiếp bình thường trong mạng riêng `travelhub-network`.
   - Cấu hình `healthcheck` cho MariaDB & RabbitMQ (`condition: service_healthy`) và `restart: always` cho toàn bộ 7 container → mỗi khi tắt/bật lại VPS trên CloudFly, cả Caddy và 7 container tự động sống dậy không cần thao tác tay.
4. **Hỏi đáp nhanh nếu thầy hỏi *"Sao chạy 4 Microservices trên 1 VPS 4GB?"***:
   - *"Do tối ưu chi phí đồ án sinh viên nên em chạy 7 container cô lập (tách process, port, 2 DB riêng) trên 1 node VPS Ubuntu 22.04 (2 vCPU / 4 GB RAM + 2 GB Swap, tinh chỉnh `JAVA_OPTS` từ `-Xmx256m` đến `-Xmx512m`). Vì toàn bộ đã container hóa bằng Multi-stage `Dockerfile.backend` và định vị động qua Eureka, khi lên quy mô lớn chỉ việc tách image lên Kubernetes (K8s) hoặc nhiều node VPS mà không sửa code!"*

---

## Mẹo "Sống Còn" Khi Thầy Chất Vấn Code Trong 5 Phút
1. **Khi thầy chỉ vào 1 tính năng hỏi "xử lý sao?"**, hãy luôn trả lời theo **3 câu đúng thứ tự**:
   - *Câu 1 (Đi qua đâu)*: "Request từ React qua Gateway `:8088` vào Controller X → Service Y..."
   - *Câu 2 (Cơ chế cốt lõi)*: "...ở đây em dùng `@Lock(PESSIMISTIC_WRITE)` / `RabbitMQ Retry+DLQ` / `Spring Batch chunk=10` / `HMAC-SHA512`..."
   - *Câu 3 (Vì sao chọn)*: "...để chống âm ghế / để không bắt khách chờ Gmail / để lỗi 1 dòng CSV không hỏng cả file!"
2. **Nếu thầy hỏi 1 chỗ bạn không nhớ chính xác tên dòng**: Đừng bịa — cứ bình tĩnh mở đúng file theo danh mục ở trên trong VS Code (nhấn `Ctrl + P` gõ tên file như `BookingServiceImpl`, `AdminEmailLogAuthFilter`, `DepartureBatchConfig`, `AiServiceImpl`) rồi chỉ thẳng cho thầy xem!
