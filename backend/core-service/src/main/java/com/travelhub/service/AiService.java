package com.travelhub.service;

import com.travelhub.dto.request.AiChatRequest;
import com.travelhub.dto.request.AiCompareRequest;
import com.travelhub.dto.request.AiCustomTourPlanRequest;
import com.travelhub.dto.response.AiChatResponse;

public interface AiService {
    AiChatResponse getAiTourAdvice(AiChatRequest request);

    AiChatResponse compareToursWithAi(AiCompareRequest request);

    AiChatResponse generateCustomTourPlan(AiCustomTourPlanRequest request);
}
