import React, { useState, useRef, useEffect } from 'react';
import { Button, Input, Card, Avatar, Spin, Tag, message } from 'antd';
import {
  RobotOutlined,
  SendOutlined,
  CloseOutlined,
  UserOutlined,
  MessageOutlined,
  EnvironmentOutlined,
  ClockCircleOutlined,
  StarFilled,
  ArrowRightOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import aiService from '../services/aiService';

const QUICK_PROMPTS = [
  'Gợi ý tour biển dưới 5 triệu từ TP.HCM',
  'Tour miền Bắc 3 ngày cảnh đẹp',
  'Tour quốc tế nổi bật hiện nay',
];

const formatVnd = (value) => {
  if (value == null) return 'Liên hệ';
  return `${Number(value).toLocaleString('vi-VN')} đ`;
};

const AiChatWidget = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'ai',
      text: 'Xin chào! Tôi là trợ lý du lịch AI của TravelHub. Bạn muốn đi đâu, mấy ngày hoặc ngân sách khoảng bao nhiêu? Tôi sẽ gợi ý ngay các tour đang mở bán phù hợp nhất!',
      recommendedTours: [],
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  const handleSend = async (customText) => {
    const textToSend = typeof customText === 'string' ? customText : inputValue;
    if (!textToSend.trim() || loading) return;

    const userMsg = textToSend.trim();
    setInputValue('');
    setMessages((prev) => [...prev, { sender: 'user', text: userMsg, recommendedTours: [] }]);
    setLoading(true);

    try {
      const res = await aiService.chat(userMsg);
      const data = res.data || {};
      const aiReply =
        typeof data === 'string'
          ? data
          : data.replyMessage || 'Xin lỗi, tôi chưa hiểu rõ ý bạn!';
      const recommendedTours = Array.isArray(data.recommendedTours) ? data.recommendedTours : [];

      setMessages((prev) => [
        ...prev,
        { sender: 'ai', text: aiReply, recommendedTours },
      ]);
    } catch (err) {
      message.error(err.message || 'Lỗi kết nối tới trợ lý AI!');
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: 'Xin lỗi, hệ thống AI đang bận. Bạn thử lại sau nhé!',
          recommendedTours: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenTour = (tourId) => {
    setIsOpen(false);
    navigate(`/tours/${tourId}`);
  };

  return (
    <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 9999 }}>
      {/* NÚT MỞ CHAT RÕ RÀNG (CONTRAST + AFFORDANCE) */}
      {!isOpen && (
        <Button
          type="primary"
          size="large"
          icon={<MessageOutlined style={{ fontSize: 18 }} />}
          onClick={() => setIsOpen(true)}
          style={{
            height: 50,
            padding: '0 20px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, #0d6e6e 0%, #0b2545 100%)',
            border: 'none',
            boxShadow: '0 10px 24px rgba(11, 37, 69, 0.28)',
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          Tư vấn Tour AI
        </Button>
      )}

      {/* HỘP THOẠI CHAT AI THẾ HỆ 2 (KÈM THẺ TOUR ĐẶT NGAY) */}
      {isOpen && (
        <Card
          title={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar size={32} icon={<RobotOutlined />} style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} />
                <div style={{ lineHeight: 1.2 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700 }}>Trợ Lý Du Lịch AI</div>
                  <div style={{ fontSize: 11, opacity: 0.85, fontWeight: 400 }}>
                    Gemini AI · Gợi ý & Đặt tour tức thì
                  </div>
                </div>
              </div>
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined style={{ color: '#fff' }} />}
                onClick={() => setIsOpen(false)}
              />
            </div>
          }
          styles={{
            header: {
              background: 'linear-gradient(135deg, #0d6e6e 0%, #0b2545 100%)',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              padding: '12px 16px',
              borderBottom: 'none',
            },
            body: {
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              height: 470,
              background: '#f8fafc',
            },
          }}
          style={{
            width: 395,
            maxWidth: 'calc(100vw - 28px)',
            borderRadius: 16,
            boxShadow: '0 16px 40px rgba(15, 23, 42, 0.22)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
          }}
        >
          {/* LUỒNG TIN NHẮN */}
          <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4, marginBottom: 10 }}>
            {messages.map((msg, index) => (
              <div key={index} style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                    alignItems: 'flex-end',
                    gap: 8,
                  }}
                >
                  {msg.sender === 'ai' && (
                    <Avatar icon={<RobotOutlined />} style={{ backgroundColor: '#0d6e6e', flexShrink: 0 }} size={28} />
                  )}
                  <div
                    style={{
                      maxWidth: '83%',
                      padding: '10px 13px',
                      borderRadius: msg.sender === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                      fontSize: 13.5,
                      lineHeight: 1.55,
                      backgroundColor: msg.sender === 'user' ? '#0d6e6e' : '#ffffff',
                      color: msg.sender === 'user' ? '#ffffff' : '#0f172a',
                      border: msg.sender === 'user' ? 'none' : '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {msg.text}
                  </div>
                  {msg.sender === 'user' && (
                    <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#e85d04', flexShrink: 0 }} size={28} />
                  )}
                </div>

                {/* THẺ TOUR ĐỀ XUẤT THẬT TỪ DATABASE (BẤM ĐẶT NGAY) */}
                {msg.sender === 'ai' && msg.recommendedTours && msg.recommendedTours.length > 0 && (
                  <div
                    style={{
                      paddingLeft: 36,
                      marginTop: 8,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0d6e6e', textTransform: 'uppercase' }}>
                      Tour gợi ý đang mở bán ({msg.recommendedTours.length})
                    </div>
                    {msg.recommendedTours.map((tour) => (
                      <div
                        key={tour.id}
                        onClick={() => handleOpenTour(tour.id)}
                        style={{
                          display: 'flex',
                          gap: 10,
                          padding: 9,
                          background: '#ffffff',
                          borderRadius: 12,
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          boxShadow: '0 2px 6px rgba(15, 23, 42, 0.05)',
                        }}
                      >
                        <img
                          src={
                            tour.featuredImage?.startsWith('http')
                              ? tour.featuredImage
                              : 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=300'
                          }
                          alt={tour.name}
                          style={{
                            width: 72,
                            height: 68,
                            borderRadius: 8,
                            objectFit: 'cover',
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                          <div>
                            <div
                              style={{
                                fontSize: 12.5,
                                fontWeight: 700,
                                color: '#0f172a',
                                lineHeight: 1.3,
                                overflow: 'hidden',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                              }}
                              title={tour.name}
                            >
                              {tour.name}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              <span>
                                <EnvironmentOutlined style={{ color: '#0d6e6e' }} /> {tour.destinationCity}
                              </span>
                              <span>
                                <ClockCircleOutlined /> {tour.durationDays}N{tour.durationNights}Đ
                              </span>
                              {tour.averageRating > 0 && (
                                <span style={{ color: '#d97706', fontWeight: 600 }}>
                                  <StarFilled /> {tour.averageRating}
                                </span>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 800, color: '#e85d04' }}>
                              Từ {formatVnd(tour.minPrice)}
                            </span>
                            <Tag
                              color="#0d6e6e"
                              style={{
                                margin: 0,
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '1px 7px',
                              }}
                            >
                              Xem & Đặt <ArrowRightOutlined style={{ fontSize: 10 }} />
                            </Tag>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* GỢI Ý NHANH KHI MỚI MỞ CHAT */}
            {messages.length === 1 && !loading && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6, paddingLeft: 36 }}>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    style={{
                      border: '1px solid #99d5cc',
                      background: '#e6f4f1',
                      color: '#0d6e6e',
                      borderRadius: 999,
                      padding: '5px 11px',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Avatar icon={<RobotOutlined />} style={{ backgroundColor: '#0d6e6e' }} size={28} />
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    padding: '8px 12px',
                    borderRadius: 12,
                    fontSize: 13,
                    color: '#475569',
                  }}
                >
                  <Spin size="small" style={{ marginRight: 8 }} />
                  Đang phân tích dữ liệu tour & giá vé...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Ô NHẬP LIỆU */}
          <div style={{ display: 'flex', gap: 8, background: '#fff', padding: 6, borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <Input
              variant="borderless"
              placeholder="Hỏi về điểm đến, ngân sách, số ngày..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onPressEnter={() => handleSend()}
              disabled={loading}
              style={{ fontSize: 13.5 }}
            />
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={() => handleSend()}
              loading={loading}
              style={{ borderRadius: 8, height: 36, width: 40, flexShrink: 0 }}
            />
          </div>
        </Card>
      )}
    </div>
  );
};

export default AiChatWidget;
