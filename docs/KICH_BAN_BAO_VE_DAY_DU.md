# Kịch Bản Bảo Vệ Đầy Đủ (Đồng Bộ Triển Khai Cloud HTTPS + Toàn Bộ Tính Năng) — TravelHub

> Bản kịch bản đầy đủ đã cập nhật **triển khai thực tế trên Cloud VPS HTTPS (`https://103-82-195-201.sslip.io`)** kèm phương án dự phòng Localhost. Các mục đánh dấu `⭐ BẮT BUỘC` và `🔥 TÙY CHỌN / DỰ PHÒNG Q&A` giúp bạn lọc gọn trong **9 phút 30 – 10 phút** (5 phút cuối trả lời chất vấn).
> Xem kèm tài liệu đọc hiểu code chi tiết từng dòng Backend & Cloud tại `docs/DOC_HIEU_CODE_BACKEND.md`.

---

## Checklist chuẩn bị 5 phút trước khi lên bàn chiếu

### Phương án 1 (CHÍNH — Demo trực tiếp trên Cloud HTTPS, ăn trọn điểm Cloud!)
1. Vào `my.cloudfly.vn` → chọn máy chủ **`travelhub-system` (`103.82.195.201`)** → bấm **Bật (`Start`)** trước giờ lên chiếu **5 phút** *(Caddy SSL + toàn bộ 7 container Docker tự khởi động nhờ `restart: always`)*.
2. Chờ ~2 phút, mở kiểm tra nhanh `https://103-82-195-201.sslip.io` (hiện đủ 12 tour + ổ khóa HTTPS) và `http://103.82.195.201:8761` (Eureka hiện đủ 3 dòng xanh `UP (1)`: `API-GATEWAY`, `CORE-SERVICE`, `NOTIFICATION-SERVICE`).
3. Đóng toàn bộ tab cá nhân (Facebook, YouTube, Zalo...). Mở gọn **4 tab + 1 tool**:
   - **Tab 1**: `docs/SLIDE_BAO_VE_TRAVELHUB.pdf` (hoặc `.html` bấm `F11` trình chiếu Fullscreen).
   - **Tab 2 (Cửa sổ Ẩn danh — Guest → Customer → Guide)**: `https://103-82-195-201.sslip.io`.
   - **Tab 3 (Profile trình duyệt khác — Admin đã login sẵn `xuananh@gmail.com`)**: `https://103-82-195-201.sslip.io/admin/dashboard`.
   - **Tab 4**: `http://103.82.195.201:8761` (Eureka Dashboard trên Cloud).
   - **Ứng dụng thu gọn dưới Taskbar**: `scripts/run_overbooking_demo.bat` → điền `https://103-82-195-201.sslip.io` vào ô **API Gateway URL**, đăng nhập sẵn Customer `lepodz2503@gmail.com`.

### Phương án 2 (DỰ PHÒNG — Nếu mạng Wi-Fi phòng chiếu yếu/mất kết nối)
- Chạy `docs/start-all.bat` trên laptop và đổi URL sang `http://localhost:5173` + `http://localhost:8761` (100% tính năng y hệt Cloud).

### Tài nguyên sẵn sàng
- File CSV mẫu Spring Batch: `docs/demo_departures_batch.csv` (3 dòng hợp lệ + 2 dòng cố tình sai).
- Thẻ test VNPay Sandbox: **NCB** · `9704198526191432198` · `NGUYEN VAN A` · `07/15` · OTP `123456`.

---

## Phần 1 — Giới thiệu dự án & Điểm nhấn Cloud (~1 phút · Slide 1–2)
- Kể 3 nỗi đau thực tế (tư vấn & so sánh chậm; bán vượt chỗ & giữ chỗ ảo; HDV điểm danh giấy & Admin nhập lịch tay).
- Giới thiệu **TravelHub** phục vụ khép kín **4 nhóm người dùng** (Guest, Customer, Guide, Admin) và nhấn mạnh ngay câu chốt gây ấn tượng:
  > *"Toàn bộ hệ thống 4 Microservices (7 Docker Container) hiện đã được em triển khai chạy thực tế trên Cloud VPS Ubuntu kèm chứng chỉ HTTPS tại địa chỉ **`https://103-82-195-201.sslip.io`**, hôm nay em xin phép demo trực tiếp trên môi trường Cloud thật!"*

---

## Phần 2 — Kịch bản Demo ĐẦY ĐỦ theo 4 nhóm người dùng (~5–6 phút)

### 1. Guest (Chưa đăng nhập — trên `https://103-82-195-201.sslip.io`)
- `⭐` **So sánh 2–3 Tour + Gemini AI phân tích** (`/`): Chọn 2 tour → *So sánh ngay* → chỉ nhãn *Giá tốt nhất* → bấm chip tiêu chí để AI phân tích từ dữ liệu DB thật.
- `⭐` **Chatbot Gemini AI trả Thẻ Tour đặt ngay**: Bấm gợi ý *"Gợi ý tour biển dưới 5 triệu từ TP.HCM"* → chỉ 3 **Thẻ Tour thật** (Grounding chống bịa giá) → bấm **"Xem & Đặt →"**.
- `⭐` **Bản đồ Hành trình Tương tác Leaflet** (`/tours/12` Nhật Bản hoặc tour vừa mở): Chỉ tổng quãng đường Haversine (~km) → bấm nút các chặng để bản đồ bay mượt `flyTo`.
- `🔥` **AI Phác thảo Tour Khách Đoàn B2B** (`/custom-tour`): Bấm mẫu nhanh 50 khách → nhờ AI phác thảo lịch trình & dự trù ngân sách → bấm **"Đính kèm vào Yêu cầu gửi Admin"** → gửi form.

