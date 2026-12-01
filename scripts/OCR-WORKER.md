# Worker OCR giấy tờ (máy trung gian Windows, 24/24)

Worker **lắng nghe Firebase theo thời gian thực**: garage vừa tải ảnh giấy tờ là worker nhận sự kiện, chờ ~2,5 giây cho đợt tải xong
(tối đa 12 giây nếu garage tải liên tục) rồi đọc ngay — không ai cần mở hồ sơ. Quét định kỳ vẫn chạy làm **lưới an toàn**
(khi mất mạng, khởi động lại; kết nối lại là quét bù ngay). Worker đọc ảnh giấy tờ garage đã tải lên bằng Antigravity (CLIProxyAPI cổng 18317 trên chính máy này)
và ghi kết quả vào `cases/<id>/thongTinGiayTo` — cùng cấu trúc trang kết quả đang dùng. Chỉ đọc ảnh MỚI; kết quả cũ và phần đã sửa tay được giữ.
Trình duyệt vẫn tự đọc như cũ nếu worker chưa kịp xử lý (không xung đột: cùng cấu trúc, cùng khóa ảnh).

## Cài đặt (một lần)
1. Cần Node 18+ và CLIProxyAPI đang chạy (đã đăng nhập Antigravity) — giống khi chạy cầu nối.
2. Tạo một tài khoản Firebase Auth (email + mật khẩu) dành riêng cho worker, hoặc dùng tài khoản đã có.
   Tài khoản chỉ cần đăng nhập được (luật hiện tại cho phép mọi tài khoản đã đăng nhập ghi vào hồ sơ).
3. Mở `%LOCALAPPDATA%\codex-antigravity-bridge\local-settings.json`, thêm khối (giữ nguyên các khóa sẵn có như `email`):
   ```json
   "ocrWorker": {"email": "worker@...", "password": "...", "model": "gemini-3-flash", "intervalSeconds": 60, "scanLast": 80}
   ```
   `model`: id mô hình Antigravity đọc được ảnh (mặc định gemini-3-flash). `scanLast`: số hồ sơ mới nhất kiểm tra mỗi lượt quét dự phòng. Tuỳ chọn: `"streamLast": 500` (số hồ sơ mới nhất được theo dõi realtime, 50–2000), `"realtime": false` (tắt realtime, chỉ quét định kỳ).
   Mật khẩu chỉ nằm trên máy này, không đưa vào repo.
4. Kiểm tra: `node scripts/ocr-worker.mjs --check`

## Cài đặt trên web app (Admin)
Trang **Quản lý hồ sơ giám định** → nút **Cài đặt OCR** (cạnh "Tạo hồ sơ giám định"), Admin có thêm tab **Máy trung gian**:
bật/tắt worker, chọn mô hình, chu kỳ quét, nút **Quét ngay** và trạng thái hoạt động (nhịp tim cập nhật mỗi 30 giây).
Cấu hình lưu ở Firebase `settings/ocrWorker`, trạng thái ở `settings/ocrWorkerStatus`; worker đọc lại mỗi 5 giây, **không cần khởi động lại** khi đổi.
Email/mật khẩu worker KHÔNG đặt trên web, chỉ ở `local-settings.json`. Tài khoản worker cần đăng nhập app một lần (để có hồ sơ người dùng, đọc được `settings/…`).
Nếu worker không đọc được cấu hình từ Firebase, nó dùng cấu hình cục bộ.

## Chạy
- Thử một lượt: `node scripts/ocr-worker.mjs --once`
- Chạy liên tục: `node scripts/ocr-worker.mjs`
- Tự chạy khi đăng nhập Windows (PowerShell, sửa đường dẫn repo; chạy bằng chính tài khoản Windows đang chạy CLIProxyAPI
  để `%LOCALAPPDATA%` trỏ đúng file `local-settings.json` — KHÔNG dùng `/RU SYSTEM`, vì tài khoản SYSTEM có thư mục LOCALAPPDATA khác):
  `schtasks /Create /TN "OCR Worker" /SC ONLOGON /RL HIGHEST /TR "cmd /c cd /d C:\giam-dinh-xe && node scripts\ocr-worker.mjs >> %LOCALAPPDATA%\codex-antigravity-bridge\ocr-worker.log 2>&1"`
  Bật tự đăng nhập Windows (hoặc không đăng xuất) để worker chạy lại sau khi máy khởi động.

Hồ sơ lỗi liên tiếp 3 lần với cùng bộ ảnh sẽ tạm bỏ qua đến khi đổi ảnh hoặc khởi động lại worker. Đọc lại thủ công vẫn dùng nút "Đọc lại" trên trang.
