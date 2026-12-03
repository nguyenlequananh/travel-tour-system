import React, { useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { message, Spin } from 'antd';
import { useAuth } from '../context/AuthContext';

const decodeJwtPayloadUtf8 = (token) => {
  const payloadBase64Url = token.split('.')[1];
  const base64 = payloadBase64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8').decode(bytes));
};

const OAuth2RedirectHandler = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const processedRef = useRef(false);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    const params = new URLSearchParams(location.search);
    const token = params.get('token');

    if (token) {
      try {
        const decodedPayload = decodeJwtPayloadUtf8(token);

        const user = {
          id: decodedPayload.userId,
          email: decodedPayload.sub,
          fullName: decodedPayload.fullName,
          roles: decodedPayload.roles || ['ROLE_CUSTOMER'],
          token: token,
        };

        login(user, token);
        message.success(`Đăng nhập Google thành công! Chào mừng ${user.fullName}`);

        if (user.roles.includes('ROLE_ADMIN') || user.roles.includes('ADMIN')) {
          navigate('/admin/dashboard', { replace: true });
        } else if (user.roles.includes('ROLE_GUIDE') || user.roles.includes('GUIDE')) {
          navigate('/guide', { replace: true });
        } else {
          navigate('/', { replace: true });
        }
      } catch (err) {
        console.error('Lỗi giải mã token OAuth2:', err);
        message.error('Lỗi khi xử lý token đăng nhập!');
        navigate('/', { replace: true });
      }
    } else {
      message.error('Đăng nhập Google thất bại!');
      navigate('/', { replace: true });
    }
  }, [location.search, navigate, login]);

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
      <Spin size="large" />
      <div style={{ marginTop: 16, fontSize: 16, color: '#1677ff', fontWeight: 600 }}>
        Đang xác thực thông tin đăng nhập từ Google...
      </div>
    </div>
  );
};

export default OAuth2RedirectHandler;
