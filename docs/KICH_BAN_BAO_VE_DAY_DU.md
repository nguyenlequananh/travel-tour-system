# Kịch Bản Bảo Vệ Đầy Đủ (Đồng Bộ Toàn Bộ Tính Năng Nổi Bật) — TravelHub

> Bản kịch bản đầy đủ chứa toàn bộ các điểm sáng của hệ thống (đánh dấu `⭐ BẮT BUỘC` và `🔥 TÙY CHỌN / DỰ PHÒNG Q&A`) để bạn chủ động lọc theo tốc độ nói sao cho trọn bộ Trình bày + Demo nằm gọn trong **10 phút** (5 phút cuối trả lời chất vấn).
> Xem kèm tài liệu đọc hiểu code chi tiết từng dòng Backend tại `docs/DOC_HIEU_CODE_BACKEND.md`.

## Checklist chuẩn bị 5 phút trước khi lên bàn chiếu
1. Chạy `docs/start-all.bat` (đợi `http://localhost:8761` hiện đủ 3 dòng xanh `UP (1)`: `API-GATEWAY`, `CORE-SERVICE`, `NOTIFICATION-SERVICE`).
2. Đóng toàn bộ tab cá nhân (Facebook, YouTube...). Mở gọn **4 tab + 1 tool**:
   - **Tab 1**: `docs/SLIDE_BAO_VE_TRAVELHUB.pdf` (hoặc `.html` bấm `F11` trình chiếu Fullscreen).
   - **Tab 2 (Ẩn danh — Guest → Customer → Guide)**: `http://localhost:5173`.
   - **Tab 3 (Profile khác — Admin đã login sẵn `xuananh@gmail.com`)**: `http://localhost:5173/admin/dashboard`.
   - **Tab 4**: `http://localhost:8761` (Eureka Dashboard).
   - **Ứng dụng mở sẵn thu gọn dưới Taskbar**: `scripts/run_overbooking_demo.bat` (đăng nhập sẵn Customer `lepodz2503@gmail.com`).
3. File CSV mẫu: `docs/demo_departures_batch.csv` (3 dòng đúng + 2 dòng cố tình sai).
4. Thẻ test VNPay: **NCB** · `9704198526191432198` · `NGUYEN VAN A` · `07/15` · OTP `123456`.

## Phần 1 — Giới thiệu dự án (~1 phút · Slide 1–2)
- Kể 3 nỗi đau thực tế (tư vấn & so sánh chậm; bán vượt chỗ & giữ chỗ ảo; HDV điểm danh giấy & Admin nhập lịch tay).
- Giới thiệu **TravelHub** phục vụ khép kín **4 nhóm người dùng**: Guest, Customer, Guide và Admin.

## Phần 2 — Kịch bản Demo ĐẦY ĐỦ theo 4 nhóm người dùng (~5–6 phút)
### 1. Guest (Chưa đăng nhập)
- `⭐` **So sánh 2–3 Tour + Gemini AI phân tích** (`/`): Chọn 2 tour → *So sánh ngay* → chỉ nhãn *Giá tốt nhất* → bấm chip tiêu chí để AI phân tích.
- `⭐` **Chatbot Gemini AI trả Thẻ Tour đặt ngay**: Bấm gợi ý *"Gợi ý tour biển dưới 5 triệu từ TP.HCM"* → bấm **"Xem & Đặt →"** trên thẻ tour thật.
- `⭐` **Bản đồ Hành trình Tương tác Leaflet** (`/tours/12` Nhật Bản): Chỉ tổng quãng đường Haversine (~km) → bấm nút các chặng để bản đồ bay mượt `flyTo`.
- `🔥` **AI Phác thảo Tour Khách Đoàn B2B** (`/custom-tour`): Bấm mẫu nhanh 50 khách → nhờ AI phác thảo lịch trình & dự trù ngân sách → bấm **"Đính kèm vào Yêu cầu gửi Admin"** → gửi form.

### 2. Customer (Khách hàng đã đăng nhập)
- `⭐` **Đăng nhập (JWT / Google OAuth2)** → **Đặt tour áp mã `TRAVEL2026`** (nhấn mạnh API trả lời tức thì vì đã đẩy gửi mail sang RabbitMQ).
- `⭐` **Thanh toán VNPay Sandbox** (thẻ NCB + OTP `123456`) → chỉ **chuông đỏ WebSocket nhảy số real-time**.
- `⭐` **Vé của tôi (`/my-bookings`)**: Tải **Vé PDF tiếng Việt** chuẩn Unicode (`arial.ttf`).
- `⭐ / 🔥` **Chứng minh Chống Bán Vượt Chỗ 10 Luồng Thật** (`run_overbooking_demo.bat`): Chọn chuyến ít ghế (VD 6 ghế), bắn `10 luồng × 2 vé` → **đúng 3 luồng thắng (6 ghế), 7 luồng bị chặn, ghế DB = `0` (`SOLD_OUT`), 0 âm ghế** → bấm **"Hủy đơn test & Trả ghế"** trả sạch DB.

### 3. Guide (Hướng dẫn viên — `testuser999@gmail.com`)
- `⭐` Mở `/guide` (3 chuyến ưu tiên ngày gần nhất) → mở **Drawer Điểm danh** chuyến Nhật Bản: hành khách xếp chuẩn **`05:00` → `05:45` → `Tự túc`** → tick điểm danh + **Xuất Excel danh sách đoàn**.

### 4. Admin & Microservices (`xuananh@gmail.com`)
- `⭐` **Dashboard** (`/admin/dashboard`): 4 KPI + biểu đồ 11 tháng + **Xuất Excel tài chính**.
- `⭐` **Bảng Lịch Khởi Hành Tổng Hợp + Spring Batch 6** (`/admin/departures`): Lọc 4 tiêu chí + **⭐ Trưởng đoàn** → **Import CSV `demo_departures_batch.csv`** (5 dòng đọc → 3 nạp thành công + 2 skip có lý do lỗi) → bảng tổng tự hiện ngay 3 chuyến mới.
- `⭐` **Duyệt Hủy & Hoàn tiền** (`/admin/cancellations`): Bấm duyệt đơn `BK-202611-CAN1` (`PENDING`) → RabbitMQ đẩy mail hoàn tiền.
- `🔥` **Yêu cầu Tour Đoàn** (`/admin/custom-tours`): Mở chi tiết xem bản phác thảo AI khách vừa đính kèm.
- `⭐` **Nhật ký Email** (`/admin/email-logs` từ DB riêng `travel_notification_db` qua Gateway JWT) + **Eureka Dashboard (`:8761`)** xanh `UP (1)`.

## Phần 3 — Thiết kế Hệ thống (Slide 3–4 · ~1p 30s)
- Trình bày sơ đồ 3 vùng màu: **Xanh nét liền (Hệ thống tự code)** · **Xám/Cam (Hạ tầng DB + RabbitMQ)** · **Hồng nét đứt (VNPay, Google OAuth2, Gemini AI, Gmail SMTP)** bằng ẩn dụ đời thường (Cổng lễ tân, Danh bạ nội bộ, Tờ giấy order bếp).

## Phần 4 — Khoe Công nghệ Vượt chuẩn & Kết quả (Slide 6–8 · ~1p 30s)
- Spring Boot 4.1.1 + 4 Microservices (WebFlux Gateway JWT Filter) · Database per Service + RabbitMQ Retry/DLQ · Spring Batch 6 · Gemini AI Grounding (3 tính năng) + Leaflet Map · 65/65 Spring Test + Python Overbooking Tool · Docker Compose 7 Container.
