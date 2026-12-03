import React, { useEffect, useState, useMemo } from 'react';
import {
  Modal,
  Spin,
  Button,
  Tag,
  Input,
  Space,
  Empty,
  message,
  Divider,
} from 'antd';
import {
  SwapOutlined,
  RobotOutlined,
  EnvironmentOutlined,
  ClockCircleOutlined,
  StarFilled,
  CheckCircleOutlined,
  CloseCircleOutlined,
  CalendarOutlined,
  ArrowRightOutlined,
  DeleteOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import tourService from '../services/tourService';
import reviewService from '../services/reviewService';
import aiService from '../services/aiService';

const CRITERIA_CHIPS = [
  'Đi cùng gia đình có trẻ nhỏ',
  'Ưu tiên tiết kiệm ngân sách nhất',
  'Thích nghỉ dưỡng biển & trải nghiệm cao cấp',
];

const formatVnd = (amount) => {
  if (amount == null) return 'Liên hệ';
  return `${Number(amount).toLocaleString('vi-VN')} đ`;
};

const TourCompareModal = ({ open, onClose, tourIds = [], onRemoveTour }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [details, setDetails] = useState([]);

  // Trạng thái phân tích AI
  const [criteria, setCriteria] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState('');

  useEffect(() => {
    if (!open || tourIds.length === 0) return;

    const loadDetails = async () => {
      setLoading(true);
      setAiAnalysis('');
      try {
        const results = await Promise.all(
          tourIds.map(async (id) => {
            const [detailRes, ratingRes] = await Promise.all([
              tourService.getPublicTourDetail(id),
              reviewService.getAverageRating(id).catch(() => ({ data: 0 })),
            ]);

            const payload = detailRes.data || {};
            const departures = Array.isArray(payload.departures) ? payload.departures : [];
            const today = dayjs().startOf('day');
            const openUpcoming = departures.filter(
              (d) => d.status === 'OPEN' && d.departureDate && !dayjs(d.departureDate).isBefore(today)
            );
            const sourceDeps = openUpcoming.length > 0 ? openUpcoming : departures;

            const sortedByPrice = [...sourceDeps].sort(
              (a, b) => Number(a.adultPrice || 0) - Number(b.adultPrice || 0)
            );
            const sortedByDate = [...sourceDeps].sort((a, b) =>
              dayjs(a.departureDate).diff(dayjs(b.departureDate))
            );

            const minAdultPrice = sortedByPrice[0]?.adultPrice ?? null;
            const minChildPrice = sortedByPrice[0]?.childPrice ?? null;
            const singleRoomSupp = sortedByPrice[0]?.singleRoomSupplement ?? null;
            const nextDep = sortedByDate[0] || null;

            const ratingData = ratingRes?.data;
            const avgRating =
              typeof ratingData === 'number'
                ? ratingData
                : Number(ratingData?.averageRating ?? ratingData ?? 0);

            return {
              id,
              tour: payload.tour || {},
              departures,
              itineraries: Array.isArray(payload.itineraries) ? payload.itineraries : [],
              policies: Array.isArray(payload.policies) ? payload.policies : [],
              minAdultPrice,
              minChildPrice,
              singleRoomSupp,
              nextDep,
              avgRating: Number.isNaN(avgRating) ? 0 : Math.round(avgRating * 10) / 10,
            };
          })
        );
        setDetails(results);
      } catch (err) {
        message.error(err.message || 'Không thể tải dữ liệu chi tiết để so sánh!');
      } finally {
        setLoading(false);
      }
    };

    loadDetails();
  }, [open, tourIds]);

  const lowestPrice = useMemo(() => {
    const prices = details
      .map((d) => (d.minAdultPrice != null ? Number(d.minAdultPrice) : null))
      .filter((p) => p != null && p > 0);
    return prices.length > 0 ? Math.min(...prices) : null;
  }, [details]);

  const handleAskAiCompare = async (customCriteria) => {
    if (details.length < 2) {
      message.warning('Cần ít nhất 2 tour để AI so sánh!');
      return;
    }
    const finalCriteria = typeof customCriteria === 'string' ? customCriteria : criteria;
    if (typeof customCriteria === 'string') {
      setCriteria(customCriteria);
    }

    setAiLoading(true);
    try {
      const res = await aiService.compareTours(
        details.map((d) => d.id),
        finalCriteria
      );
      setAiAnalysis(res.data?.replyMessage || 'Không nhận được phản hồi từ AI.');
    } catch (err) {
      message.error(err.message || 'Lỗi khi nhờ AI phân tích so sánh!');
    } finally {
      setAiLoading(false);
    }
  };

  const handleBookTour = (id) => {
    onClose();
    navigate(`/tours/${id}`);
  };

  const colWidth = details.length === 2 ? '40%' : '26.6%';

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={1060}
      centered
      destroyOnClose
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'linear-gradient(135deg, #0d6e6e 0%, #0b2545 100%)',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SwapOutlined style={{ fontSize: 16 }} />
          </span>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
              So Sánh Tour Trực Quan & Phân Tích Gemini AI
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 400, color: '#64748b' }}>
              Đối chiếu giá vé, lịch trình, chính sách và nhận tư vấn chọn tour tối ưu nhất
            </div>
          </div>
        </div>
      }
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: '70px 0' }}>
          <Spin size="large" />
          <div style={{ marginTop: 12, color: '#64748b' }}>Đang tải chi tiết các tour để so sánh...</div>
        </div>
      ) : details.length < 2 ? (
        <Empty description="Vui lòng chọn ít nhất 2 tour trên Trang chủ để so sánh." style={{ padding: '40px 0' }} />
      ) : (
        <div style={{ marginTop: 10 }}>
          {/* KHỐI PHÂN TÍCH THÔNG MINH BẰNG GEMINI AI */}
          <div
            style={{
              background: 'linear-gradient(135deg, #f0fdfa 0%, #eef2ff 100%)',
              border: '1px solid #99d5cc',
              borderRadius: 14,
              padding: '16px 18px',
              marginBottom: 18,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <RobotOutlined style={{ fontSize: 18, color: '#0d6e6e' }} />
              <strong style={{ fontSize: 14.5, color: '#0b2545' }}>
                Phân tích & Chốt lựa chọn bằng Trợ lý Gemini AI
              </strong>
              <Tag color="cyan" style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}>
                AI Smart Advisor
              </Tag>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <Input
                placeholder="Nhập ưu tiên của bạn (VD: đi 2 người lớn + 1 bé, muốn tiết kiệm, thích biển)..."
                value={criteria}
                onChange={(e) => setCriteria(e.target.value)}
                onPressEnter={() => handleAskAiCompare()}
                style={{ flex: 1, minWidth: 260, borderRadius: 8 }}
              />
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                loading={aiLoading}
                onClick={() => handleAskAiCompare()}
                style={{
                  borderRadius: 8,
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #0d6e6e 0%, #0b2545 100%)',
                  border: 'none',
                }}
              >
                Nhờ AI phân tích nên chọn tour nào?
              </Button>
            </div>

            <Space size={6} wrap>
              <span style={{ fontSize: 12, color: '#64748b' }}>Gợi ý nhanh:</span>
              {CRITERIA_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAskAiCompare(chip)}
                  disabled={aiLoading}
                  style={{
                    border: '1px solid #99d5cc',
                    background: '#ffffff',
                    color: '#0d6e6e',
                    borderRadius: 999,
                    padding: '3px 10px',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {chip}
                </button>
              ))}
            </Space>

            {aiLoading && (
              <div style={{ marginTop: 12, padding: 12, background: '#fff', borderRadius: 10, color: '#475569' }}>
                <Spin size="small" style={{ marginRight: 8 }} />
                Gemini AI đang đối chiếu giá, lịch trình và chính sách của {details.length} tour...
              </div>
            )}

            {aiAnalysis && !aiLoading && (
              <div
                style={{
                  marginTop: 12,
                  padding: '14px 16px',
                  background: '#ffffff',
                  borderRadius: 12,
                  borderLeft: '4px solid #0d6e6e',
                  fontSize: 13.5,
                  lineHeight: 1.65,
                  color: '#0f172a',
                  whiteSpace: 'pre-wrap',
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
                }}
              >
                {aiAnalysis}
              </div>
            )}
          </div>

          {/* BẢNG ĐỐI CHIẾU SONG SONG 2-3 TOUR */}
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'separate',
                borderSpacing: 0,
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                overflow: 'hidden',
                fontSize: 13.5,
              }}
            >
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  <th
                    style={{
                      width: '20%',
                      padding: 14,
                      textAlign: 'left',
                      color: '#475569',
                      borderBottom: '1px solid #e2e8f0',
                      borderRight: '1px solid #e2e8f0',
                      verticalAlign: 'top',
                    }}
                  >
                    Tiêu chí so sánh
                  </th>
                  {details.map((item) => {
                    const isIntl = item.tour.tourType === 'INTERNATIONAL';
                    return (
                      <th
                        key={item.id}
                        style={{
                          width: colWidth,
                          padding: 14,
                          textAlign: 'left',
                          borderBottom: '1px solid #e2e8f0',
                          borderRight: '1px solid #e2e8f0',
                          verticalAlign: 'top',
                        }}
                      >
                        <div style={{ position: 'relative', marginBottom: 10 }}>
                          <img
                            src={
                              item.tour.featuredImage?.startsWith('http')
                                ? item.tour.featuredImage
                                : 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400'
                            }
                            alt={item.tour.name}
                            style={{ width: '100%', height: 118, objectFit: 'cover', borderRadius: 10 }}
                          />
                          <Tag
                            color={isIntl ? '#0b2545' : '#0d6e6e'}
                            style={{ position: 'absolute', top: 8, left: 8, margin: 0, fontWeight: 700, borderRadius: 6 }}
                          >
                            {item.tour.tourCode}
                          </Tag>
                          {onRemoveTour && details.length > 2 && (
                            <Button
                              size="small"
                              danger
                              shape="circle"
                              icon={<DeleteOutlined />}
                              onClick={() => onRemoveTour(item.id)}
                              title="Bỏ khỏi so sánh"
                              style={{ position: 'absolute', top: 8, right: 8 }}
                            />
                          )}
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 700, color: '#0f172a', lineHeight: 1.35, minHeight: 40 }}>
                          {item.tour.name}
                        </div>
                        <Button
                          type="primary"
                          block
                          size="small"
                          icon={<ArrowRightOutlined />}
                          iconPlacement="end"
                          onClick={() => handleBookTour(item.id)}
                          style={{ marginTop: 10, borderRadius: 8, fontWeight: 700, height: 34 }}
                        >
                          Xem & Đặt tour này
                        </Button>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {/* GIÁ NGƯỜI LỚN */}
                <tr>
                  <td style={labelCellStyle}>Giá người lớn (từ)</td>
                  {details.map((item) => {
                    const isBestPrice =
                      lowestPrice != null &&
                      item.minAdultPrice != null &&
                      Number(item.minAdultPrice) === lowestPrice;
                    return (
                      <td key={item.id} style={valueCellStyle}>
                        <div style={{ fontSize: 16, fontWeight: 800, color: '#e85d04' }}>
                          {formatVnd(item.minAdultPrice)}
                        </div>
                        {isBestPrice && (
                          <Tag color="success" style={{ marginTop: 4, fontWeight: 700, borderRadius: 999 }}>
                            Giá tốt nhất
                          </Tag>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* GIÁ TRẺ EM & PHÒNG ĐƠN */}
                <tr style={{ background: '#fcfdff' }}>
                  <td style={labelCellStyle}>Giá trẻ em / Phòng đơn</td>
                  {details.map((item) => (
                    <td key={item.id} style={valueCellStyle}>
                      <div>Trẻ em: <strong>{formatVnd(item.minChildPrice)}</strong></div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        Phụ thu phòng đơn: {formatVnd(item.singleRoomSupp)}
                      </div>
                    </td>
                  ))}
                </tr>

                {/* THỜI LƯỢNG & LOẠI HÌNH */}
                <tr>
                  <td style={labelCellStyle}>Thời lượng & Loại hình</td>
                  {details.map((item) => (
                    <td key={item.id} style={valueCellStyle}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>
                        <ClockCircleOutlined style={{ color: '#0d6e6e', marginRight: 6 }} />
                        {item.tour.durationDays} ngày {item.tour.durationNights} đêm
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <Tag color={item.tour.tourType === 'INTERNATIONAL' ? 'geekblue' : 'cyan'} style={{ borderRadius: 6 }}>
                          {item.tour.tourType === 'INTERNATIONAL' ? 'Tour Quốc tế' : 'Tour Nội địa'}
                        </Tag>
                      </div>
                    </td>
                  ))}
                </tr>

                {/* LỘ TRÌNH */}
                <tr style={{ background: '#fcfdff' }}>
                  <td style={labelCellStyle}>Lộ trình</td>
                  {details.map((item) => (
                    <td key={item.id} style={valueCellStyle}>
                      <EnvironmentOutlined style={{ color: '#0d6e6e', marginRight: 6 }} />
                      {item.tour.departureCity} ➔ <strong>{item.tour.destinationCity}</strong>
                    </td>
                  ))}
                </tr>

                {/* ĐÁNH GIÁ */}
                <tr>
                  <td style={labelCellStyle}>Đánh giá khách hàng</td>
                  {details.map((item) => (
                    <td key={item.id} style={valueCellStyle}>
                      {item.avgRating > 0 ? (
                        <span style={{ fontWeight: 700, color: '#d97706', fontSize: 14 }}>
                          <StarFilled style={{ marginRight: 5 }} />
                          {item.avgRating} / 5.0
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Chưa có đánh giá</span>
                      )}
                    </td>
                  ))}
                </tr>

                {/* ĐỢT KHỞI HÀNH GẦN NHẤT */}
                <tr style={{ background: '#fcfdff' }}>
                  <td style={labelCellStyle}>Đợt khởi hành gần nhất</td>
                  {details.map((item) => (
                    <td key={item.id} style={valueCellStyle}>
                      {item.nextDep ? (
                        <>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>
                            <CalendarOutlined style={{ color: '#0d6e6e', marginRight: 6 }} />
                            {dayjs(item.nextDep.departureDate).format('DD/MM/YYYY')}
                          </div>
                          <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 600, marginTop: 2 }}>
                            Còn {item.nextDep.availableSeats}/{item.nextDep.maxSeats} chỗ trống
                          </div>
                        </>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Đang cập nhật lịch</span>
                      )}
                    </td>
                  ))}
                </tr>

                {/* ĐIỂM NHẤN LỊCH TRÌNH */}
                <tr>
                  <td style={labelCellStyle}>Lịch trình nổi bật</td>
                  {details.map((item) => (
                    <td key={item.id} style={valueCellStyle}>
                      {item.itineraries.length > 0 ? (
                        <ul style={{ paddingLeft: 16, margin: 0, fontSize: 12.5, lineHeight: 1.55, color: '#334155' }}>
                          {item.itineraries.slice(0, 4).map((it) => (
                            <li key={it.id} style={{ marginBottom: 4 }}>
                              <strong>Ngày {it.dayNumber}:</strong> {it.title}
                            </li>
                          ))}
                          {item.itineraries.length > 4 && (
                            <li style={{ color: '#0d6e6e', fontWeight: 600 }}>
                              +{item.itineraries.length - 4} ngày tiếp theo...
                            </li>
                          )}
                        </ul>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>Xem chi tiết trong trang tour</span>
                      )}
                    </td>
                  ))}
                </tr>

                {/* CHÍNH SÁCH BAO GỒM & KHÔNG BAO GỒM */}
                <tr style={{ background: '#fcfdff' }}>
                  <td style={labelCellStyle}>Chính sách dịch vụ</td>
                  {details.map((item) => {
                    const included = item.policies.filter((p) => p.policyType === 'INCLUDED');
                    const excluded = item.policies.filter((p) => p.policyType === 'EXCLUDED');
                    return (
                      <td key={item.id} style={valueCellStyle}>
                        {included.slice(0, 3).map((p) => (
                          <div key={p.id} style={{ fontSize: 12, color: '#15803d', marginBottom: 4, display: 'flex', gap: 5 }}>
                            <CheckCircleOutlined style={{ marginTop: 3, flexShrink: 0 }} />
                            <span>{p.content}</span>
                          </div>
                        ))}
                        {excluded.length > 0 && <Divider style={{ margin: '6px 0' }} />}
                        {excluded.slice(0, 2).map((p) => (
                          <div key={p.id} style={{ fontSize: 12, color: '#b91c1c', marginBottom: 4, display: 'flex', gap: 5 }}>
                            <CloseCircleOutlined style={{ marginTop: 3, flexShrink: 0 }} />
                            <span>{p.content}</span>
                          </div>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
};

const labelCellStyle = {
  padding: '12px 14px',
  fontWeight: 700,
  color: '#334155',
  borderBottom: '1px solid #e2e8f0',
  borderRight: '1px solid #e2e8f0',
  verticalAlign: 'top',
  background: '#f8fafc',
};

const valueCellStyle = {
  padding: '12px 14px',
  color: '#0f172a',
  borderBottom: '1px solid #e2e8f0',
  borderRight: '1px solid #e2e8f0',
  verticalAlign: 'top',
};

export default TourCompareModal;
