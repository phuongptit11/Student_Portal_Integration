# Chủ đề 04: Tích hợp Ứng dụng thông qua REST API và Cổng thông tin Portal

Dự án mẫu hoàn chỉnh cho học phần **Nhập môn Tích hợp Hệ thống**, giải quyết bài toán cô lập thông tin (*Information Silos*) giữa hai hệ thống độc lập (**Academic System** và **Finance System**) thông qua kiến trúc **REST API + Student Portal (BFF)** có cơ chế chịu lỗi **Graceful Degradation**.

---

## 1. Kiến trúc Hệ thống & Luồng Tích hợp

Hệ thống gồm **3 tiến trình độc lập** giao tiếp hoàn toàn qua giao thức HTTP/REST JSON (tuyệt đối **không** truy cập chéo cơ sở dữ liệu):

| Thành phần | Port | Vai trò | CSDL độc lập |
| :--- | :---: | :--- | :--- |
| **Academic Service** | `5001` | Quản lý hồ sơ sinh viên, lớp, ngành, điểm GPA | `academic-service/data/students.json` (15 bản ghi) |
| **Finance Service** | `5002` | Quản lý học phí, học bổng, công nợ, thanh toán & Chaos 503 | `finance-service/data/tuitions.json` (15 bản ghi) |
| **Student Portal (BFF + UI)** | `5000` | Giao diện Web & Lớp tổng hợp gọi song song 2 API | Không lưu dữ liệu nghiệp vụ gốc |

### Sơ đồ Kiến trúc Tổng thể (Component Architecture)

```mermaid
flowchart TB
    User["Sinh viên / Trình duyệt Web"] -->|"HTTP Request (Tra cứu MSSV)"| Portal["Student Portal BFF & UI (Port 5000)"]
    Portal -->|"GET /api/v1/students/{id} (REST/JSON)"| Academic["Academic Service (Port 5001)"]
    Portal -->|"GET /api/v1/tuitions/{id} (REST/JSON)"| Finance["Finance Service (Port 5002)"]
    Portal -.->|"POST /api/v1/tuitions/{id}/pay"| Finance
    Academic --- AcDB[("students.json")]
    Finance --- FiDB[("tuitions.json")]
```

### Sơ đồ Tuần tự: Happy Path vs. Unhappy Path (Graceful Degradation)

```mermaid
sequenceDiagram
    actor SV as Sinh viên (Browser)
    participant P as Student Portal (:5000)
    participant A as Academic API (:5001)
    participant F as Finance API (:5002)

    Note over SV,F: Trường hợp 1: Happy Path (Cả 2 dịch vụ hoạt động bình thường)
    SV->>P: Nhập MSSV = SV001 & bấm Tra cứu
    par Gọi song song (asyncio.gather)
        P->>A: GET /api/v1/students/SV001
        A-->>P: 200 OK (Thông tin sinh viên)
    and
        P->>F: GET /api/v1/tuitions/SV001
        F-->>P: 200 OK (Thông tin học phí)
    end
    P-->>SV: Hiển thị song song 2 khung Đào tạo & Tài chính

    Note over SV,F: Trường hợp 2: Unhappy Path (Finance bị tắt hoặc lỗi 503)
    SV->>P: Nhập MSSV = SV001 & bấm Tra cứu
    par Gọi song song có Timeout 2.5s
        P->>A: GET /api/v1/students/SV001
        A-->>P: 200 OK (Thông tin sinh viên)
    and
        P->>F: GET /api/v1/tuitions/SV001
        F--xP: ConnectionRefused / 503 Service Unavailable
    end
    P-->>SV: Hiển thị đầy đủ Đào tạo + Cảnh báo vàng "Hệ thống Cổng thanh toán đang bảo trì định kỳ"
```

---

## 2. Cơ sở Lý thuyết & So sánh Giải pháp (Phục vụ Báo cáo)

