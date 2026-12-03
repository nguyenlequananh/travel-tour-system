# -*- coding: utf-8 -*-
"""
TravelHub Concurrency & Overbooking Load-Test GUI Tool (External Client)
------------------------------------------------------------------------
Công cụ kiểm thử tranh chấp đặt chỗ đồng thời chạy ĐỘC LẬP bên ngoài
(tương tự JMeter / k6), KHÔNG chỉnh sửa 1 dòng code Backend production.

Cơ chế:
1. Đăng nhập lấy JWT Token thật qua API Gateway (:8088/api/v1/auth/login).
2. Nạp danh sách các đợt khởi hành đang OPEN từ MariaDB qua Gateway.
3. Tạo N luồng Python (threading.Thread) đồng bộ tại vạch xuất phát bằng
   threading.Barrier(N) -> bắn đồng loạt N HTTP POST /api/v1/bookings
   tại cùng 1 mili-giây xuyên qua API Gateway (:8088) -> Core Service (:8081)
   -> Khóa bi quan PESSIMISTIC_WRITE (SELECT ... FOR UPDATE) trên MariaDB.
4. Đối chiếu lại số ghế còn lại trong DB để chứng minh KHÔNG BAO GIỜ ÂM GHẾ.
5. Hỗ trợ hủy nhanh các đơn test vừa tạo (POST /api/v1/bookings/cancel) để
   trả lại nguyên vẹn số ghế cho DB sau khi demo.
"""

import json
import threading
import time
import tkinter as tk
from tkinter import ttk, messagebox
import urllib.request
import urllib.error


# ================= HTTP HELPER (THƯ VIỆN CHUẨN, KHÔNG CẦN PIP INSTALL) =================
def http_json(method, url, payload=None, token=None, timeout=25):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            raw = resp.read().decode("utf-8", errors="replace")
            body = json.loads(raw) if raw else {}
            return resp.status, body, elapsed_ms
    except urllib.error.HTTPError as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        raw = e.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw) if raw else {}
        except Exception:
            body = {"message": raw or str(e)}
        return e.code, body, elapsed_ms
    except Exception as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return 0, {"message": f"Lỗi kết nối: {e}"}, elapsed_ms


class OverbookingDemoApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("TravelHub — Công Cụ Kiểm Thử Chống Bán Vượt Chỗ (PESSIMISTIC_WRITE)")
        self.geometry("1120x740")
        self.minsize(980, 660)
        self.configure(bg="#f1f5f9")

        # Trạng thái phiên làm việc
        self.jwt_token = None
        self.user_info = None
        self.departures = []  # list dict: {dep_id, tour_id, tour_code, tour_name, date, avail, max, status}
        self.created_booking_ids = []  # Lưu ID đơn vừa tạo để dọn dẹp 1-click
        self.is_running = False

        self._setup_styles()
        self._build_ui()

    def _setup_styles(self):
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure(
            "Treeview",
            background="#ffffff",
            foreground="#0f172a",
            rowheight=30,
            fieldbackground="#ffffff",
            font=("Segoe UI", 10),
        )
        style.configure(
            "Treeview.Heading",
            background="#0b2545",
            foreground="#ffffff",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
        )
        style.map("Treeview.Heading", background=[("active", "#0d6e6e")])

    def _build_ui(self):
        # 1. HEADER BANNER
        header = tk.Frame(self, bg="#0b2545", height=74)
        header.pack(fill="x")
        header.pack_propagate(False)

        tk.Label(
            header,
            text="TRAVELHUB — CONCURRENCY & OVERBOOKING LOAD-TEST TOOL",
            bg="#0b2545",
            fg="#ffffff",
            font=("Segoe UI", 15, "bold"),
        ).pack(anchor="w", padx=22, pady=(12, 2))
        tk.Label(
            header,
            text="Bắn đồng thời N HTTP Request thật xuyên qua API Gateway (:8088) → Core Service (:8081) → Khóa PESSIMISTIC_WRITE (MariaDB)",
            bg="#0b2545",
            fg="#99f6e4",
            font=("Segoe UI", 10),
        ).pack(anchor="w", padx=22)

        main = tk.Frame(self, bg="#f1f5f9")
        main.pack(fill="both", expand=True, padx=18, pady=14)

        # 2. KHỐI CẤU HÌNH (BƯỚC 1: ĐĂNG NHẬP + BƯỚC 2: CHỌN CHUYẾN & BẮN)
        top_frame = tk.Frame(main, bg="#f1f5f9")
        top_frame.pack(fill="x", pady=(0, 12))

        # --- Card Trái: Đăng nhập lấy JWT ---
        auth_card = tk.LabelFrame(
            top_frame,
            text="  Bước 1: Đăng nhập lấy JWT Token (qua API Gateway)  ",
            bg="#ffffff",
            fg="#0b2545",
            font=("Segoe UI", 10, "bold"),
            padx=14,
            pady=10,
            bd=1,
            relief="solid",
        )
        auth_card.pack(side="left", fill="both", expand=True, padx=(0, 8))

        tk.Label(auth_card, text="API Gateway URL:", bg="#ffffff", font=("Segoe UI", 10, "bold")).grid(row=0, column=0, sticky="w", pady=4)
        self.gateway_var = tk.StringVar(value="http://localhost:8088")
        tk.Entry(auth_card, textvariable=self.gateway_var, width=28, font=("Segoe UI", 10)).grid(row=0, column=1, sticky="ew", padx=6, pady=4)

        tk.Label(auth_card, text="Email khách hàng:", bg="#ffffff", font=("Segoe UI", 10, "bold")).grid(row=1, column=0, sticky="w", pady=4)
        self.email_var = tk.StringVar(value="lepodz2503@gmail.com")
        tk.Entry(auth_card, textvariable=self.email_var, width=28, font=("Segoe UI", 10)).grid(row=1, column=1, sticky="ew", padx=6, pady=4)

        tk.Label(auth_card, text="Mật khẩu:", bg="#ffffff", font=("Segoe UI", 10, "bold")).grid(row=2, column=0, sticky="w", pady=4)
        self.password_var = tk.StringVar(value="123456")
        tk.Entry(auth_card, textvariable=self.password_var, show="*", width=28, font=("Segoe UI", 10)).grid(row=2, column=1, sticky="ew", padx=6, pady=4)

        self.btn_login = tk.Button(
            auth_card,
            text="🔐 Đăng nhập & Tải danh sách chuyến đi",
            bg="#0d6e6e",
            fg="#ffffff",
            activebackground="#0b5c5c",
            activeforeground="#ffffff",
            font=("Segoe UI", 10, "bold"),
            cursor="hand2",
            relief="flat",
            padx=12,
            pady=6,
            command=self.on_login_and_load,
        )
        self.btn_login.grid(row=3, column=0, columnspan=2, sticky="ew", pady=(8, 2))

        self.auth_status_lbl = tk.Label(
            auth_card,
            text="Trạng thái: Chưa đăng nhập",
            bg="#ffffff",
            fg="#64748b",
            font=("Segoe UI", 9),
        )
        self.auth_status_lbl.grid(row=4, column=0, columnspan=2, sticky="w", pady=(4, 0))
        auth_card.columnconfigure(1, weight=1)

        # --- Card Phải: Cấu hình bắn đồng thời ---
        cfg_card = tk.LabelFrame(
            top_frame,
            text="  Bước 2: Chọn chuyến đi & Cấu hình bắn đồng thời  ",
            bg="#ffffff",
            fg="#0b2545",
            font=("Segoe UI", 10, "bold"),
            padx=14,
            pady=10,
            bd=1,
            relief="solid",
        )
        cfg_card.pack(side="left", fill="both", expand=True, padx=(8, 0))

        tk.Label(cfg_card, text="Chọn đợt khởi hành (OPEN):", bg="#ffffff", font=("Segoe UI", 10, "bold")).grid(row=0, column=0, sticky="w", pady=4)
        self.dep_var = tk.StringVar()
        self.dep_combo = ttk.Combobox(cfg_card, textvariable=self.dep_var, state="readonly", width=46, font=("Segoe UI", 10))
        self.dep_combo.grid(row=0, column=1, columnspan=3, sticky="ew", padx=6, pady=4)

        tk.Label(cfg_card, text="Số luồng bắn ĐỒNG THỜI:", bg="#ffffff", font=("Segoe UI", 10, "bold")).grid(row=1, column=0, sticky="w", pady=6)
        self.threads_var = tk.IntVar(value=10)
        tk.Spinbox(cfg_card, from_=2, to=30, textvariable=self.threads_var, width=8, font=("Segoe UI", 10, "bold")).grid(row=1, column=1, sticky="w", padx=6)

        tk.Label(cfg_card, text="Số vé / mỗi luồng:", bg="#ffffff", font=("Segoe UI", 10, "bold")).grid(row=1, column=2, sticky="e", pady=6)
        self.guests_var = tk.IntVar(value=2)
        tk.Spinbox(cfg_card, from_=1, to=5, textvariable=self.guests_var, width=6, font=("Segoe UI", 10, "bold")).grid(row=1, column=3, sticky="w", padx=6)

        tk.Label(
            cfg_card,
            text="💡 Mẹo demo đẹp: Chọn chuyến còn 6 ghế, đặt 10 luồng x 2 vé/luồng → đúng 3 luồng THẮNG (6 ghế), 7 luồng BỊ CHẶN!",
            bg="#f0fdfa",
            fg="#0d6e6e",
            font=("Segoe UI", 9, "italic"),
            padx=8,
            pady=4,
            anchor="w",
        ).grid(row=2, column=0, columnspan=4, sticky="ew", pady=(2, 8))

        btn_row = tk.Frame(cfg_card, bg="#ffffff")
        btn_row.grid(row=3, column=0, columnspan=4, sticky="ew")

        self.btn_fire = tk.Button(
            btn_row,
            text="🔥 BẮN REQUEST ĐẶT TOUR ĐỒNG THỜI",
            bg="#e85d04",
            fg="#ffffff",
            activebackground="#c2410c",
            activeforeground="#ffffff",
            font=("Segoe UI", 11, "bold"),
            cursor="hand2",
            relief="flat",
            padx=14,
            pady=8,
            state="disabled",
            command=self.on_run_stress_test,
        )
        self.btn_fire.pack(side="left", fill="x", expand=True, padx=(0, 8))

        self.btn_cleanup = tk.Button(
            btn_row,
            text="🧹 Hủy đơn test & Trả ghế (0)",
            bg="#475569",
            fg="#ffffff",
            activebackground="#334155",
            activeforeground="#ffffff",
            font=("Segoe UI", 10, "bold"),
            cursor="hand2",
            relief="flat",
            padx=10,
            pady=8,
            state="disabled",
            command=self.on_cleanup_bookings,
        )
        self.btn_cleanup.pack(side="left")
        cfg_card.columnconfigure(1, weight=1)

        # 3. 4 THẺ KPI TỔNG KẾT TO RÕ (CHỈ THẦY XEM NGAY TỪ XA)
        kpi_row = tk.Frame(main, bg="#f1f5f9")
        kpi_row.pack(fill="x", pady=(0, 10))

        self.kpi_before = self._create_kpi_card(kpi_row, "GHẾ TRỐNG BAN ĐẦU", "—", "#0b2545")
        self.kpi_success = self._create_kpi_card(kpi_row, "ĐẶT THÀNH CÔNG (201)", "0", "#16a34a")
        self.kpi_blocked = self._create_kpi_card(kpi_row, "BỊ CHẶN AN TOÀN", "0", "#dc2626")
        self.kpi_after = self._create_kpi_card(kpi_row, "GHẾ CÒN LẠI TRONG DB", "—", "#0d6e6e")

        # Banner kết luận
        self.verdict_lbl = tk.Label(
            main,
            text="Sẵn sàng kiểm thử tranh chấp đặt chỗ đồng thời. Hãy đăng nhập ở Bước 1 và chọn đợt khởi hành!",
            bg="#e2e8f0",
            fg="#334155",
            font=("Segoe UI", 11, "bold"),
            pady=8,
            padx=12,
        )
        self.verdict_lbl.pack(fill="x", pady=(0, 10))

        # 4. BẢNG KẾT QUẢ TỪNG LUỒNG (TÔ MÀU XANH / ĐỎ)
        table_frame = tk.Frame(main, bg="#ffffff", bd=1, relief="solid")
        table_frame.pack(fill="both", expand=True)

        cols = ("thread", "http", "result", "booking_code", "elapsed", "message")
        self.tree = ttk.Treeview(table_frame, columns=cols, show="headings")
        self.tree.heading("thread", text="Luồng (Thread)")
        self.tree.heading("http", text="HTTP")
        self.tree.heading("result", text="Kết quả xử lý")
        self.tree.heading("booking_code", text="Mã Đơn (DB)")
        self.tree.heading("elapsed", text="Thời gian (ms)")
        self.tree.heading("message", text="Phản hồi thực tế từ Core Service / MariaDB")

        self.tree.column("thread", width=110, anchor="center")
        self.tree.column("http", width=70, anchor="center")
        self.tree.column("result", width=185, anchor="center")
        self.tree.column("booking_code", width=130, anchor="center")
        self.tree.column("elapsed", width=115, anchor="center")
        self.tree.column("message", width=440, anchor="w")

        self.tree.tag_configure("success", background="#dcfce7", foreground="#14532d")
        self.tree.tag_configure("blocked", background="#fee2e2", foreground="#7f1d1d")

        vsb = ttk.Scrollbar(table_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=vsb.set)
        self.tree.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")

    def _create_kpi_card(self, parent, title, init_val, color):
        card = tk.Frame(parent, bg="#ffffff", bd=1, relief="solid", padx=14, pady=10)
        card.pack(side="left", fill="both", expand=True, padx=5)
        tk.Label(card, text=title, bg="#ffffff", fg="#64748b", font=("Segoe UI", 9, "bold")).pack(anchor="w")
        val_lbl = tk.Label(card, text=init_val, bg="#ffffff", fg=color, font=("Segoe UI", 22, "bold"))
        val_lbl.pack(anchor="w", pady=(2, 0))
        return val_lbl

    # ================= BƯỚC 1: ĐĂNG NHẬP & NẠP CHUYẾN ĐI =================
    def on_login_and_load(self):
        gateway = self.gateway_var.get().strip().rstrip("/")
        email = self.email_var.get().strip()
        password = self.password_var.get()

        if not email or not password:
            messagebox.showwarning("Thiếu thông tin", "Vui lòng nhập Email và Mật khẩu tài khoản Customer!")
            return

        self.btn_login.config(state="disabled", text="Đang đăng nhập...")
        self.auth_status_lbl.config(text="Đang gọi POST /api/v1/auth/login qua API Gateway...", fg="#0d6e6e")

        def worker():
            status, body, _ = http_json(
                "POST",
                f"{gateway}/api/v1/auth/login",
                payload={"email": email, "password": password},
            )
            if status != 200 or not body.get("data", {}).get("token"):
                msg = body.get("message") or f"HTTP {status} — Đăng nhập thất bại!"
                self.after(0, lambda: self._on_login_failed(msg))
                return

            auth_data = body["data"]
            token = auth_data["token"]

            # Nạp danh sách tour công khai -> lấy các đợt khởi hành OPEN sắp đi
            today_str = time.strftime("%Y-%m-%d")
            t_status, t_body, _ = http_json("GET", f"{gateway}/api/v1/tours?page=0&size=50", token=token)
            deps = []
            if t_status == 200:
                page_data = t_body.get("data", {})
                if isinstance(page_data, dict):
                    tours = page_data.get("data") or page_data.get("content") or []
                elif isinstance(page_data, list):
                    tours = page_data
                else:
                    tours = []
                for tour in tours:
                    d_status, d_body, _ = http_json("GET", f"{gateway}/api/v1/tours/{tour['id']}", token=token)
                    if d_status == 200:
                        detail = d_body.get("data", {})
                        for dep in detail.get("departures", []):
                            dep_date = str(dep.get("departureDate", ""))
                            if (
                                dep.get("status") == "OPEN"
                                and (dep.get("availableSeats") or 0) > 0
                                and (not dep_date or dep_date >= today_str)
                            ):
                                deps.append({
                                    "dep_id": dep["id"],
                                    "tour_id": tour["id"],
                                    "tour_code": tour.get("tourCode", ""),
                                    "tour_name": tour.get("name", ""),
                                    "date": dep_date,
                                    "avail": dep.get("availableSeats", 0),
                                    "max": dep.get("maxSeats", 0),
                                    "status": dep.get("status", ""),
                                })
            # Ưu tiên chuyến ít ghế trống nhất lên đầu để demo Overbooking đẹp nhất
            deps.sort(key=lambda x: x["avail"])
            self.after(0, lambda: self._on_login_success(auth_data, deps))

        threading.Thread(target=worker, daemon=True).start()

    def _on_login_failed(self, msg):
        self.btn_login.config(state="normal", text="🔐 Đăng nhập & Tải danh sách chuyến đi")
        self.auth_status_lbl.config(text=f"Lỗi: {msg}", fg="#dc2626")
        messagebox.showerror("Đăng nhập thất bại", msg)

    def _on_login_success(self, auth_data, deps):
        self.jwt_token = auth_data["token"]
        self.user_info = auth_data
        self.departures = deps

        self.btn_login.config(state="normal", text="🔄 Đăng nhập lại / Làm mới danh sách")
        self.auth_status_lbl.config(
            text=f"✅ Đã đăng nhập: {auth_data.get('fullName')} (ID={auth_data.get('id')}) — Có {len(deps)} chuyến OPEN",
            fg="#16a34a",
        )

        labels = [
            f"[Dep #{d['dep_id']}] {d['tour_code']} · {d['date']} · Còn {d['avail']}/{d['max']} ghế — {d['tour_name'][:32]}"
            for d in deps
        ]
        self.dep_combo["values"] = labels
        if labels:
            self.dep_combo.current(0)
            self.btn_fire.config(state="normal")
            self.kpi_before.config(text=str(deps[0]["avail"]))
        else:
            self.btn_fire.config(state="disabled")
            messagebox.showinfo("Thông báo", "Không tìm thấy đợt khởi hành nào đang OPEN còn ghế trống!")

    # ================= BƯỚC 2: BẮN N REQUEST ĐỒNG THỜI =================
    def on_run_stress_test(self):
        if self.is_running or not self.jwt_token:
            return
        idx = self.dep_combo.current()
        if idx < 0 or idx >= len(self.departures):
            messagebox.showwarning("Chưa chọn chuyến", "Vui lòng chọn 1 đợt khởi hành!")
            return

        dep = self.departures[idx]
        num_threads = int(self.threads_var.get())
        guests_per_req = int(self.guests_var.get())
        gateway = self.gateway_var.get().strip().rstrip("/")

        self.is_running = True
        self.btn_fire.config(state="disabled", text=f"⏳ Đang bắn {num_threads} luồng đồng thời...")
        for row in self.tree.get_children():
            self.tree.delete(row)

        self.verdict_lbl.config(
            text=f"🚀 Đang giữ {num_threads} luồng tại vạch xuất phát (threading.Barrier) và bắn cùng 1 mili-giây vào API Gateway :8088...",
            bg="#fef3c7",
            fg="#92400e",
        )

        def coordinator():
            # Đọc lại số ghế thực tế NGAY TRƯỚC KHI BẮN từ DB
            before_seats, before_status = self._fetch_current_seats(gateway, dep["tour_id"], dep["dep_id"])
            self.after(0, lambda: self.kpi_before.config(text=f"{before_seats} ({before_status})"))

            barrier = threading.Barrier(num_threads)
            results = [None] * num_threads
            threads = []

            def single_customer_thread(i):
                passengers = [
                    {
                        "fullName": f"Khách Đồng Thời #{i+1}-{p+1}",
                        "passengerType": "ADULT",
                        "gender": "MALE" if p % 2 == 0 else "FEMALE",
                        "requiresSingleRoom": False,
                    }
                    for p in range(guests_per_req)
                ]
                payload = {
                    "userId": self.user_info["id"],
                    "departureId": dep["dep_id"],
                    "contactName": f"Khách StressTest #{i+1}",
                    "contactPhone": self.user_info.get("phoneNumber") or "0909123456",
                    "contactEmail": self.user_info.get("email"),
                    "specialRequests": "[STRESS-TEST] Kiểm thử chống bán vượt chỗ đồng thời",
                    "passengers": passengers,
                }

                # Tất cả N luồng DỪNG CHỜ tại đây -> bung ra CÙNG 1 MILI-GIÂY!
                try:
                    barrier.wait(timeout=10)
                except Exception:
                    pass

                status, body, elapsed_ms = http_json(
                    "POST",
                    f"{gateway}/api/v1/bookings",
                    payload=payload,
                    token=self.jwt_token,
                )
                ok = status in (200, 201)
                data = body.get("data") if isinstance(body, dict) else {}
                booking_id = data.get("id") if isinstance(data, dict) else None
                booking_code = data.get("bookingCode", "—") if isinstance(data, dict) else "—"
                msg = body.get("message", "") if isinstance(body, dict) else str(body)

                results[i] = {
                    "idx": i + 1,
                    "http": status,
                    "ok": ok,
                    "booking_id": booking_id,
                    "booking_code": booking_code if ok else "—",
                    "elapsed_ms": elapsed_ms,
                    "message": msg or ("Đặt tour thành công!" if ok else "Bị chặn do hết chỗ / khóa dòng"),
                }

            for i in range(num_threads):
                t = threading.Thread(target=single_customer_thread, args=(i,), daemon=True)
                threads.append(t)
                t.start()

            for t in threads:
                t.join()

            # Đọc lại số ghế THỰC TẾ trong MariaDB sau khi toàn bộ N luồng kết thúc
            after_seats, after_status = self._fetch_current_seats(gateway, dep["tour_id"], dep["dep_id"])
            self.after(0, lambda: self._render_results(dep, before_seats, after_seats, after_status, guests_per_req, results))

        threading.Thread(target=coordinator, daemon=True).start()

    def _fetch_current_seats(self, gateway, tour_id, dep_id):
        status, body, _ = http_json("GET", f"{gateway}/api/v1/tours/{tour_id}", token=self.jwt_token)
        if status == 200:
            for d in body.get("data", {}).get("departures", []):
                if d.get("id") == dep_id:
                    return d.get("availableSeats", 0), d.get("status", "UNKNOWN")
        return -1, "UNKNOWN"

    def _render_results(self, dep, before_seats, after_seats, after_status, guests_per_req, results):
        self.is_running = False
        self.btn_fire.config(state="normal", text="🔥 BẮN REQUEST ĐẶT TOUR ĐỒNG THỜI")

        # Sắp xếp: luồng thắng lên trước theo thời gian, rồi đến luồng bị chặn
        sorted_res = sorted(results, key=lambda r: (0 if r["ok"] else 1, r["elapsed_ms"]))
        success_count = 0
        blocked_count = 0

        for r in sorted_res:
            if r["ok"]:
                success_count += 1
                if r["booking_id"]:
                    self.created_booking_ids.append(r["booking_id"])
                tag = "success"
                label = "✅ ĐẶT THÀNH CÔNG"
            else:
                blocked_count += 1
                tag = "blocked"
                label = "🛡️ BỊ CHẶN AN TOÀN"

            self.tree.insert(
                "",
                "end",
                values=(
                    f"Thread #{r['idx']:02d}",
                    r["http"],
                    label,
                    r["booking_code"],
                    f"{r['elapsed_ms']} ms",
                    r["message"],
                ),
                tags=(tag,),
            )

        self.kpi_success.config(text=f"{success_count} ({success_count * guests_per_req} ghế)")
        self.kpi_blocked.config(text=str(blocked_count))
        self.kpi_after.config(text=f"{after_seats} ({after_status})")

        expected_after = before_seats - (success_count * guests_per_req)
        no_overbooking = (after_seats >= 0) and (after_seats == expected_after)

        if no_overbooking:
            self.verdict_lbl.config(
                text=(
                    f"✅ CHỨNG MINH THÀNH CÔNG (PASS): Trước {before_seats} ghế → {success_count} đơn thành công "
                    f"({success_count * guests_per_req} ghế), {blocked_count} luồng bị chặn an toàn → Còn lại ĐÚNG {after_seats} ghế ({after_status}), KHÔNG ÂM GHẾ!"
                ),
                bg="#dcfce7",
                fg="#14532d",
            )
        else:
            self.verdict_lbl.config(
                text=f"⚠️ PHÁT HIỆN LỆCH SỐ GHẾ: Trước {before_seats}, Đã bán {success_count * guests_per_req}, Sau {after_seats}!",
                bg="#fee2e2",
                fg="#991b1b",
            )

        self.btn_cleanup.config(
            text=f"🧹 Hủy đơn test & Trả ghế ({len(self.created_booking_ids)})",
            state="normal" if self.created_booking_ids else "disabled",
        )

    # ================= BƯỚC 3: HỦY ĐƠN TEST & TRẢ GHẾ SẠCH DB =================
    def on_cleanup_bookings(self):
        if not self.created_booking_ids:
            return
        gateway = self.gateway_var.get().strip().rstrip("/")
        ids_to_cancel = list(self.created_booking_ids)
        self.btn_cleanup.config(state="disabled", text="Đang hủy & hoàn ghế...")

        def worker():
            ok_cnt = 0
            for bid in ids_to_cancel:
                status, _, _ = http_json(
                    "POST",
                    f"{gateway}/api/v1/bookings/cancel",
                    payload={"bookingId": bid, "reason": "Hủy đơn sau kiểm thử tranh chấp đồng thời (Stress-Test Cleanup)"},
                    token=self.jwt_token,
                )
                if status in (200, 201):
                    ok_cnt += 1
            self.after(0, lambda: self._on_cleanup_done(ok_cnt, len(ids_to_cancel)))

        threading.Thread(target=worker, daemon=True).start()

    def _on_cleanup_done(self, ok_cnt, total):
        self.created_booking_ids.clear()
        self.btn_cleanup.config(text="🧹 Hủy đơn test & Trả ghế (0)", state="disabled")
        messagebox.showinfo(
            "Dọn dẹp hoàn tất",
            f"Đã hủy {ok_cnt}/{total} đơn test qua API thật và trả lại toàn bộ ghế trống về kho!\nNhấn OK để tự động làm mới số ghế.",
        )
        self.on_login_and_load()


if __name__ == "__main__":
    app = OverbookingDemoApp()
    app.mainloop()
