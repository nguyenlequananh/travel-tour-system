import React, { useEffect, useState, useMemo } from 'react';
import {
  Table, Button, Space, Tag, Modal, Form, InputNumber, Select,
  DatePicker, message, Input, Card, Checkbox, Popconfirm, Divider, List, TimePicker,
  Upload, Alert, Statistic, Row, Col
} from 'antd';
import {
  PlusOutlined, EditOutlined, CalendarOutlined, SearchOutlined,
  TeamOutlined, DeleteOutlined, UserOutlined, PhoneOutlined,
  EnvironmentOutlined, ClockCircleOutlined, UploadOutlined, DownloadOutlined,
  InboxOutlined, CheckCircleOutlined, WarningOutlined, ReloadOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import departureService from '../services/departureService';
import guideService from '../services/guideService';
import tourService from '../services/tourService';

const TourDepartureManagement = () => {
  const [allTours, setAllTours] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [loading, setLoading] = useState(false);

  // Bộ lọc nhanh trên bảng tổng
  const [keyword, setKeyword] = useState('');
  const [filterTourId, setFilterTourId] = useState(undefined);
  const [filterStatus, setFilterStatus] = useState(undefined);
  const [onlyMissingGuide, setOnlyMissingGuide] = useState(false);

  // Modal Thêm / Sửa Đợt khởi hành
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [modalTourId, setModalTourId] = useState(null);
  const [form] = Form.useForm();

  // ================= STATE CHO MODAL PHÂN CÔNG HƯỚNG DẪN VIÊN =================
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [selectedDepartureForGuide, setSelectedDepartureForGuide] = useState(null);
  const [assignedGuides, setAssignedGuides] = useState([]);
  const [availableGuides, setAvailableGuides] = useState([]);
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideForm] = Form.useForm();

  // ================= STATE CHO MODAL ĐIỂM ĐÓN XE (TOUR PICKUP POINTS) =================
  const [isPickupModalOpen, setIsPickupModalOpen] = useState(false);
  const [selectedDepartureForPickup, setSelectedDepartureForPickup] = useState(null);
  const [pickupPoints, setPickupPoints] = useState([]);
  const [pickupLoading, setPickupLoading] = useState(false);
  const [editingPickupId, setEditingPickupId] = useState(null);
  const [pickupForm] = Form.useForm();

  // ================= STATE CHO MODAL SPRING BATCH IMPORT CSV =================
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchFile, setBatchFile] = useState(null);
  const [batchUploading, setBatchUploading] = useState(false);
  const [batchResult, setBatchResult] = useState(null);

  // 1. Tải toàn bộ danh sách Tour (cho dropdown lọc & dropdown tạo mới)
  const fetchAllTours = async () => {
    try {
      const res = await tourService.getAllAdminTours();
      setAllTours(res.data || []);
    } catch (err) {
      console.error('Lỗi tải danh sách tour:', err);
    }
  };

  // 2. Tải TẤT CẢ đợt khởi hành của mọi Tour
  const fetchDepartures = async () => {
    setLoading(true);
    try {
      const res = await departureService.getAllDepartures();
      setDepartures(res.data || []);
    } catch (err) {
      message.error(err.message || 'Lỗi tải danh sách đợt khởi hành');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllTours();
    fetchDepartures();
  }, []);

  // Lọc tức thì trên bảng tổng theo 4 tiêu chí
  const filteredDepartures = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return departures.filter((d) => {
      if (filterTourId && d.tourId !== filterTourId) return false;
      if (filterStatus && d.status !== filterStatus) return false;
      if (onlyMissingGuide && d.leadGuideName) return false;
      if (kw) {
        const matchCode = d.tourCode?.toLowerCase().includes(kw);
        const matchName = d.tourName?.toLowerCase().includes(kw);
        const matchGuide = d.leadGuideName?.toLowerCase().includes(kw);
        if (!matchCode && !matchName && !matchGuide) return false;
      }
      return true;
    });
  }, [departures, keyword, filterTourId, filterStatus, onlyMissingGuide]);

  const activeModalTour = useMemo(
    () => allTours.find((t) => t.id === modalTourId) || null,
    [allTours, modalTourId]
  );

  // Helper tự động tính Ngày về = Ngày đi + (durationDays - 1)
  const calculateReturnDate = (departureDate, tourObj = activeModalTour) => {
    if (!departureDate) return null;
    const durationDays = tourObj?.durationDays ? Math.max(1, Number(tourObj.durationDays)) : 1;
    return departureDate.add(durationDays - 1, 'day');
  };

  // 3. Xử lý Thêm / Sửa Đợt khởi hành
  const handleOpenModal = (record = null) => {
    if (record) {
      setEditingId(record.id);
      setModalTourId(record.tourId);
      const tourObj = allTours.find((t) => t.id === record.tourId);
      const depDate = dayjs(record.departureDate);
      form.setFieldsValue({
        tourId: record.tourId,
        departureDate: depDate,
        returnDate: calculateReturnDate(depDate, tourObj) || dayjs(record.returnDate),
        adultPrice: record.adultPrice,
        childPrice: record.childPrice,
        singleRoomSupplement: record.singleRoomSupplement,
        maxSeats: record.maxSeats,
        status: record.status,
      });
    } else {
      setEditingId(null);
      form.resetFields();
      const defaultTourId = filterTourId || undefined;
      setModalTourId(defaultTourId || null);
      if (defaultTourId) {
        form.setFieldsValue({ tourId: defaultTourId });
      }
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (values) => {
    setSubmitting(true);
    try {
      const { returnDate, tourId, ...restValues } = values;
      const payload = {
        ...restValues,
        departureDate: values.departureDate.format('YYYY-MM-DD'),
      };

      if (editingId) {
        await departureService.updateDeparture(editingId, payload);
        message.success('Cập nhật đợt khởi hành thành công!');
      } else {
        await departureService.createDeparture({ ...payload, tourId });
        message.success('Mở bán đợt khởi hành mới thành công!');
      }
      setIsModalOpen(false);
      fetchDepartures();
    } catch (err) {
      message.error(err.message || 'Lỗi khi lưu đợt khởi hành');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeStatus = async (id, status) => {
    try {
      await departureService.changeStatus(id, status);
      message.success('Cập nhật trạng thái thành công!');
      fetchDepartures();
    } catch (err) {
      message.error(err.message || 'Lỗi khi cập nhật trạng thái');
    }
  };

  // ================= LOGIC CHO MODAL PHÂN CÔNG HƯỚNG DẪN VIÊN =================
  const handleOpenGuideModal = async (departureRecord) => {
    setSelectedDepartureForGuide(departureRecord);
    setIsGuideModalOpen(true);
    guideForm.resetFields();
    setGuideLoading(true);

    try {
      const [resAssigned, resAvailable] = await Promise.all([
        guideService.getGuidesByDepartureId(departureRecord.id),
        guideService.getAvailableGuides(),
      ]);
      setAssignedGuides(resAssigned.data || []);
      setAvailableGuides(resAvailable.data || []);
    } catch (err) {
      message.error(err.message || 'Lỗi khi tải thông tin HDV!');
    } finally {
      setGuideLoading(false);
    }
  };

  const handleAssignGuideSubmit = async (values) => {
    try {
      await guideService.assignGuide({
        departureId: selectedDepartureForGuide.id,
        userId: values.userId,
        isLeadGuide: values.isLeadGuide || false,
      });
      message.success('Phân công hướng dẫn viên thành công!');
      guideForm.resetFields();

      const resAssigned = await guideService.getGuidesByDepartureId(selectedDepartureForGuide.id);
      setAssignedGuides(resAssigned.data || []);
      fetchDepartures();
    } catch (err) {
      message.error(err.message || 'Lỗi phân công!');
    }
  };

  const handleRemoveGuide = async (guideAssignmentId) => {
    try {
      await guideService.removeGuideAssignment(guideAssignmentId);
      message.success('Hủy phân công hướng dẫn viên thành công!');

      const resAssigned = await guideService.getGuidesByDepartureId(selectedDepartureForGuide.id);
      setAssignedGuides(resAssigned.data || []);
      fetchDepartures();
    } catch (err) {
      message.error(err.message || 'Lỗi hủy phân công');
    }
  };

  // ================= LOGIC QUẢN LÝ ĐIỂM ĐÓN XE =================
  const fetchPickupPoints = async (departureId) => {
    setPickupLoading(true);
    try {
      const res = await departureService.getAdminPickupPoints(departureId);
      setPickupPoints(res.data || []);
    } catch (err) {
      message.error(err.message || 'Lỗi tải danh sách điểm đón!');
    } finally {
      setPickupLoading(false);
    }
  };

  const handleOpenPickupModal = (record) => {
    setSelectedDepartureForPickup(record);
    setIsPickupModalOpen(true);
    setEditingPickupId(null);
    pickupForm.resetFields();
    fetchPickupPoints(record.id);
  };

  const handleSavePickupPoint = async (values) => {
    try {
      const payload = {
        departureId: selectedDepartureForPickup.id,
        locationName: values.locationName.trim(),
        pickupTime: values.pickupTime.format('HH:mm:ss'),
      };

      if (editingPickupId) {
        await departureService.updatePickupPoint(editingPickupId, payload);
        message.success('Cập nhật điểm đón thành công!');
      } else {
        await departureService.createPickupPoint(payload);
        message.success('Thêm điểm đón mới thành công!');
      }

      setEditingPickupId(null);
      pickupForm.resetFields();
      fetchPickupPoints(selectedDepartureForPickup.id);
    } catch (err) {
      message.error(err.message || 'Lỗi lưu điểm đón!');
    }
  };

  const handleEditPickupPoint = (record) => {
    setEditingPickupId(record.id);
    pickupForm.setFieldsValue({
      locationName: record.locationName,
      pickupTime: dayjs(`2000-01-01 ${record.pickupTime}`),
    });
  };

  const handleDeletePickupPoint = async (id) => {
    try {
      await departureService.deletePickupPoint(id);
      message.success('Đã xóa điểm đón!');
      fetchPickupPoints(selectedDepartureForPickup.id);
    } catch (err) {
      message.error(err.message || 'Lỗi xóa điểm đón!');
    }
  };

  // ================= LOGIC SPRING BATCH IMPORT CSV =================
  const handleOpenBatchModal = () => {
    setBatchFile(null);
    setBatchResult(null);
    setIsBatchModalOpen(true);
  };

  const handleDownloadTemplate = async () => {
    try {
      const blob = await departureService.downloadBatchTemplate();
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'template_import_departures.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success('Đã tải file CSV mẫu!');
    } catch (err) {
      message.error(err.message || 'Không thể tải file CSV mẫu (kiểm tra API Backend đã sẵn sàng chưa)!');
    }
  };

  const handleRunBatchImport = async () => {
    if (!batchFile) {
      message.warning('Vui lòng chọn file .csv trước khi chạy Spring Batch!');
      return;
    }
    setBatchUploading(true);
    setBatchResult(null);
    try {
      const res = await departureService.importDeparturesBatch(batchFile);
      setBatchResult(res.data);
      message.success(res.message || 'Chạy Spring Batch Import thành công!');
      fetchDepartures();
    } catch (err) {
      message.error(err.message || 'Lỗi khi chạy Spring Batch Import!');
    } finally {
      setBatchUploading(false);
    }
  };

  // ================= CÁC CỘT CỦA BẢNG ĐIỀU PHỐI LỊCH KHỞI HÀNH TỔNG =================
  const columns = [
    {
      title: 'Tour Du Lịch',
      key: 'tourInfo',
      width: 260,
      render: (_, r) => (
        <div>
          <Tag color="cyan" style={{ fontWeight: 700, marginBottom: 4 }}>{r.tourCode}</Tag>
          <div style={{ fontWeight: 700, color: '#0b2545', lineHeight: 1.35 }}>{r.tourName}</div>
        </div>
      ),
    },
    {
      title: 'Thời gian đi',
      key: 'dates',
      width: 175,
      render: (_, r) => {
        const isPast = dayjs(r.departureDate).isBefore(dayjs(), 'day');
        return (
          <div>
            <strong>{dayjs(r.departureDate).format('DD/MM/YYYY')}</strong> ➔ {dayjs(r.returnDate).format('DD/MM/YYYY')}
            {isPast && <div><Tag color="default" style={{ marginTop: 3, fontSize: 11 }}>Đã khởi hành</Tag></div>}
          </div>
        );
      },
    },
    {
      title: 'Giá vé (NL / TE)',
      key: 'prices',
      width: 155,
      render: (_, r) => (
        <div>
          <strong style={{ color: '#d4380d' }}>{Number(r.adultPrice).toLocaleString('vi-VN')} đ</strong>
          <div style={{ fontSize: 12, color: '#64748b' }}>TE: {Number(r.childPrice).toLocaleString('vi-VN')} đ</div>
        </div>
      ),
    },
    {
      title: 'Ghế trống',
      key: 'seats',
      width: 105,
      render: (_, r) => (
        <span>
          <b style={{ color: r.availableSeats > 0 ? '#52c41a' : '#f5222d' }}>{r.availableSeats}</b> / {r.maxSeats}
        </span>
      ),
    },
    {
      title: 'Trưởng đoàn (HDV)',
      key: 'guideInfo',
      width: 170,
      render: (_, r) => (
        <div>
          {r.leadGuideName ? (
            <div>
              <Tag color="blue" icon={<UserOutlined />}>⭐ {r.leadGuideName}</Tag>
              {r.leadGuidePhone && (
                <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>
                  <PhoneOutlined /> {r.leadGuidePhone}
                </div>
              )}
            </div>
          ) : (
            <Tag color="orange">⚠️ Chưa có HDV</Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 135,
      render: (_, r) => (
        <Select value={r.status} style={{ width: 125 }} onChange={(val) => handleChangeStatus(r.id, val)}>
          <Select.Option value="OPEN">Mở bán</Select.Option>
          <Select.Option value="SOLD_OUT">Hết chỗ</Select.Option>
          <Select.Option value="CLOSED">Khóa sổ</Select.Option>
          <Select.Option value="CANCELLED">Hủy chuyến</Select.Option>
        </Select>
      ),
    },
    {
      title: 'Hành động',
      key: 'action',
      width: 255,
      render: (_, record) => (
        <Space size={6} wrap>
          <Button icon={<EditOutlined />} size="small" type="primary" ghost onClick={() => handleOpenModal(record)}>
            Sửa
          </Button>
          <Button
            icon={<TeamOutlined />}
            size="small"
            style={{ color: '#52c41a', borderColor: '#52c41a' }}
            onClick={() => handleOpenGuideModal(record)}
          >
            HDV
          </Button>
          <Button
            icon={<EnvironmentOutlined />}
            size="small"
            style={{ color: '#1890ff', borderColor: '#1890ff' }}
            onClick={() => handleOpenPickupModal(record)}
          >
            Điểm đón
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CalendarOutlined style={{ color: '#0d6e6e' }} /> Quản lý Lịch Khởi Hành (Tổng hợp)
        </h2>
        <Space wrap>
          <Button icon={<UploadOutlined />} onClick={handleOpenBatchModal}>
            Import CSV (Spring Batch)
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal(null)}>
            Mở Bán Đợt Mới
          </Button>
        </Space>
      </div>

      {/* THANH BỘ LỌC NHANH 1 DÒNG (MẶC ĐỊNH HIỆN TẤT CẢ CÁC CHUYẾN ĐI) */}
      <div
        style={{
          marginBottom: 16,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          padding: '12px 14px',
          borderRadius: 12,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <Input
          allowClear
          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
          placeholder="Tìm mã tour, tên tour, tên HDV..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ width: 240 }}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Lọc theo Tour (Tất cả Tour)"
          value={filterTourId}
          onChange={(val) => setFilterTourId(val)}
          style={{ width: 290 }}
          options={allTours.map((t) => ({
            value: t.id,
            label: `[${t.tourCode}] ${t.name}`,
          }))}
        />
        <Select
          allowClear
          placeholder="Tất cả trạng thái"
          value={filterStatus}
          onChange={(val) => setFilterStatus(val)}
          style={{ width: 155 }}
        >
          <Select.Option value="OPEN">Mở bán (OPEN)</Select.Option>
          <Select.Option value="SOLD_OUT">Hết chỗ (SOLD_OUT)</Select.Option>
          <Select.Option value="CLOSED">Khóa sổ (CLOSED)</Select.Option>
          <Select.Option value="CANCELLED">Đã hủy (CANCELLED)</Select.Option>
        </Select>
        <Checkbox checked={onlyMissingGuide} onChange={(e) => setOnlyMissingGuide(e.target.checked)}>
          Chỉ hiện chuyến <b>chưa có HDV</b>
        </Checkbox>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            setKeyword('');
            setFilterTourId(undefined);
            setFilterStatus(undefined);
            setOnlyMissingGuide(false);
            fetchDepartures();
          }}
        >
          Làm mới
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={filteredDepartures}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 10, showTotal: (total) => `Tổng ${total} đợt khởi hành` }}
        scroll={{ x: 1120 }}
      />

      {/* ================= 1. MODAL THÊM / SỬA ĐỢT KHỞI HÀNH ================= */}
      <Modal
        title={editingId ? 'Sửa Đợt Khởi Hành' : 'Mở Bán Đợt Khởi Hành Mới'}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item
            name="tourId"
            label="Thuộc Tour Du Lịch"
            rules={[{ required: true, message: 'Vui lòng chọn Tour!' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Chọn tour muốn mở lịch..."
              disabled={Boolean(editingId)}
              onChange={(val) => {
                setModalTourId(val);
                const tourObj = allTours.find((t) => t.id === val);
                const curDate = form.getFieldValue('departureDate');
                if (curDate) {
                  form.setFieldValue('returnDate', calculateReturnDate(curDate, tourObj));
                }
              }}
              options={allTours.map((t) => ({
                value: t.id,
                label: `[${t.tourCode}] ${t.name} (${t.durationDays || 1}N${t.durationNights ?? 0}Đ)`,
              }))}
            />
          </Form.Item>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="departureDate" label="Ngày đi" rules={[{ required: true, message: 'Chọn ngày đi!' }]}>
              <DatePicker
                style={{ width: '100%' }}
                format="DD/MM/YYYY"
                disabledDate={(current) => current && current < dayjs().startOf('day')}
                onChange={(date) => form.setFieldValue('returnDate', calculateReturnDate(date, activeModalTour))}
              />
            </Form.Item>
            <Form.Item
              name="returnDate"
              label={`Ngày về (Tự động: ${activeModalTour?.durationDays || 1}N${activeModalTour?.durationNights ?? 0}Đ)`}
            >
              <DatePicker
                style={{ width: '100%' }}
                format="DD/MM/YYYY"
                disabled
                placeholder="Tự động tính theo ngày đi"
              />
            </Form.Item>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="adultPrice" label="Giá người lớn (VNĐ)" rules={[{ required: true, message: 'Nhập giá vé người lớn!' }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="childPrice" label="Giá trẻ em (VNĐ)" rules={[{ required: true, message: 'Nhập giá vé trẻ em!' }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="maxSeats" label="Tổng số chỗ mở bán" rules={[{ required: true, message: 'Nhập số chỗ mở bán!' }]}>
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="singleRoomSupplement" label="Phụ thu phòng đơn (VNĐ)">
              <InputNumber min={0} style={{ width: '100%' }} defaultValue={0} />
            </Form.Item>
          </div>

          {editingId && (
            <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="OPEN">Mở bán (OPEN)</Select.Option>
                <Select.Option value="CLOSED">Khóa sổ (CLOSED)</Select.Option>
                <Select.Option value="CANCELLED">Hủy chuyến (CANCELLED)</Select.Option>
              </Select>
            </Form.Item>
          )}

          <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
            <Space>
              <Button onClick={() => setIsModalOpen(false)}>Hủy</Button>
              <Button type="primary" htmlType="submit" loading={submitting}>Lưu</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* ================= 3. MODAL PHÂN CÔNG HƯỚNG DẪN VIÊN ================= */}
      <Modal
        title={
          <div>
            <TeamOutlined style={{ color: '#1677ff', marginRight: 8 }} />
            Phân công Hướng dẫn viên cho chuyến đi
          </div>
        }
        open={isGuideModalOpen}
        onCancel={() => setIsGuideModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setIsGuideModalOpen(false)}>
            Đóng
          </Button>
        ]}
        width={650}
        destroyOnClose
      >
        {selectedDepartureForGuide && (
          <div>
            {/* THÔNG TIN CHUYẾN ĐI */}
            <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 8, marginBottom: 16 }}>
              <div>Tour: <b>{selectedDepartureForGuide.tourName}</b></div>
              <div>
                Thời gian: <b>{dayjs(selectedDepartureForGuide.departureDate).format('DD/MM/YYYY')}</b> ➔ <b>{dayjs(selectedDepartureForGuide.returnDate).format('DD/MM/YYYY')}</b>
              </div>
            </div>

            {/* DANH SÁCH HDV HIỆN TẠI */}
            <h4 style={{ marginBottom: 8, color: '#1677ff' }}>Danh sách Hướng dẫn viên phụ trách:</h4>
            <List
              loading={guideLoading}
              dataSource={assignedGuides}
              locale={{ emptyText: 'Chưa có hướng dẫn viên nào được phân công cho chuyến này.' }}
              renderItem={(item) => (
                <List.Item
                  actions={[
                    <Popconfirm
                      key="delete"
                      title="Hủy phân công hướng dẫn viên này?"
                      onConfirm={() => handleRemoveGuide(item.id)}
                      okText="Hủy phân công"
                      cancelText="Không"
                    >
                      <Button type="text" danger icon={<DeleteOutlined />}>Xóa</Button>
                    </Popconfirm>
                  ]}
                >
                  <List.Item.Meta
                    avatar={<UserOutlined style={{ fontSize: 20, color: item.isLeadGuide ? '#faad14' : '#1677ff' }} />}
                    title={
                      <Space>
                        <b>{item.guideName}</b>
                        {item.isLeadGuide ? (
                          <Tag color="gold">⭐ Trưởng đoàn</Tag>
                        ) : (
                          <Tag color="blue">Phụ đoàn</Tag>
                        )}
                      </Space>
                    }
                    description={
                      <span style={{ fontSize: 13, color: '#666' }}>
                        <PhoneOutlined /> {item.guidePhone || 'Chưa có SĐT'} | Email: {item.guideEmail}
                      </span>
                    }
                  />
                </List.Item>
              )}
            />

            <Divider style={{ margin: '16px 0' }} />

            {/* FORM GÁN THÊM HDV */}
            <h4 style={{ marginBottom: 12, color: '#1677ff' }}>Thêm Hướng dẫn viên vào chuyến đi:</h4>
            <Form form={guideForm} layout="vertical" onFinish={handleAssignGuideSubmit}>
              <Form.Item
                name="userId"
                label="Chọn nhân viên Hướng dẫn viên"
                rules={[{ required: true, message: 'Vui lòng chọn hướng dẫn viên!' }]}
              >
                <Select
                  placeholder="-- Chọn nhân viên (ROLE_GUIDE) --"
                  showSearch
                  optionFilterProp="children"
                >
                  {availableGuides.map((guide) => (
                    <Select.Option key={guide.id} value={guide.id}>
                      👤 {guide.fullName} ({guide.phoneNumber || guide.email})
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item name="isLeadGuide" valuePropName="checked" initialValue={assignedGuides.length === 0}>
                <Checkbox>Đặt làm Trưởng đoàn (Lead Guide)</Checkbox>
              </Form.Item>

              <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" icon={<PlusOutlined />}>
                  Lưu Phân Công
                </Button>
              </Form.Item>
            </Form>
          </div>
        )}
      </Modal>

      {/* ================= 4. MODAL QUẢN LÝ ĐIỂM ĐÓN XE (TOUR PICKUP POINTS) ================= */}
      <Modal
        title={
          <div>
            <EnvironmentOutlined style={{ color: '#1890ff', marginRight: 8 }} />
            Quản lý Điểm đón xe cho chuyến đi
          </div>
        }
        open={isPickupModalOpen}
        onCancel={() => setIsPickupModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setIsPickupModalOpen(false)}>
            Đóng
          </Button>
        ]}
        width={700}
        destroyOnClose
      >
        {selectedDepartureForPickup && (
          <div>
            {/* THÔNG TIN CHUYẾN ĐI */}
            <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 8, marginBottom: 16 }}>
              <div>Tour: <b>{selectedDepartureForPickup.tourName}</b></div>
              <div>
                Khởi hành: <b>{dayjs(selectedDepartureForPickup.departureDate).format('DD/MM/YYYY')}</b>
                {' ➔ '}Về: <b>{dayjs(selectedDepartureForPickup.returnDate).format('DD/MM/YYYY')}</b>
              </div>
            </div>

            {/* FORM THÊM / SỬA ĐIỂM ĐÓN */}
            <Card size="small" style={{ background: '#fafafa', marginBottom: 16 }}>
              <Form form={pickupForm} layout="vertical" onFinish={handleSavePickupPoint}>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
                  <Form.Item
                    name="locationName"
                    label="Địa điểm đón khách"
                    rules={[{ required: true, message: 'Vui lòng nhập tên điểm đón!' }]}
                  >
                    <Input placeholder="VD: Nhà hát lớn Hà Nội / Cổng 1 Sân bay TSN" />
                  </Form.Item>
                  <Form.Item
                    name="pickupTime"
                    label="Giờ đón"
                    rules={[{ required: true, message: 'Vui lòng chọn giờ đón!' }]}
                  >
                    <TimePicker format="HH:mm" style={{ width: '100%' }} />
                  </Form.Item>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <Space>
                    {editingPickupId && (
                      <Button onClick={() => { setEditingPickupId(null); pickupForm.resetFields(); }}>
                        Hủy sửa
                      </Button>
                    )}
                    <Button type="primary" htmlType="submit" icon={<PlusOutlined />}>
                      {editingPickupId ? 'Cập nhật điểm đón' : 'Thêm điểm đón mới'}
                    </Button>
                  </Space>
                </div>
              </Form>
            </Card>

            {/* DANH SÁCH ĐIỂM ĐÓN HIỆN CÓ */}
            <h4 style={{ marginBottom: 8, color: '#1890ff' }}>
              Danh sách các điểm đón đã thiết lập ({pickupPoints.length}):
            </h4>
            <Table
              dataSource={pickupPoints}
              rowKey="id"
              loading={pickupLoading}
              size="small"
              pagination={false}
              locale={{ emptyText: 'Chưa có điểm đón nào. Hãy thêm điểm đón ở trên.' }}
              columns={[
                {
                  title: 'Giờ đón',
                  dataIndex: 'pickupTime',
                  key: 'pickupTime',
                  width: 120,
                  render: (t) => (
                    <Tag color="blue" icon={<ClockCircleOutlined />}>
                      {t ? t.substring(0, 5) : '—'}
                    </Tag>
                  ),
                },
                {
                  title: 'Địa điểm đón',
                  dataIndex: 'locationName',
                  key: 'locationName',
                  render: (text) => <strong>{text}</strong>,
                },
                {
                  title: 'Thao tác',
                  key: 'action',
                  width: 140,
                  render: (_, r) => (
                    <Space size="small">
                      <Button
                        type="link"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => handleEditPickupPoint(r)}
                      >
                        Sửa
                      </Button>
                      <Popconfirm
                        title="Xóa điểm đón này?"
                        onConfirm={() => handleDeletePickupPoint(r.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                      >
                        <Button type="link" danger size="small" icon={<DeleteOutlined />}>
                          Xóa
                        </Button>
                      </Popconfirm>
                    </Space>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Modal>

      {/* ================= 5. MODAL SPRING BATCH IMPORT CSV ĐỢT KHỞI HÀNH ================= */}
      <Modal
        title={
          <Space>
            <UploadOutlined style={{ color: '#0d6e6e' }} />
            <span>Import Đợt Khởi Hành Hàng Loạt (Spring Batch)</span>
          </Space>
        }
        open={isBatchModalOpen}
        onCancel={() => setIsBatchModalOpen(false)}
        width={680}
        footer={[
          <Button key="close" onClick={() => setIsBatchModalOpen(false)}>
            Đóng
          </Button>,
          <Button
            key="run"
            type="primary"
            icon={<UploadOutlined />}
            loading={batchUploading}
            disabled={!batchFile}
            onClick={handleRunBatchImport}
          >
            Chạy Spring Batch Job
          </Button>,
        ]}
        destroyOnClose
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Định dạng file CSV chuẩn (6 cột — Ngày về do Backend tự tính theo thời lượng Tour)"
          description={
            <div style={{ fontSize: 13 }}>
              <div>
                Cột bắt buộc: <code>tourCode,departureDate,adultPrice,childPrice,singleRoomSupplement,maxSeats</code>
              </div>
              <div style={{ marginTop: 4, color: '#475569' }}>
                Định dạng ngày: <code>YYYY-MM-DD</code> (VD: <code>2026-12-20</code>). Dòng dữ liệu sai sẽ được Spring Batch tự động bỏ qua (Skip) mà không làm gián đoạn các dòng hợp lệ.
              </div>
              <Button
                size="small"
                icon={<DownloadOutlined />}
                style={{ marginTop: 8 }}
                onClick={handleDownloadTemplate}
              >
                Tải file CSV mẫu
              </Button>
            </div>
          }
        />

        <Upload.Dragger
          accept=".csv"
          maxCount={1}
          beforeUpload={(file) => {
            setBatchFile(file);
            setBatchResult(null);
            return false; // Ngăn AntD tự upload, chỉ upload khi bấm nút Chạy Job
          }}
          onRemove={() => {
            setBatchFile(null);
            setBatchResult(null);
          }}
          fileList={batchFile ? [batchFile] : []}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined style={{ color: '#0d6e6e' }} />
          </p>
          <p className="ant-upload-text">Nhấn hoặc kéo thả file <b>.csv</b> vào đây</p>
          <p className="ant-upload-hint">Hỗ trợ nhập hàng loạt nhiều đợt khởi hành cho nhiều Tour cùng lúc</p>
        </Upload.Dragger>

        {batchResult && (
          <div style={{ marginTop: 18 }}>
            <Divider style={{ margin: '12px 0' }}>
              <Space>
                <CheckCircleOutlined style={{ color: '#16a34a' }} />
                <span>Kết quả thực thi Job #{batchResult.jobExecutionId}</span>
                <Tag color={batchResult.batchStatus === 'COMPLETED' ? 'green' : 'orange'}>
                  {batchResult.batchStatus}
                </Tag>
              </Space>
            </Divider>

            <Row gutter={12} style={{ marginBottom: 12 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="Tổng dòng đọc" value={batchResult.totalRead ?? 0} />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="Nạp thành công"
                    value={batchResult.totalInserted ?? 0}
                    valueStyle={{ color: '#16a34a' }}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="Bỏ qua lỗi (Skip)"
                    value={batchResult.totalSkipped ?? 0}
                    valueStyle={{ color: batchResult.totalSkipped > 0 ? '#dc2626' : '#64748b' }}
                  />
                </Card>
              </Col>
            </Row>

            {batchResult.errors?.length > 0 && (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                message={`Chi tiết ${batchResult.errors.length} dòng bị bỏ qua (Skip Policy):`}
                description={
                  <ul style={{ margin: '4px 0 0', paddingLeft: 18, maxHeight: 160, overflowY: 'auto' }}>
                    {batchResult.errors.map((errMsg, idx) => (
                      <li key={idx} style={{ fontSize: 12.5 }}>{errMsg}</li>
                    ))}
                  </ul>
                }
              />
            )}
          </div>
        )}
      </Modal>
    </Card>
  );
};

export default TourDepartureManagement;