| Tiêu chí so sánh | Truy cập CSDL trực tiếp (Direct DB Access) | Tích hợp qua REST API (Application Integration) | Tích hợp Portal (Presentation Integration) |
| :--- | :--- | :--- | :--- |
| **Mức độ phụ thuộc** | **Tight Coupling** — Đổi cấu trúc bảng làm sập hệ thống gọi | **Loose Coupling** — Chỉ phụ thuộc hợp đồng JSON API | Tổng hợp nhiều nguồn lên 1 giao diện duy nhất |
| **Bảo mật & Phân quyền** | Rủi ro cao, lộ schema và toàn bộ dữ liệu nhạy cảm | An toàn, kiểm soát theo từng endpoint & validation | Điểm truy cập tập trung (*Single Point of Access*) |
| **Quy tắc nghiệp vụ** | Bỏ qua business logic của hệ thống nguồn | Đảm bảo đi qua mọi lớp kiểm tra nghiệp vụ | Trình bày trực quan cho người dùng cuối |
| **Tính Stateless** | Phụ thuộc phiên kết nối DB | **Stateless** — Dễ mở rộng & cân bằng tải | BFF không giữ trạng thái nghiệp vụ gốc |

---

## 3. Cấu trúc Thư mục Dự án

```text
D:\Student_Portal_Integration\
├── academic-service/               # Dịch vụ Đào tạo (Port 5001 - Thành viên 1)
│   ├── data/students.json          # 15 hồ sơ sinh viên (SV001 -> SV015)
│   ├── app.py                      # FastAPI Server + Validation ^SV\d{3}$
│   └── requirements.txt
├── finance-service/                # Dịch vụ Tài chính (Port 5002 - Thành viên 2)
│   ├── data/tuitions.json          # 15 hồ sơ học phí, học bổng, lịch sử giao dịch
│   ├── app.py                      # FastAPI Server + Payment + Chaos Toggle 503
│   └── requirements.txt
├── student-portal/                 # Cổng thông tin Portal (Port 5000 - Thành viên 3)
│   ├── data/users.json             # Tài khoản đăng nhập/đăng ký 3 phân quyền
│   ├── templates/index.html        # Giao diện Tailwind CSS Responsive (Đăng nhập & Dashboard)
│   ├── static/style.css            # Stylesheet dự phòng (UI hiện dùng Tailwind CSS)
│   ├── static/app.js               # Render dữ liệu, thanh toán VietQR, biên lai PDF & xuất CSV
│   ├── server.py                   # BFF Gateway gọi song song 5001 & 5002
│   └── requirements.txt
├── postman/                        # Bộ kiểm thử tự động Postman (Thành viên 2)
│   ├── Student_Integration_Test.postman_collection.json
│   └── Local_Environment.postman_environment.json
├── tests/
│   └── test_integration.py         # Unit & Integration test bằng Python unittest
├── run_all.bat                     # Script khởi động nhanh cả 3 services trên Windows
└── README.md                       # Tài liệu hướng dẫn & kịch bản demo chi tiết
```

---

## 4. Đặc tả REST API Endpoints

### A. Academic Service (`http://localhost:5001`)
| Method | Endpoint | Mô tả | Status Code |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/v1/students` | Lấy danh sách toàn bộ sinh viên (hỗ trợ `?q=`) | `200` |
| `GET` | `/api/v1/students/{student_id}` | Tra cứu chi tiết 1 sinh viên (`^SV\d{3}$`) | `200`, `400`, `404` |
| `GET` | `/health` | Kiểm tra trạng thái dịch vụ | `200` |

### B. Finance Service (`http://localhost:5002`)
| Method | Endpoint | Mô tả | Status Code |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/v1/tuitions` | Lấy danh sách công nợ toàn trường | `200`, `503` |
| `GET` | `/api/v1/tuitions/{student_id}` | Tra cứu học phí, học bổng, công nợ, lịch sử | `200`, `400`, `404`, `503` |
| `POST` | `/api/v1/tuitions/{student_id}/pay` | Thanh toán học phí (`{"amount": 7000000}`) | `200`, `400`, `404`, `503` |
| `POST` | `/api/v1/chaos/toggle` | Bật/tắt giả lập lỗi `503` (`{"enabled": true}`) | `200` |
| `GET` | `/api/v1/chaos/status` | Kiểm tra trạng thái chế độ giả lập lỗi `503` | `200` |
| `GET` | `/health` | Kiểm tra trạng thái dịch vụ | `200`, `503` |

### C. Student Portal BFF (`http://localhost:5000`)
| Method | Endpoint | Mô tả |
| :---: | :--- | :--- |
| `GET` | `/` | Giao diện Đăng nhập / Đăng ký & Portal Dashboard |
| `POST` | `/api/auth/login`, `/api/auth/register` | Xác thực và đăng ký tài khoản theo 3 phân quyền |
| `POST` | `/api/auth/logout` | Đăng xuất và xóa phiên làm việc (`portal_session`) |
| `GET` | `/api/auth/me` | Lấy thông tin tài khoản đang đăng nhập |
| `GET` | `/api/portal/students` | Lấy danh sách sinh viên từ Academic Service để gợi ý tìm kiếm |
| `GET` | `/api/portal/dashboard/{student_id}` | Gọi song song Academic & Finance, trả dữ liệu tổng hợp |
| `GET` | `/api/portal/management/overview` | Tổng hợp danh sách sinh viên & công nợ toàn trường |
| `POST` | `/api/portal/tuitions/{student_id}/pay` | Chuyển tiếp thanh toán học phí tới Finance Service |

