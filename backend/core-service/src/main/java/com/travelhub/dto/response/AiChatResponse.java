package com.travelhub.dto.response;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class AiChatResponse {

    private String replyMessage; // Câu trả lời tư vấn của AI

    @Builder.Default
    private List<RecommendedTourCard> recommendedTours = new ArrayList<>(); // Thẻ Tour thật từ DB để khách bấm đặt ngay

    @Getter
    @Setter
    @AllArgsConstructor
    @NoArgsConstructor
    @Builder
    public static class RecommendedTourCard {
        private Long id;
        private String tourCode;
        private String name;
        private String featuredImage;
        private String departureCity;
        private String destinationCity;
        private Integer durationDays;
        private Integer durationNights;
        private String tourType;
        private BigDecimal minPrice;
        private LocalDate nextDepartureDate;
        private Double averageRating;
    }
}
