# CLAUDE.md — Hướng dẫn cho Claude Code & Claude Agent

## Tổng quan dự án
Ứng dụng web tĩnh phục vụ giám định, bồi thường xe cơ giới Tasco DLK.
- **Môi trường triển khai:** Chạy trực tiếp trên GitHub Pages (`https://huyho711997-lgtm.github.io/giam-dinh-xe/`), không dùng build step (Vite/Webpack), không cài dependencies npm bên ngoài cho frontend.
- **Thư viện bên ngoài:** Firebase, JSZip, XLSX, html2canvas, Chart.js, PDF.js được nạp trực tiếp qua CDN trong `index.html`.
- **Backend / Database:** Firebase Realtime Database + Cloudinary + Google Drive (thông qua Google Apps Script / public API).

---

## Môi trường làm việc của Claude (Git Worktree)
- **Thư mục làm việc riêng:** `../giam-dinh-xe-worktrees/claude`
- **Nhánh riêng:** `agent/claude`
- **Cổng dev server dành riêng:** `4174` (chạy qua lệnh `PORT=4174 node scripts/serve.mjs` hoặc `powershell -File scripts/agents/serve-worktree.ps1 claude`)
- **Nhánh tích hợp / phát hành:** `main` (tại repo gốc `giam-dinh-xe`)

---

## Lệnh kiểm tra & phát triển
Trước khi commit bất kỳ thay đổi nào, **BẮT BUỘC** chạy và vượt qua 100%:
```sh
# 1. Kiểm tra cú pháp toàn bộ JS và tài nguyên HTML:
node scripts/check.mjs

# 2. Chạy toàn bộ 800+ bài kiểm thử:
node --test tests/*.test.mjs

# 3. Chạy một bài test cụ thể:
node --test tests/<ten-test>.test.mjs

# 4. Kiểm tra trạng thái các agent:
powershell -ExecutionPolicy Bypass -File scripts/agents/status.ps1
```

---

## Quy tắc kiến trúc & Viết mã (BẮT BUỘC TUÂN THỦ)

1. **Classic Vanilla JavaScript (Không tự ý đổi sang ES Modules cho frontend):**
   - Giữ nguyên cấu trúc script truyền thống để tương thích với các sự kiện `onclick="..."`, các hàm dùng chung toàn cục (`window.*`) và runtime hiện có.
   - Khi tạo file JS mới trong `js/features/...`, **PHẢI** khai báo thẻ `<script src="...">` vào `index.html` (và `so-do-hien-truong.html` nếu thuộc phần sơ đồ).
   - Thứ tự nạp: Các module tính năng đứng trước `js/core/runtime.js`. Runtime khởi tạo biến và gắn sự kiện sau cùng.

2. **Cấu trúc thư mục:**
   - `css/`: Chứa toàn bộ stylesheet.
   - `js/core/`: Runtime, điều hướng, UI chung.
   - `js/data/`: Metadata, template dữ liệu mẫu.
   - `js/features/`: Tách theo từng phân hệ nghiệp vụ (`claims`, `evidence`, `workshop`, `documents`, `scene`, `ai`, `reports`, `contacts`, `drive`...).
   - `tests/`: Bài kiểm thử Node.js test runner (`.test.mjs`). Mọi tính năng hoặc bản vá mới đều phải có test tương ứng.
   - `firebase/`: Chứa Firebase Database Rules hoàn chỉnh (`database.rules.json`).

3. **Cơ chế Phối hợp Đa Agent (`TASKS.md`):**
   - Trước khi bắt đầu viết mã, hãy mở file `TASKS.md`.
   - Đăng ký công việc của bạn với trạng thái `IN_PROGRESS` kèm tên `[Claude]` và danh sách file sẽ chỉnh sửa.
   - **Tuyệt đối không can thiệp** vào các file/tính năng mà agent khác đang đánh dấu `IN_PROGRESS`.
   - Sau khi hoàn thành và test pass, cập nhật `TASKS.md` sang `DONE`.

4. **Quy ước Commit Git:**
   - Định dạng Conventional Commits: `feat(...)`, `fix(...)`, `refactor(...)`, `style(...)`, `test(...)`, `docs(...)`.
   - Luôn kèm attribution:
     ```text
     feat(documents): thêm tính năng ...
     
     Co-Authored-By: Claude <noreply@anthropic.com>
     ```
   - Không commit các file tạm, ảnh chụp màn hình preview, hoặc thư mục `Claude outputs/`.