---

## 5. Hướng dẫn Cài đặt & Chạy Dự án

### Yêu cầu môi trường
- **Python 3.10+** (đã kiểm thử thực tế trên Python 3.11.4).
- Cài đặt thư viện (nếu máy chưa có):
```powershell
pip install fastapi uvicorn httpx jinja2 pydantic
```

### Cách 1: Chạy nhanh bằng 1 click (Khuyến nghị)
Nhấp đúp vào file `run_all.bat` tại `D:\Student_Portal_Integration\run_all.bat`. Script sẽ tự động mở **3 cửa sổ Terminal riêng biệt** cho 3 cổng `5001`, `5002`, `5000` và tự mở trình duyệt tại `http://localhost:5000`.

### Cách 2: Chạy thủ công từng Terminal (Để trình diễn rõ ràng trước Giảng viên)
Mở 3 cửa sổ PowerShell/CMD tại `D:\Student_Portal_Integration`:

- **Terminal 1 (Academic Service - Port 5001):**
  ```powershell
  cd D:\Student_Portal_Integration\academic-service
  python app.py
  ```
- **Terminal 2 (Finance Service - Port 5002):**
  ```powershell
  cd D:\Student_Portal_Integration\finance-service
  python app.py
  ```
- **Terminal 3 (Student Portal - Port 5000):**
  ```powershell
  cd D:\Student_Portal_Integration\student-portal
  python server.py
  ```

Sau khi chạy xong, truy cập:
- **Student Portal UI:** `http://localhost:5000`
- **Academic Swagger UI:** `http://localhost:5001/docs`
- **Finance Swagger UI:** `http://localhost:5002/docs`

### Chạy kiểm thử tự động bằng Python
```powershell
cd D:\Student_Portal_Integration
python tests\test_integration.py
```

---

## 6. Tài khoản Mẫu theo 3 Phân quyền (Đăng nhập / Đăng ký)

Khi truy cập `http://localhost:5000`, màn hình **Đăng nhập / Đăng ký** cho phép bạn đăng nhập bằng các tài khoản mẫu sau (hoặc tự đăng ký tài khoản mới và chọn phân quyền):

| Phân quyền (Role) | Tên đăng nhập | Mật khẩu | MSSV gắn kết | Quyền hạn thao tác trên Portal |
| :--- | :---: | :---: | :---: | :--- |
| **Sinh viên** (`STUDENT`) | `sv001` | `123456` | `SV001` | Xem hồ sơ học tập, bảng điểm, học phí & biên lai của `SV001` (đã đóng đủ). |
| **Sinh viên (Còn nợ)** (`STUDENT`) | `sv002` | `123456` | `SV002` | Xem hồ sơ `SV002` (còn nợ 7.000.000đ) và thực hiện **Thanh toán trực tuyến VietQR**. |
| **Cán bộ Phòng Tài chính** (`FINANCE_STAFF`) | `taichinh` | `123456` | Toàn trường | Tra cứu mọi sinh viên, mở tab **Quản lý SV & Công nợ**, có quyền **Thu HP** (gạch nợ tại quầy) và xuất báo cáo `.CSV`. |
| **Quản trị Đào tạo** (`ACADEMIC_ADMIN`) | `daotao` | `123456` | Toàn trường | Tra cứu mọi sinh viên, giám sát hồ sơ, GPA, học vụ liên thông công nợ toàn trường và xuất `.CSV` (**không** có quyền thu tiền học phí). |

