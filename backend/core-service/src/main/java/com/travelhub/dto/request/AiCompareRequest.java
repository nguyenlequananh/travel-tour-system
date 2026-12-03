package com.travelhub.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.util.List;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class AiCompareRequest {

    @NotEmpty(message = "Vui lòng chọn ít nhất 2 tour để so sánh")
    @Size(min = 2, max = 3, message = "Chỉ hỗ trợ so sánh từ 2 đến 3 tour cùng lúc")
    private List<Long> tourIds;

    // Tiêu chí ưu tiên tùy chọn từ khách hàng (VD: "Đi gia đình có trẻ nhỏ, muốn tiết kiệm")
    private String criteria;
}
