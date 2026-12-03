import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Tag, Space, Button } from 'antd';
import {
  EnvironmentOutlined,
  CompassOutlined,
  AimOutlined,
} from '@ant-design/icons';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Chuẩn hóa chuỗi bỏ dấu tiếng Việt để so khớp tên thành phố/địa danh chính xác
const normalizeText = (str = '') =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

// Kho tọa độ địa lý (Lat, Lng) các thành phố & điểm tham quan du lịch Việt Nam - Quốc tế
const LOCATION_COORDS = [
  { keys: ['tp. ho chi minh', 'tp.hcm', 'ho chi minh', 'sai gon'], label: 'TP. Hồ Chí Minh', coords: [10.8231, 106.6297] },
  { keys: ['ha noi', 'noi bai'], label: 'Hà Nội', coords: [21.0285, 105.8542] },
  { keys: ['da nang', 'son tra', 'my khe'], label: 'Đà Nẵng', coords: [16.0544, 108.2022] },
  { keys: ['ba na', 'cau vang'], label: 'Bà Nà Hills (Cầu Vàng)', coords: [15.9977, 107.9881] },
  { keys: ['hoi an', 'pho co hoi an'], label: 'Phố Cổ Hội An', coords: [15.8801, 108.338] },
  { keys: ['phu quoc', 'dinh cau', 'grand world'], label: 'Đảo Ngọc Phú Quốc', coords: [10.227, 103.9631] },
  { keys: ['hon thom', 'sunset town'], label: 'Cáp Treo Hòn Thơm', coords: [9.9547, 104.0176] },
  { keys: ['sa pa', 'sapa', 'cat cat'], label: 'Thị xã Sa Pa', coords: [22.3364, 103.8438] },
  { keys: ['fansipan'], label: 'Đỉnh Fansipan (3.143m)', coords: [22.3033, 103.775] },
  { keys: ['ha long', 'tuan chau', 'sung sot'], label: 'Vịnh Hạ Long', coords: [20.9101, 107.1839] },
  { keys: ['ha giang', 'quan ba'], label: 'TP. Hà Giang', coords: [22.8233, 104.9836] },
  { keys: ['dong van', 'lung cu'], label: 'Cao nguyên đá Đồng Văn', coords: [23.2775, 105.3627] },
  { keys: ['ma pi leng', 'nho que'], label: 'Đèo Mã Pí Lèng & Sông Nho Quế', coords: [23.2435, 105.4126] },
  { keys: ['quy nhon', 'ghenh rang'], label: 'TP. Quy Nhơn', coords: [13.7829, 109.2196] },
  { keys: ['ky co', 'eo gio'], label: 'Kỳ Co — Eo Gió', coords: [13.8698, 109.3225] },
  { keys: ['nha trang', 'ponagar'], label: 'Vịnh Nha Trang', coords: [12.2388, 109.1967] },
  { keys: ['vinwonders', 'hon tre'], label: 'VinWonders Hòn Tre', coords: [12.2219, 109.2421] },
  { keys: ['da lat', 'datanla', 'tuyen lam'], label: 'TP. Đà Lạt', coords: [11.9404, 108.4583] },
  { keys: ['cau dat'], label: 'Đồi chè Cầu Đất', coords: [11.8744, 108.5453] },
  { keys: ['my tho', 'ben tre'], label: 'Mỹ Tho — Bến Tre', coords: [10.3541, 106.3647] },
  { keys: ['can tho', 'cai rang', 'ninh kieu'], label: 'Cần Thơ (Chợ nổi Cái Răng)', coords: [10.0056, 105.7469] },
  { keys: ['tra su'], label: 'Rừng Tràm Trà Sư', coords: [10.5764, 105.0439] },
  { keys: ['bangkok', 'wat arun', 'iconsiam'], label: 'Bangkok (Thái Lan)', coords: [13.7563, 100.5018] },
  { keys: ['pattaya', 'coral'], label: 'Pattaya & Đảo Coral', coords: [12.9236, 100.8825] },
  { keys: ['singapore', 'gardens by the bay', 'sentosa'], label: 'Singapore', coords: [1.2816, 103.8636] },
  { keys: ['malacca'], label: 'Thành phố cổ Malacca', coords: [2.1896, 102.2501] },
  { keys: ['kuala lumpur', 'petronas', 'batu'], label: 'Kuala Lumpur (Tháp Đôi)', coords: [3.1579, 101.7116] },
  { keys: ['tokyo', 'asakusa', 'ginza', 'narita'], label: 'Tokyo (Nhật Bản)', coords: [35.6762, 139.6503] },
  { keys: ['phu si', 'kawaguchi', 'oshino'], label: 'Núi Phú Sĩ & Hồ Kawaguchi', coords: [35.3606, 138.7274] },
  { keys: ['kyoto', 'sagano', 'kinkakuji'], label: 'Cố đô Kyoto', coords: [35.0116, 135.7681] },
  { keys: ['osaka', 'dotonbori'], label: 'TP. Osaka', coords: [34.6937, 135.5023] },
];