---

## 7. Kịch bản Demo 5 Bước Đạt Điểm Tối Đa

1. **Bước 1 — Chứng minh 3 tiến trình độc lập:** Show 3 cửa sổ Terminal đang chạy trên 3 cổng `5001`, `5002`, `5000`.
2. **Bước 2 — Demo Đăng nhập & Happy Path:**
   - Đăng nhập tài khoản `sv002` / `123456` -> Xem Dashboard tổng hợp 2 cột (Đào tạo từ `5001`, Tài chính từ `5002`) -> Thử **Thanh toán trực tuyến ngay** để cập nhật công nợ về `0 VNĐ`.
   - Đăng xuất và đăng nhập `taichinh` / `123456` để trình diễn tra cứu nhiều sinh viên và tab **Quản lý SV & Công nợ** toàn trường.
3. **Bước 3 — Demo Validation (HTTP 400 & 404):**
   - Ở tài khoản cán bộ/quản trị, gõ `ABCXYZ` vào ô tìm kiếm nhanh rồi nhấn `Enter` -> Portal hiển thị thông báo thân thiện về định dạng MSSV (`400 Bad Request` từ backend).
   - Gõ `SV999` rồi nhấn `Enter` -> Hiển thị thông báo không tìm thấy hồ sơ (`404 Not Found` từ backend).
4. **Bước 4 — Demo Graceful Degradation (Điểm nhấn ăn 10):**
   - Bấm `Ctrl+C` trực tiếp tại cửa sổ Terminal của **Finance Service (Port 5002)**.
   - Tải lại / tra cứu trên Portal -> Khung **Thông Tin Đào Tạo & Học Vụ** vẫn hiển thị đầy đủ, trong khi khung **Thông Tin Học Phí & Công Nợ** chuyển sang hộp cảnh báo màu vàng *"Hệ thống Cổng thanh toán đang bảo trì định kỳ"* mà **không bị sập trang**.
5. **Bước 5 — Khôi phục & Chạy Postman Collection:**
   - Khởi động lại Finance Service (`python app.py`) -> Bấm **Thử kết nối lại** trên Portal -> Dữ liệu học phí hiển thị lại bình thường.
   - Mở Postman, import 2 file trong thư mục `postman/`, chọn Environment `Local_Environment` và bấm **Run Collection** để chứng minh **100% test cases PASS** (bao gồm `200`, `400`, `404`, `503`).

---

## 8. Tóm tắt Câu hỏi Vấn đáp Cốt lõi

1. **Tại sao không truy cập trực tiếp CSDL mà phải qua REST API?** Tránh *Tight Coupling*, bảo vệ *Data Ownership*, không bỏ qua *Business Rules* và phân quyền bảo mật.
2. **Tích hợp API vs Tích hợp hiển thị?** Tích hợp API diễn ra ở tầng dịch vụ (trao đổi JSON cho máy đọc); Tích hợp hiển thị diễn ra ở tầng UI (gom nhiều luồng dữ liệu lên 1 màn hình cho người dùng).
3. **Stateless trong REST là gì?** Server không lưu session/context giữa các request; mỗi request tự mang đủ thông tin -> dễ mở rộng (*Scalability*) và cân bằng tải (*Load Balancing*).
4. **Cơ chế khi Finance bị tắt gọi là gì?** *Graceful Degradation* (Thoái biến khả dụng mượt mà) / *Fault Tolerance*.
5. **Phân biệt 400, 404, 503?** `400`: sai cú pháp client gửi lên; `404`: đúng cú pháp nhưng không tìm thấy tài nguyên; `503`: dịch vụ tạm ngừng hoạt động/bảo trì.
6. **Idempotency giữa GET và POST?** `GET` là *Safe & Idempotent* (gọi nhiều lần không đổi dữ liệu); `POST /pay` không idempotent nên backend phải kiểm tra `debt <= 0` và `amount > debt` để tránh trừ tiền trùng.