### 2. Customer (Khách hàng đã đăng nhập)
- `⭐` **Đăng nhập (JWT hoặc Google OAuth2 qua HTTPS)** → **Đặt tour áp mã `TRAVEL2026`** (nhấn mạnh API trả lời tức thì vì đã đẩy gửi mail sang RabbitMQ).
- `⭐` **Thanh toán VNPay Sandbox** (thẻ NCB + OTP `123456`) → quay về `https://103-82-195-201.sslip.io/payment-callback` → chỉ **chuông đỏ WebSocket (`wss://`) nhảy số real-time**.
- `⭐` **Vé của tôi (`/my-bookings`)**: Tải **Vé PDF tiếng Việt** chuẩn Unicode (`arial.ttf` nhúng `IDENTITY_H`).
- `⭐ / 🔥` **Chứng minh Chống Bán Vượt Chỗ 10 Luồng Thật lên Cloud** (`run_overbooking_demo.bat` trỏ `https://103-82-195-201.sslip.io`): Chọn chuyến ít ghế (VD 6 ghế), bắn `10 luồng × 2 vé` → **đúng 3 luồng thắng (6 ghế), 7 luồng bị chặn, ghế DB = `0` (`SOLD_OUT`), 0 âm ghế** → bấm **"Hủy đơn test & Trả ghế"** trả sạch DB.

### 3. Guide (Hướng dẫn viên — `testuser999@gmail.com`)
- `⭐` Mở `/guide` (3 chuyến ưu tiên ngày gần nhất) → mở **Drawer Điểm danh** chuyến Nhật Bản: hành khách xếp chuẩn **`05:00` → `05:45` → `Tự túc`** → tick điểm danh + **Xuất Excel danh sách đoàn**.

### 4. Admin, Microservices & Cloud Infrastructure (`xuananh@gmail.com`)
- `⭐` **Dashboard** (`/admin/dashboard`): 4 KPI + biểu đồ doanh thu theo tháng + **Xuất Excel tài chính**.
- `⭐` **Bảng Lịch Khởi Hành Tổng Hợp + Spring Batch 6** (`/admin/departures`): Lọc 4 tiêu chí + **⭐ Trưởng đoàn** → **Import CSV `demo_departures_batch.csv`** (5 dòng đọc → 3 nạp thành công + 2 skip có lý do lỗi) → bảng tổng tự hiện ngay 3 chuyến mới.
- `⭐` **Duyệt Hủy & Hoàn tiền** (`/admin/cancellations`): Bấm duyệt đơn `PENDING` → RabbitMQ đẩy mail hoàn tiền.
- `🔥` **Yêu cầu Tour Đoàn** (`/admin/custom-tours`): Mở chi tiết xem bản phác thảo AI khách vừa đính kèm.
- `⭐` **Nhật ký Email** (`/admin/email-logs` từ DB riêng `travel_notification_db` qua Gateway JWT) + chuyển sang **Tab 4 Eureka Cloud (`http://103.82.195.201:8761`)** thấy đủ 3 dịch vụ xanh `UP (1)` đang chạy thực tế trên VPS!

---

## Phần 3 — Thiết kế Hệ thống & Triển khai Cloud (Slide 3–4 · ~1p 30s)
- Trình bày sơ đồ 3 vùng màu: **Xanh nét liền (Hệ thống tự code)** · **Xám/Cam (Hạ tầng DB + RabbitMQ)** · **Hồng nét đứt (VNPay, Google OAuth2, Gemini AI, Gmail SMTP)** bằng ẩn dụ đời thường (Cổng lễ tân, Danh bạ nội bộ, Tờ giấy order bếp).
- Giải thích ngắn gọn kiến trúc **Cloud Production**: **Caddy Reverse Proxy (HTTPS Let's Encrypt tự động)** đứng trước cụm **7 Docker Containers** trên VPS Ubuntu 22.04 (4 GB RAM + 2 GB Swap), khóa toàn bộ cổng DB (`3306`), RabbitMQ AMQP (`5672`), Core (`8081`), Notification (`8082`) về nội bộ `127.0.0.1` chống truy cập trái phép từ Internet.

---

## Phần 4 — Khoe Công nghệ Vượt chuẩn & Kết quả (Slide 6–8 · ~1p 30s)
- Spring Boot 4.1.1 + 4 Microservices (WebFlux Gateway JWT Filter) · Database per Service + RabbitMQ Retry/DLQ · Spring Batch 6 · Gemini AI Grounding (3 tính năng) + Leaflet Map · 65/65 Spring Test + Python Overbooking Tool · **Triển khai thực tế Docker Compose 7 Container trên Cloud VPS + Caddy HTTPS (`https://103-82-195-201.sslip.io`)**.
- **Nhắc sau buổi bảo vệ**: Vào `my.cloudfly.vn` bấm **Tắt (`Stop`)** hoặc **Xóa (`Delete`)** VPS khi đã có điểm để tiết kiệm chi phí!