const findLocationByName = (text) => {
  const norm = normalizeText(text);
  if (!norm) return null;
  return LOCATION_COORDS.find((loc) => loc.keys.some((k) => norm.includes(k))) || null;
};

// Công thức lượng giác cầu Haversine tính khoảng cách (km) giữa 2 tọa độ Lat/Lng
const calcDistanceKm = ([lat1, lon1], [lat2, lon2]) => {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Tạo ghim số thứ tự đẹp bằng divIcon của Leaflet (không bị lỗi mất ảnh marker mặc định khi build Vite)
const createStepIcon = (stepNum, bgColor) =>
  L.divIcon({
    className: 'th-map-pin',
    html: `<div style="
      width: 30px; height: 30px; border-radius: 50%;
      background: ${bgColor}; color: #ffffff;
      border: 3px solid #ffffff;
      box-shadow: 0 3px 10px rgba(15,23,42,0.35);
      display: flex; align-items: center; justify-content: center;
      font-weight: 800; font-size: 12.5px; font-family: inherit;
    ">${stepNum}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });

const TourRouteMap = ({ tour, itineraries = [] }) => {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const [activeStopIdx, setActiveStopIdx] = useState(null);

  // 1. Tự động trích xuất chuỗi điểm dừng theo đúng thứ tự từ điểm đi -> lịch trình -> điểm đến
  const stops = useMemo(() => {
    const list = [];
    const seenLabels = new Set();

    const addStop = (loc, role, subtitle) => {
      if (!loc || seenLabels.has(loc.label)) return;
      seenLabels.add(loc.label);
      list.push({
        label: loc.label,
        coords: loc.coords,
        role, // START | WAYPOINT | END
        subtitle,
      });
    };

    // Chặng 1: Điểm khởi hành
    const depLoc = findLocationByName(tour?.departureCity);
    addStop(depLoc, 'START', `Điểm khởi hành: ${tour?.departureCity}`);

    // Các điểm tham quan dọc theo lịch trình từng ngày
    const sortedItins = [...(itineraries || [])].sort(
      (a, b) => (a.dayNumber || 0) - (b.dayNumber || 0)
    );
    sortedItins.forEach((itin) => {
      const combined = normalizeText(`${itin.title || ''} ${itin.details || ''}`);
      LOCATION_COORDS.forEach((loc) => {
        if (loc.keys.some((k) => combined.includes(k))) {
          addStop(loc, 'WAYPOINT', `Ngày ${itin.dayNumber}: ${itin.title}`);
        }
      });
    });

    // Đảm bảo luôn có Điểm đến chính của tour
    const destLoc = findLocationByName(tour?.destinationCity);
    addStop(destLoc, 'END', `Điểm đến chính: ${tour?.destinationCity}`);

    // Đánh dấu chặng cuối là END (màu cam nổi bật)
    if (list.length >= 2) {
      list[list.length - 1].role = 'END';
    }
    return list;
  }, [tour, itineraries]);

  // 2. Tính tổng quãng đường ước tính theo Haversine (km)
  const totalDistanceKm = useMemo(() => {
    if (stops.length < 2) return 0;
    let sum = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      sum += calcDistanceKm(stops[i].coords, stops[i + 1].coords);
    }
    return Math.round(sum);
  }, [stops]);

  // 3. Khởi tạo & vẽ bản đồ Leaflet + OpenStreetMap
  useEffect(() => {
    if (!mapContainerRef.current || stops.length === 0) return;

    // Dọn instance cũ nếu đổi sang tour khác
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      scrollWheelZoom: false,
    });
    mapInstanceRef.current = map;

    // Lớp bản đồ nền OpenStreetMap miễn phí
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    // Vẽ đường nối lộ trình nét đứt màu Teal
    const latLngs = stops.map((s) => s.coords);
    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#0d6e6e',
        weight: 3.5,
        opacity: 0.85,
        dashArray: '8, 8',
      }).addTo(map);
    }

    // Cắm ghim từng chặng với màu phân cấp rõ ràng
    markersRef.current = stops.map((stop, idx) => {
      const color =
        stop.role === 'START'
          ? '#0b2545'
          : stop.role === 'END'
            ? '#e85d04'
            : '#0d6e6e';

      const roleLabel =
        stop.role === 'START'
          ? '🛫 Khởi hành'
          : stop.role === 'END'
            ? '📍 Đích đến'
            : `🚩 Chặng ${idx + 1}`;

      const marker = L.marker(stop.coords, {
        icon: createStepIcon(idx + 1, color),
      }).addTo(map);

      marker.bindPopup(
        `<div style="min-width: 180px; font-family: 'Plus Jakarta Sans', sans-serif;">
          <div style="font-size: 11px; font-weight: 700; color: ${color}; text-transform: uppercase;">${roleLabel}</div>
          <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin: 2px 0 4px;">${stop.label}</div>
          <div style="font-size: 12px; color: #475569; line-height: 1.45;">${stop.subtitle}</div>
        </div>`
      );
      return marker;
    });

    // Tự động cân khung nhìn vừa khít toàn tuyến
    if (latLngs.length >= 2) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [44, 44] });
    } else {
      map.setView(latLngs[0], 11);
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [stops]);

  const handleFlyToStop = (idx) => {
    const map = mapInstanceRef.current;
    const stop = stops[idx];
    const marker = markersRef.current[idx];
    if (!map || !stop) return;

    setActiveStopIdx(idx);
    map.flyTo(stop.coords, 11, { duration: 1.1 });
    if (marker) {
      setTimeout(() => marker.openPopup(), 450);
    }
  };

  const handleResetView = () => {
    const map = mapInstanceRef.current;
    if (!map || stops.length === 0) return;
    setActiveStopIdx(null);
    map.closePopup();
    if (stops.length >= 2) {
      map.fitBounds(L.latLngBounds(stops.map((s) => s.coords)), { padding: [44, 44] });
    } else {
      map.setView(stops[0].coords, 11);
    }
  };

  if (stops.length === 0) return null;

  return (
    <Card
      title={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
            <CompassOutlined style={{ color: '#0d6e6e', marginRight: 8 }} />
            Bản đồ lộ trình hành trình tương tác
          </span>
          <Space size={8} wrap>
            {totalDistanceKm > 0 && (
              <Tag color="cyan" style={{ margin: 0, borderRadius: 999, fontWeight: 700 }}>
                Tổng tuyến: ~{totalDistanceKm.toLocaleString('vi-VN')} km
              </Tag>
            )}
            <Button size="small" icon={<AimOutlined />} onClick={handleResetView} style={{ borderRadius: 8, fontWeight: 600 }}>
              Xem toàn tuyến
            </Button>
          </Space>
        </div>
      }
      style={{ marginBottom: 24, borderColor: '#e2e8f0' }}
    >
      {/* DÃY CHẶNG ĐIỂM DỪNG TƯƠNG TÁC (BẤM ĐỂ BAY TỚI ĐỊA DANH) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>
          <EnvironmentOutlined style={{ color: '#0d6e6e', marginRight: 4 }} />
          Chọn điểm dừng để phóng to:
        </span>
        {stops.map((stop, idx) => {
          const isActive = activeStopIdx === idx;
          const dotColor =
            stop.role === 'START' ? '#0b2545' : stop.role === 'END' ? '#e85d04' : '#0d6e6e';
          return (
            <button
              key={stop.label}
              type="button"
              onClick={() => handleFlyToStop(idx)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 11px',
                borderRadius: 999,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                border: isActive ? `1.5px solid ${dotColor}` : '1px solid #cbd5e1',
                background: isActive ? dotColor : '#f8fafc',
                color: isActive ? '#ffffff' : '#0f172a',
                transition: 'all 0.2s ease',
              }}
            >
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: isActive ? 'rgba(255,255,255,0.22)' : dotColor,
                  color: '#ffffff',
                  fontSize: 11,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {idx + 1}
              </span>
              {stop.label}
            </button>
          );
        })}
      </div>

      {/* KHUNG BẢN ĐỒ LEAFLET */}
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: 360,
          borderRadius: 12,
          border: '1px solid #cbd5e1',
          overflow: 'hidden',
          zIndex: 1,
        }}
      />

      {/* CHÚ THÍCH MÀU GHIM */}
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 10, fontSize: 12, color: '#64748b' }}>
        <span>
          <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#0b2545', marginRight: 5 }} />
          Điểm khởi hành
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#0d6e6e', marginRight: 5 }} />
          Điểm dừng tham quan theo lịch trình
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#e85d04', marginRight: 5 }} />
          Điểm đến cuối tuyến
        </span>
      </div>
    </Card>
  );
};

export default TourRouteMap;
