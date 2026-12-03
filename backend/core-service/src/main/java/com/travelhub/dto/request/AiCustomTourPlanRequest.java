package com.travelhub.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class AiCustomTourPlanRequest {

    @NotBlank(message = "Vui lòng nhập điểm đến mong muốn")
    private String destination;

    @NotNull(message = "Vui lòng nhập số ngày dự kiến")
    @Min(value = 1, message = "Số ngày tối thiểu là 1")
    private Integer durationDays;

    @NotNull(message = "Vui lòng nhập số lượng khách")
    @Min(value = 5, message = "Tour đoàn tối thiểu từ 5 khách")
    private Integer guests;

    private BigDecimal budgetPerPerson;

    private String specialRequirements;
}
