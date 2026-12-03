import axiosClient from '../api/axiosClient';

const aiService = {
  // 1. Gửi tin nhắn tới AI Chatbot (trả lời kèm thẻ tour đề xuất thật từ DB)
  chat: (userMessage) => {
    return axiosClient.post('/ai/chat', { message: userMessage });
  },

  // 2. Nhờ Gemini AI phân tích & so sánh 2-3 tour đã chọn
  compareTours: (tourIds, criteria = '') => {
    return axiosClient.post('/ai/compare', { tourIds, criteria });
  },

  // 3. Nhờ Gemini AI phác thảo lịch trình & dự trù chi phí cho Tour Khách Đoàn B2B
  planCustomTour: (payload) => {
    return axiosClient.post('/ai/plan-custom-tour', payload);
  },
};

export default aiService;
