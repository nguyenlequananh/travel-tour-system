import React, { useState } from 'react';
import {
  Form,
  Input,
  InputNumber,
  DatePicker,
  Button,
  Row,
  Col,
  message,
  Result,
  Divider,
  Tag,
  Space,
  Spin,
} from 'antd';
import {
  TeamOutlined,
  SendOutlined,
  CheckCircleOutlined,
  PhoneOutlined,
  ClockCircleOutlined,
  SafetyCertificateOutlined,
  RobotOutlined,
  ThunderboltOutlined,
  CopyOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import customTourService from '../../services/customTourService';
import aiService from '../../services/aiService';

const DEMO_PRESETS = [
  {
    label: 'Team Building Nha Trang (50 khách · 3N2Đ · 6tr)',
    values: {
      destination: 'Nha Trang - VinWonders',
      departureDate: dayjs().add(25, 'day'),
      estimatedGuests: 50,
      estimatedDurationDays: 3,
      budgetPerPerson: 6000000,
      specialRequirements: 'Tổ chức Team Building bãi biển buổi chiều, Gala Dinner có sân khấu âm thanh và xuất hóa đơn VAT.',
    },
  },
  {
    label: 'Gala Phú Quốc Resort 5* (80 khách · 3N2Đ · 7.5tr)',
    values: {
      destination: 'Phú Quốc - Đảo Ngọc',
      departureDate: dayjs().add(35, 'day'),
      estimatedGuests: 80,
      estimatedDurationDays: 3,
      budgetPerPerson: 7500000,
      specialRequirements: 'Cần hội trường MICE 100 chỗ buổi sáng, nghỉ Resort có bãi biển riêng và tiệc Gala tổng kết năm.',
    },
  },
];

const CustomTourRequestPage = () => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // State cho Trợ lý Gemini AI Phác thảo Tour Đoàn B2B
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPlanText, setAiPlanText] = useState('');
  const [aiRelatedTours, setAiRelatedTours] = useState([]);
  const [aiMeta, setAiMeta] = useState(null);

  const navigate = useNavigate();
  const savedUser = JSON.parse(localStorage.getItem('travel_user') || '{}');

  const handleApplyPreset = (presetValues) => {
    form.setFieldsValue(presetValues);
    setAiPlanText('');
    setAiRelatedTours([]);
    message.info('Đã điền nhanh kịch bản đoàn mẫu — bạn có thể bấm "Nhờ AI phác thảo" ngay!');
  };

  const handleGenerateAiPlan = async () => {
    const values = form.getFieldsValue();
    if (!values.destination || !values.destination.trim()) {
      message.warning('Vui lòng nhập Điểm đến mong muốn trước khi nhờ AI phác thảo!');
      return;
    }

    const durationDays = Number(values.estimatedDurationDays) || 3;
    const guests = Number(values.estimatedGuests) || 20;
    const budgetPerPerson = values.budgetPerPerson ? Number(values.budgetPerPerson) : null;

    setAiLoading(true);
    setAiPlanText('');
    setAiRelatedTours([]);
    setAiMeta({
      destination: values.destination.trim(),
      durationDays,
      guests,
      budgetPerPerson,
    });

    try {
      const res = await aiService.planCustomTour({
        destination: values.destination.trim(),
        durationDays,
        guests,
        budgetPerPerson,
        specialRequirements: values.specialRequirements || '',
      });
      const data = res.data || {};
      setAiPlanText(data.replyMessage || 'Không nhận được bản phác thảo từ AI.');
      setAiRelatedTours(Array.isArray(data.recommendedTours) ? data.recommendedTours : []);
    } catch (err) {
      message.error(err.message || 'Lỗi khi nhờ Gemini AI phác thảo lịch trình!');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAttachPlanToRequest = () => {
    if (!aiPlanText) return;
    const existing = form.getFieldValue('specialRequirements') || '';
    const marker = '--- BẢN PHÁC THẢO AI ĐÃ THỐNG NHẤT SƠ BỘ ---';
    const baseText = existing.includes(marker) ? existing.split(marker)[0].trim() : existing.trim();
    const combined = `${baseText ? `${baseText}\n\n` : ''}${marker}\n${aiPlanText}`;
    form.setFieldValue('specialRequirements', combined);
    message.success('Đã đính kèm bản phác thảo AI vào yêu cầu! Bấm "Gửi Yêu Cầu Báo Giá" để gửi cho Admin.');
  };

  const handleSubmit = async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        fullName: values.fullName,
        email: values.email,
        phoneNumber: values.phoneNumber,
        destination: values.destination,
        departureDate: values.departureDate.format('YYYY-MM-DD'),
        estimatedDurationDays: values.estimatedDurationDays,
        estimatedGuests: values.estimatedGuests,
        budgetPerPerson: values.budgetPerPerson || null,
        specialRequirements: values.specialRequirements || null,
      };

      await customTourService.submitRequest(payload);
      setIsSuccess(true);
      setAiPlanText('');
      setAiRelatedTours([]);
      form.resetFields();
    } catch (err) {
      message.error(err.message || 'Lỗi khi gửi yêu cầu tour đoàn!');
    } finally {
      setSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="th-section-card" style={{ maxWidth: 720, margin: '40px auto', padding: 40 }}>
        <Result
          status="success"
          title="Gửi Yêu Cầu Tour Đoàn Thành Công!"
          subTitle="Cảm ơn bạn đã tin tưởng TravelHub. Chuyên viên tư vấn khách đoàn của chúng tôi sẽ liên hệ lại trong vòng 2 – 4 giờ làm việc kèm bảng báo giá chi tiết."
          extra={[
            <Button type="primary" key="home" onClick={() => navigate('/')}>
              Về Trang Chủ
            </Button>,
            <Button key="again" onClick={() => setIsSuccess(false)}>
              Gửi Yêu Cầu Khác
            </Button>,
          ]}
        />
      </div>
    );
  }

  return (
    <div>
      {/* BANNER TIÊU ĐỀ */}
      <div
        style={{
          background: 'linear-gradient(125deg, #0b2545 0%, #0d6e6e 100%)',
          color: '#ffffff',
          padding: '36px 36px',
          borderRadius: 20,
          marginBottom: 28,
          boxShadow: '0 12px 30px rgba(11, 37, 69, 0.14)',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(255,255,255,0.14)',
            padding: '4px 12px',
            borderRadius: 999,
            fontSize: 12.5,
            fontWeight: 600,
            color: '#ccfbf1',
            marginBottom: 12,
          }}
        >
          <TeamOutlined /> Giải pháp du lịch Doanh nghiệp & Đoàn thể (10 – 500 khách) · Tích hợp Gemini AI Planner
        </div>
        <h1 style={{ color: '#ffffff', fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, marginBottom: 8 }}>
          Thiết Kế Tour Riêng Theo Yêu Cầu
        </h1>
        <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.88)', maxWidth: 720, margin: 0 }}>
          Tổ chức trọn gói Team Building bãi biển, Gala Dinner, hội nghị MICE và du lịch khen thưởng — hỗ trợ <strong>Gemini AI phác thảo ngay lịch trình & dự trù ngân sách</strong> trước khi gửi báo giá.
        </p>
      </div>

      {/* BỐ CỤC 2 CỘT CÂN ĐỐI: QUY TRÌNH TIN CẬY (TRÁI) + FORM YÊU CẦU & AI PLANNER (PHẢI) */}
      <Row gutter={[28, 28]} align="top">
        <Col xs={24} lg={9}>
          <div className="th-section-card" style={{ padding: 24, marginBottom: 20 }}>
            <h3 style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', marginBottom: 16 }}>
              Quy trình 3 bước nhanh gọn
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[
                {
                  step: '01',
                  title: 'Điền nhu cầu & Phác thảo AI ngay',
                  desc: 'Nhập điểm đến, quy mô đoàn và bấm để Gemini AI dựng ngay lịch trình & phân bổ chi phí mẫu.',
                },
                {
                  step: '02',
                  title: 'Gửi yêu cầu & Nhận báo giá chính thức',
                  desc: 'Chuyên viên B2B nhận bản yêu cầu kèm phác thảo và gửi báo giá chi tiết trong vòng 2 giờ.',
                },
                {
                  step: '03',
                  title: 'Ký hợp đồng & khởi hành',
                  desc: 'Đội ngũ điều hành và hướng dẫn viên chuyên nghiệp đồng hành xuyên suốt.',
                },
              ].map((item) => (
                <div key={item.step} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: '#e6f4f1',
                      color: '#0d6e6e',
                      fontWeight: 800,
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {item.step}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 14.5, marginBottom: 2 }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 13.5, color: '#64748b', lineHeight: 1.55 }}>{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <Divider style={{ margin: '20px 0' }} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, color: '#334155' }}>
              <div><CheckCircleOutlined style={{ color: '#0d6e6e', marginRight: 8 }} />Xuất hóa đơn VAT đầy đủ cho doanh nghiệp</div>
              <div><ClockCircleOutlined style={{ color: '#0d6e6e', marginRight: 8 }} />Phác thảo lịch trình tức thì bằng Gemini AI</div>
              <div><SafetyCertificateOutlined style={{ color: '#0d6e6e', marginRight: 8 }} />Bảo hiểm du lịch trọn gói theo đoàn</div>
            </div>
          </div>

          <div
            style={{
              background: '#e6f4f1',
              border: '1px solid #99d5cc',
              borderRadius: 16,
              padding: 20,
            }}
          >
            <div style={{ fontWeight: 700, color: '#0d6e6e', fontSize: 14, marginBottom: 4 }}>
              <PhoneOutlined style={{ marginRight: 6 }} /> Cần tư vấn trực tiếp ngay?
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#0b2545', marginBottom: 4 }}>1900 8888</div>
            <div style={{ fontSize: 13, color: '#475569' }}>Hỗ trợ khách đoàn & doanh nghiệp 24/7</div>
          </div>
        </Col>

        <Col xs={24} lg={15}>
          <div className="th-section-card" style={{ padding: 28 }}>
            <Form
              form={form}
              layout="vertical"
              onFinish={handleSubmit}
              initialValues={{
                fullName: savedUser.fullName,
                email: savedUser.email,
                phoneNumber: savedUser.phoneNumber,
                estimatedDurationDays: 3,
                estimatedGuests: 20,
              }}
            >
              <h3 style={{ color: '#0d6e6e', fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
                1. Thông tin người đại diện liên hệ
              </h3>
              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, message: 'Nhập họ tên!' }]}>
                    <Input placeholder="Nguyễn Văn A" size="large" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="phoneNumber" label="Số điện thoại / Zalo" rules={[{ required: true, message: 'Nhập số điện thoại!' }]}>
                    <Input placeholder="0912345678" size="large" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="email" label="Email nhận báo giá" rules={[{ required: true, type: 'email', message: 'Nhập email hợp lệ!' }]}>
                    <Input placeholder="congty@gmail.com" size="large" />
                  </Form.Item>
                </Col>
              </Row>

              <Divider style={{ margin: '12px 0 20px' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <h3 style={{ color: '#0d6e6e', fontSize: 16, fontWeight: 700, margin: 0 }}>
                  2. Kế hoạch chuyến đi của đoàn
                </h3>
                <Space size={6} wrap>
                  <span style={{ fontSize: 12, color: '#64748b' }}>Mẫu nhanh:</span>
                  {DEMO_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handleApplyPreset(p.values)}
                      style={{
                        border: '1px solid #99d5cc',
                        background: '#f0fdfa',
                        color: '#0d6e6e',
                        borderRadius: 999,
                        padding: '3px 10px',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </Space>
              </div>

              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item name="destination" label="Điểm đến mong muốn" rules={[{ required: true, message: 'Nhập điểm đến!' }]}>
                    <Input placeholder="Ví dụ: Nha Trang, Phú Quốc, Đà Lạt..." size="large" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name="departureDate" label="Ngày dự kiến khởi hành" rules={[{ required: true, message: 'Chọn ngày đi!' }]}>
                    <DatePicker style={{ width: '100%' }} size="large" format="DD/MM/YYYY" placeholder="Chọn ngày đi" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <Form.Item name="estimatedGuests" label="Số lượng khách dự kiến" rules={[{ required: true }]}>
                    <InputNumber min={5} style={{ width: '100%' }} size="large" placeholder="VD: 50" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="estimatedDurationDays" label="Số ngày đi dự kiến" rules={[{ required: true }]}>
                    <InputNumber min={1} style={{ width: '100%' }} size="large" placeholder="VD: 3" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item name="budgetPerPerson" label="Ngân sách / người (VNĐ)">
                    <InputNumber min={500000} step={500000} style={{ width: '100%' }} size="large" placeholder="VD: 5000000" />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item
                name="specialRequirements"
                label="Yêu cầu đặc biệt (Team Building, Gala Dinner, hạng khách sạn, vé máy bay...)"
              >
                <Input.TextArea
                  rows={4}
                  placeholder="Mô tả chi tiết nhu cầu của đoàn để chúng tôi thiết kế lịch trình phù hợp nhất..."
                />
              </Form.Item>

              {/* KHỐI KẾT QUẢ PHÁC THẢO LỊCH TRÌNH & DỰ TRÙ CHI PHÍ BẰNG GEMINI AI */}
              {(aiLoading || aiPlanText) && (
                <div
                  style={{
                    background: 'linear-gradient(135deg, #f0fdfa 0%, #eef2ff 100%)',
                    border: '1px solid #99d5cc',
                    borderRadius: 14,
                    padding: '16px 18px',
                    marginBottom: 18,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                    <Space>
                      <RobotOutlined style={{ fontSize: 18, color: '#0d6e6e' }} />
                      <strong style={{ color: '#0b2545', fontSize: 14.5 }}>
                        Bản Phác Thảo Lịch Trình & Dự Trù Chi Phí (Gemini AI)
                      </strong>
                      {aiMeta?.budgetPerPerson && (
                        <Tag color="volcano" style={{ margin: 0, fontWeight: 700, borderRadius: 999 }}>
                          Tổng đoàn ~{(aiMeta.budgetPerPerson * aiMeta.guests).toLocaleString('vi-VN')} đ
                        </Tag>
                      )}
                    </Space>
                    {aiPlanText && !aiLoading && (
                      <Button
                        size="small"
                        type="primary"
                        ghost
                        icon={<CopyOutlined />}
                        onClick={handleAttachPlanToRequest}
                        style={{ borderRadius: 8, fontWeight: 600 }}
                      >
                        Đính kèm vào Yêu cầu gửi Admin
                      </Button>
                    )}
                  </div>

                  {aiLoading ? (
                    <div style={{ padding: '16px 0', color: '#475569' }}>
                      <Spin size="small" style={{ marginRight: 10 }} />
                      Gemini AI đang thiết kế lịch trình {aiMeta?.durationDays} ngày cho đoàn {aiMeta?.guests} khách đi {aiMeta?.destination}...
                    </div>
                  ) : (
                    <>
                      <div
                        style={{
                          background: '#ffffff',
                          padding: '14px 16px',
                          borderRadius: 12,
                          borderLeft: '4px solid #0d6e6e',
                          fontSize: 13.5,
                          lineHeight: 1.65,
                          color: '#0f172a',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {aiPlanText}
                      </div>

                      {aiRelatedTours.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#0d6e6e', marginBottom: 6 }}>
                            Tour ghép mở bán sẵn cùng điểm đến tại TravelHub để tham khảo:
                          </div>
                          <Space size={8} wrap>
                            {aiRelatedTours.map((t) => (
                              <Button
                                key={t.id}
                                size="small"
                                icon={<ArrowRightOutlined />}
                                iconPlacement="end"
                                onClick={() => navigate(`/tours/${t.id}`)}
                                style={{ borderRadius: 8, fontWeight: 600, background: '#fff' }}
                              >
                                [{t.tourCode}] {t.name}
                              </Button>
                            ))}
                          </Space>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* 2 NÚT HÀNH ĐỘNG CHÍNH: PHÁC THẢO AI + GỬI BÁO GIÁ */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
                <Button
                  type="default"
                  size="large"
                  icon={<ThunderboltOutlined />}
                  loading={aiLoading}
                  onClick={handleGenerateAiPlan}
                  style={{
                    height: 48,
                    fontSize: 14.5,
                    fontWeight: 700,
                    background: 'linear-gradient(135deg, #0d6e6e 0%, #0b2545 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 10,
                  }}
                >
                  Nhờ Gemini AI phác thảo lịch trình ngay
                </Button>

                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  icon={<SendOutlined />}
                  loading={submitting}
                  style={{
                    minWidth: 220,
                    height: 48,
                    fontSize: 15.5,
                    fontWeight: 700,
                    background: '#e85d04',
                    borderColor: '#e85d04',
                    borderRadius: 10,
                  }}
                >
                  Gửi Yêu Cầu Báo Giá
                </Button>
              </div>
            </Form>
          </div>
        </Col>
      </Row>
    </div>
  );
};

export default CustomTourRequestPage;
