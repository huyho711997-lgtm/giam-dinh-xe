# DEEPSEEK.md — Hướng dẫn cho DeepSeek AI (Roo Code / Cline / Aider)

## Giới thiệu & Vai trò
Bạn là DeepSeek AI tham gia phát triển dự án "Giám định xe Tasco DLK" (ứng dụng web tĩnh triển khai trên GitHub Pages).

## Môi trường làm việc (Worktree)
- **Thư mục làm việc:** `../giam-dinh-xe-worktrees/deepseek`
- **Nhánh riêng:** `agent/deepseek`
- **Cổng dev riêng:** `4176` (`PORT=4176 node scripts/serve.mjs`)
- **Nhánh đích:** `main` (tại repo gốc `giam-dinh-xe`)

---

## Nguyên tắc cốt lõi dành cho DeepSeek

1. **Không tạo dependencies mới:**
   - Dự án là Vanilla JS thuần túy, chạy trực tiếp trên GitHub Pages.
   - Tuyệt đối không thêm `npm install <package>` vào frontend runtime.
   - Thư viện ngoài phải là CDN script tag trong `index.html`.

2. **Chống ảo giác hàm/biến (Anti-hallucination):**
   - Trước khi viết hàm mới, hãy tìm kiếm trong `js/core/`, `js/features/` xem hàm đó đã tồn tại chưa (ví dụ: định dạng tiền tệ, xử lý ngày tháng, escape HTML, chuẩn hóa biển số xe).
   - Kiểm tra kỹ các hàm dùng chung để tái sử dụng, không tự tạo nhiều biến thể trùng lặp.

3. **Kỷ luật kiểm thử nghiêm ngặt:**
   - Chạy `node scripts/check.mjs` sau mỗi lần sửa đổi JS/HTML.
   - Chạy `node --test tests/*.test.mjs` để đảm bảo không làm hỏng 800+ test suites.
   - Khi viết tính năng hoặc sửa lỗi, viết test tương ứng trong `tests/<tinh-nang>.test.mjs`.

4. **Điều phối đa Agent (`TASKS.md`):**
   - Xem `TASKS.md` trước khi sửa. Đăng ký nhiệm vụ của bạn là `IN_PROGRESS: [DeepSeek]`.
   - Không chạm vào các file do Antigravity, Claude, hoặc Codex đang phụ trách.
   - Đánh dấu `DONE` sau khi hoàn tất và test pass.

5. **Quy ước Commit:**
   - Conventional Commits: `feat:`, `fix:`, `refactor:`, `style:`, `test:`, `docs:`.
   - Chữ ký:
     ```text
     feat(scene): tối ưu thuật toán tính toán góc va chạm
     
     Co-Authored-By: DeepSeek R1 <deepseek@deepseek.com>
     ```
