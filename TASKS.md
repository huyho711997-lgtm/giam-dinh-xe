# TASKS.md — Bảng điều phối nhiệm vụ & Khóa tài nguyên (Task Lock Board)

Bảng này dùng để phối hợp đồng thời giữa 4 AI Agents (**Antigravity**, **Claude**, **Codex**, **DeepSeek**) và Lập trình viên để **tránh xung đột mã nguồn (merge conflicts)**.

---

## 🔒 Quy tắc khóa tài nguyên (Resource Lock Protocol)
1. **Kiểm tra trước khi code:** Xem cột **Phân hệ / File ảnh hưởng** bên dưới. Nếu có agent đang để `IN_PROGRESS`, **tuyệt đối không** chỉnh sửa các file thuộc phân hệ đó.
2. **Nhận việc (Claim task):** Cập nhật trạng thái từ `TODO` thành `IN_PROGRESS`, điền tên agent của bạn vào cột **Agent phụ trách**.
3. **Hoàn thành (Done):** Chạy `node scripts/check.mjs` và `node --test tests/*.test.mjs`. Khi test pass và đã commit/merge, đổi trạng thái sang `DONE`.

---

## 📋 Danh sách nhiệm vụ (Task Table)

| Mã Task | Tiêu đề / Nhiệm vụ | Phân hệ / File ảnh hưởng | Agent phụ trách | Trạng thái | Cập nhật lần cuối |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TASK-013** | Cài đặt chọn mô hình AI dùng để OCR giấy tờ (Tự động / mô hình đọc được ảnh) ở tab Thông báo tai nạn | `js/features/documents/accident-notice.js`, `css/workshop-results-premium.css`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-012** | Nút Kiểm tra TT: xem ảnh giấy tờ và thông tin OCR theo từng ảnh ở tab Thông báo tai nạn | `js/features/documents/accident-notice.js`, `css/workshop-results-premium.css`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-033** | Đặt thông báo Garage tránh che nút quay lại | `css/workshop-app.css`, `index.html`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-032** | Tải thông báo tai nạn và biên bản từ cổng Garage | `js/features/workshop/app-flow.js`, `css/workshop-app.css`, `index.html`, `tests/garage-document-download.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-031** | Thêm nút xóa nhanh ô thông tin giấy tờ Garage | `js/features/workshop/app-flow.js`, `css/workshop-app.css`, `index.html`, `tests/garage-ocr-cards.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-032** | Trình quản lý Worker OCR chạy trên máy trung gian: bảng điều khiển web cục bộ (bật/tắt, đổi mô hình, thử mô hình, nhật ký, tự chạy cùng Windows) | `scripts/ocr-worker-manager.mjs`, `scripts/OCR-Manager.cmd`, `scripts/ocr-worker.mjs`, `scripts/OCR-WORKER.md`, `tests/ocr-worker-manager.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-029** | Ẩn thanh cuộn trong cổng Garage | `css/workshop-app.css`, `index.html`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-030** | OCR lại khi thay/xóa giấy tờ: bỏ giá trị đã lưu cũ của đúng giấy tờ bị đổi, xử lý xóa hết ảnh (trình duyệt + worker) | `js/features/documents/accident-notice.js`, `scripts/ocr-worker.mjs`, `index.html`, `tests/accident-notice.test.mjs`, `tests/ocr-worker.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-031** | Ô lưu rỗng (lưu cả form) không che kết quả OCR; chỉ lưu phần chỉnh tay khác giá trị tự động, xóa chủ ý dùng cờ `_xoa` | `js/features/documents/accident-notice.js`, `js/features/workshop/app-flow.js`, `scripts/ocr-worker.mjs`, `index.html`, `tests/*.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-032** | Trình quản lý Worker OCR chạy trên máy trung gian: bảng điều khiển web cục bộ (bật/tắt, đổi mô hình, thử mô hình, nhật ký, tự chạy cùng Windows) | `scripts/ocr-worker-manager.mjs`, `scripts/OCR-Manager.cmd`, `scripts/ocr-worker.mjs`, `scripts/OCR-WORKER.md`, `tests/ocr-worker-manager.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-025** | Đồng bộ giao diện xác nhận hoàn tất hồ sơ Garage | `js/features/evidence/uploads.js`, `css/workshop-app.css`, `index.html`, `tests/codex-garage-camera.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-024** | Thiết kế khối nhập và đồng bộ giao diện vụ tổn thất | `js/features/claims/case-intake.js`, `css/administration.css`, `css/workshop-results-premium.css`, `js/features/workshop/results.js`, `index.html`, `tests/case-intake.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-023** | Thêm nhiều giám định viên trong biên bản | `js/features/documents/damage-report.js`, `css/workshop-results-premium.css`, `index.html`, `tests/damage-report.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-022** | Sắp xếp thông tin và bỏ ô phụ lục trên biên bản | `css/workshop-results-premium.css`, `js/features/documents/damage-report.js`, `index.html`, `tests/damage-report.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-021** | Giảm cỡ chữ tên hạng mục trong ba tab ảnh | `css/workshop-results-premium.css`, `index.html`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-020** | Thiết kế lại thanh thao tác hồ sơ giám định từ xa | `js/features/documents/accident-notice.js`, `js/features/workshop/results.js`, `css/workshop-results-premium.css`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-019** | Hiển thị và giữ phương án, mô tả tổn thất trong hồ sơ từ xa | `js/features/workshop/results.js`, `js/features/claims/case-management.js`, `js/features/evidence/uploads.js`, `index.html`, `tests/`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-018** | Bỏ ô nơi sửa chữa và đánh dấu đỏ ô thiếu thông tin | `js/features/documents/accident-notice.js`, `css/workshop-results-premium.css`, `js/features/workshop/results.js`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-017** | Đặt tab Thông tin hồ sơ làm mặc định | `js/features/workshop/results.js`, `index.html`, `tests/garage-submission-lock.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-016** | Mở rộng địa điểm và dời nơi sửa chữa xuống dưới | `css/workshop-results-premium.css`, `js/features/documents/accident-notice.js`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-015** | Ẩn khung nút nổi rỗng trên trang kết quả Garage | `css/workshop-results-premium.css`, `index.html`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-014** | Sửa trạng thái và khóa liên kết chụp ảnh đã hoàn thành | `js/features/workshop/results.js`, `js/features/workshop/portal.js`, `js/features/claims/case-management.js`, `index.html`, `tests/`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-013** | Thu nhỏ tiêu đề, chuyển nơi sửa chữa và lọc thông tin bảo hiểm | `css/workshop-results-premium.css`, `js/features/documents/accident-notice.js`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-011** | Tab Thông tin hồ sơ ở trang Kết quả đối chiếu chuyển sang bố cục hàng ngang như Thông báo tai nạn | `js/features/workshop/results.js`, `css/workshop-results-premium.css`, `index.html`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-012** | Đưa thao tác thông báo tai nạn lên thanh trên | `js/features/documents/accident-notice.js`, `js/features/workshop/results.js`, `css/workshop-results-premium.css`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-010** | Chuyển giao diện thông báo tai nạn sang bố cục hàng | `css/workshop-results-premium.css`, `index.html`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-009** | Phủ kín khung camera và đưa nút hạng mục kế lên trên | `index.html`, `css/administration.css`, `js/features/evidence/camera.js`, `tests/codex-garage-camera.test.mjs`, `docs/CODEX-HANDOFF.md`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-008** | Giữ hướng camera khi nghiêng máy xuống đất | `js/features/evidence/camera.js`, `index.html`, `tests/codex-garage-camera.test.mjs`, `docs/CODEX-HANDOFF.md`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-007** | Bỏ khối địa điểm trên giao diện camera | `index.html`, `js/features/evidence/camera.js`, `tests/`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **TASK-006** | Kiểm thử Garage, rà lỗi xóa và camera | `js/features/workshop/app-flow.js`, `js/features/workshop/portal.js`, `js/features/evidence/camera.js`, `tests/`, `index.html`, `so-do-hien-truong.html`, `docs/CODEX-HANDOFF.md`, `TASKS.md` | `[Codex]` | `DONE` | 2026-12-01 |
| **INIT-001** | Thiết lập hệ thống cộng tác 4 Agent & Worktree scripts | `scripts/agents/`, `*.md`, `package.json` | `[Antigravity]` | `DONE` | 2026-11-30 |
| **TASK-002** | Tối ưu hiển thị và tra cứu danh bạ GĐV/Gara | `js/features/contacts/`, `tests/contact*` | `[Unassigned]` | `TODO` | - |
| **TASK-003** | Mở rộng tính năng xuất biểu mẫu bồi thường | `js/features/documents/`, `tests/official*` | `[Unassigned]` | `TODO` | - |
| **TASK-004** | Tinh chỉnh giao diện sơ đồ hiện trường di động | `js/features/scene/`, `css/scene*` | `[Unassigned]` | `TODO` | - |
| **TASK-005** | Nâng cấp báo cáo tuần & KPI đọng hồ sơ | `js/features/reports/`, `css/weekly*` | `[Unassigned]` | `TODO` | - |
| **TASK-014** | Gộp tab giấy tờ theo loại, cho sửa tay ô OCR trong form kiểm tra; sửa file .docx thông báo tai nạn (diễn biến, ngày hiệu lực, căn lề) | `js/features/documents/accident-notice.js`, `css/workshop-results-premium.css`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-020** | Làm lại giao diện danh sách hồ sơ giám định cho dễ dùng và premium hơn: thẻ tổng quan bấm để lọc, bảng dễ quét, vòng tiến độ ảnh, thao tác một chạm, bố cục thẻ trên di động | `js/features/claims/inspection-register.js`, `js/features/claims/case-management.js`, `css/inspection-premium.css`, `index.html`, `tests/inspection-register-ui.test.mjs`, `TASKS.md` | `[DeepSeek]` | `DONE` | 2026-12-01 |
| **TASK-015** | Cập nhật mẫu Thông báo tai nạn .docx theo mẫu PDF mới (1 dòng GCN BH, Nguyên nhân + Số vụ, Thiệt hại, Phụ lục) | `assets/templates/thong-bao-tai-nan.docx`, `js/features/documents/accident-notice.js`, `index.html`, `tests/accident-notice.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-016** | Thêm tab BB giám định (Biên bản xác định thiệt hại) + mẫu .docx; OCR cà vẹt thêm số máy, loại xe, năm SX, số chỗ | `js/features/documents/damage-report.js`, `js/features/documents/accident-notice.js`, `js/features/workshop/results.js`, `css/workshop-results-premium.css`, `assets/templates/bien-ban-giam-dinh.docx`, `index.html`, `tests/damage-report.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |

| **TASK-024** | Trang kết quả: lấy lại liên kết Garage/kết quả và trả lại trạng thái Chờ giám định | `js/features/workshop/results.js`, `css/workshop-results-premium.css`, `index.html`, `tests/results-links.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |

| **TASK-026** | Worker OCR giấy tờ chạy nền trên máy trung gian (Antigravity) | `scripts/ocr-worker.mjs`, `scripts/OCR-WORKER.md`, `js/features/documents/accident-notice.js`, `tests/ocr-worker.test.mjs`, `index.html`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-027** | Chuyển Cài đặt OCR ra trang Quản lý hồ sơ giám định và làm lại giao diện (hộp thoại 2 tab, premium) | `js/features/claims/inspection-register.js`, `js/features/documents/accident-notice.js`, `css/ocr-settings.css`, `css/inspection-premium.css`, `css/workshop-results-premium.css`, `index.html`, `tests/accident-notice.test.mjs`, `tests/ocr-worker.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-028** | Worker OCR realtime: đọc giấy tờ ngay khi garage tải ảnh (Firebase streaming, gộp đợt tải, quét định kỳ làm dự phòng) | `scripts/ocr-worker.mjs`, `scripts/OCR-WORKER.md`, `js/features/documents/accident-notice.js`, `css/ocr-settings.css`, `index.html`, `tests/ocr-worker.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-029** | Garage: thẻ Đăng kiểm và GPLX (thông tin OCR, chỉnh tay được) ở màn Thông tin chi tiết | `js/features/workshop/app-flow.js`, `js/features/workshop/portal.js`, `css/workshop-app.css`, `index.html`, `tests/garage-ocr-cards.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-030** | OCR lại khi thay/xóa giấy tờ: bỏ giá trị đã lưu cũ của đúng giấy tờ bị đổi, xử lý xóa hết ảnh (trình duyệt + worker) | `js/features/documents/accident-notice.js`, `scripts/ocr-worker.mjs`, `index.html`, `tests/accident-notice.test.mjs`, `tests/ocr-worker.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-031** | Ô lưu rỗng (lưu cả form) không che kết quả OCR; chỉ lưu phần chỉnh tay khác giá trị tự động, xóa chủ ý dùng cờ `_xoa` | `js/features/documents/accident-notice.js`, `js/features/workshop/app-flow.js`, `scripts/ocr-worker.mjs`, `index.html`, `tests/*.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
| **TASK-032** | Trình quản lý Worker OCR chạy trên máy trung gian: bảng điều khiển web cục bộ (bật/tắt, đổi mô hình, thử mô hình, nhật ký, tự chạy cùng Windows) | `scripts/ocr-worker-manager.mjs`, `scripts/OCR-Manager.cmd`, `scripts/ocr-worker.mjs`, `scripts/OCR-WORKER.md`, `tests/ocr-worker-manager.test.mjs`, `TASKS.md` | `[Claude]` | `DONE` | 2026-12-01 |
*(Thêm dòng mới vào bảng khi có yêu cầu hoặc ý tưởng phát triển mới)*
