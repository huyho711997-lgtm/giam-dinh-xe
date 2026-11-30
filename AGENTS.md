# HỆ THỐNG CỘNG TÁC 4 AI AGENT — GIÁM ĐỊNH XE TASCO DLK

Tài liệu này quy chuẩn hóa quy trình làm việc song song của **4 AI Agents** cùng tham gia phát triển dự án:
1. **Google Antigravity** (Hệ sinh thái Google)
2. **Anthropic Claude** (Claude Code CLI / Desktop)
3. **OpenAI Codex / Cursor / Copilot** (VS Code / Cursor IDE)
4. **DeepSeek AI** (DeepSeek Harness / Roo Code / Cline / Aider)

---

> **Agent mới nhận việc về cổng Garage / camera:** đọc trước `docs/CODEX-HANDOFF.md` (kiến trúc, quyết định UI đã chốt, việc còn mở).

---

## 1. Kiến trúc phân tách không gian làm việc (Git Worktrees)

Để tránh tình trạng 4 agent ghi đè file của nhau, gây khóa file hoặc xung đột git cục bộ, dự án sử dụng mô hình **Git Worktrees** độc lập. Mỗi agent có một thư mục riêng biệt nhưng dùng chung một cơ sở dữ liệu git `.git`:

| Agent | Thư mục Worktree | Nhánh Git | Cổng Dev Server | File cấu hình riêng |
| :--- | :--- | :--- | :--- | :--- |
| **Bản chính / Deploy** | `giam-dinh-xe/` | `main` | `4173` | `README.md`, `index.html` |
| **Claude** | `giam-dinh-xe-worktrees/claude/` | `agent/claude` | `4174` | `CLAUDE.md` |
| **Codex / Cursor** | `giam-dinh-xe-worktrees/codex/` | `agent/codex` | `4175` | `.cursorrules`, `.windsurfrules` |
| **DeepSeek** | `giam-dinh-xe-worktrees/deepseek/` | `agent/deepseek` | `4176` | `DEEPSEEK.md`, `.clinerules` |
| **Antigravity** | `giam-dinh-xe-worktrees/antigravity/` | `agent/antigravity` | `4177` | `AGENTS.md` |

*(Nhờ phân cổng riêng, bạn có thể bật cùng lúc cả 4 server để kiểm tra giao diện của từng agent mà không bị trùng cổng).*

---

## 2. Năm nguyên tắc vàng khi phát triển (5 Golden Rules)

1. **Khóa tài nguyên qua `TASKS.md` trước khi code:**
   - Mở `TASKS.md`, đổi trạng thái task thành `IN_PROGRESS` kèm tên agent của bạn.
   - Tuyệt đối không chỉnh sửa file thuộc phân hệ mà agent khác đang xử lý.
2. **Kiến trúc Vanilla JavaScript thuần túy (Không dùng Framework / Bundler):**
   - Ứng dụng chạy trực tiếp trên GitHub Pages, tải file qua `<script>` trong `index.html`.
   - Không chạy `npm install` thêm thư viện runtime cho frontend.
   - File JS mới phải được khai báo đúng vị trí trong `index.html` (trước `runtime.js`).
3. **Kỷ luật kiểm thử tuyệt đối (Zero Regression Gate):**
   - Chạy `node scripts/check.mjs` (0 lỗi cú pháp, 100% link nội bộ hợp lệ).
   - Chạy `node --test tests/*.test.mjs` (Toàn bộ 800+ test case phải ĐẠT).
   - Bổ sung test case trong `tests/` khi viết tính năng mới hoặc sửa bug.
4. **Quy chuẩn Commit chuẩn chỉ (Conventional Commits):**
   - Tiêu đề commit: `feat(...)`, `fix(...)`, `refactor(...)`, `style(...)`, `test(...)`, `docs(...)`.
   - Kèm chữ ký `Co-Authored-By: <Agent Name> <email>`.
5. **Hợp nhất an toàn (Safe Merge Protocol):**
   - Không force-push (`git push -f`) lên `main`.
   - Luôn cập nhật code mới nhất từ `main` trước khi merge.
   - Sử dụng script tự động `merge-agent.ps1` để chạy kiểm thử trước khi gộp vào `main`.

---

## 3. Bộ công cụ tự động hóa đa Agent (`scripts/agents/`)

Dự án cung cấp sẵn các script PowerShell (hoặc gọi qua `npm run`):

### 3.1. Xem tình trạng tổng thể cả 4 agent
```sh
npm run agents:status
# hoặc: powershell -ExecutionPolicy Bypass -File scripts/agents/status.ps1
```
Hiển thị danh sách 4 worktree: commit hiện tại, số commit đi trước/sau `main`, và các file chưa commit.

### 3.2. Đồng bộ mã nguồn từ GitHub về toàn bộ 4 agent
```sh
npm run agents:sync
# hoặc: powershell -ExecutionPolicy Bypass -File scripts/agents/sync-all.ps1
```
Tự động fetch từ `origin/main`, fast-forward nhánh `main` và rebase/fast-forward cả 4 nhánh agent.

### 3.3. Hợp nhất nhánh của 1 agent vào main (Có kiểm thử tự động)
```sh
# Ví dụ: Merge công việc của Claude vào main
powershell -ExecutionPolicy Bypass -File scripts/agents/merge-agent.ps1 claude

# Merge và tự động đẩy lên GitHub Pages (origin/main):
powershell -ExecutionPolicy Bypass -File scripts/agents/merge-agent.ps1 claude -Push
```
*Script sẽ tự động chạy `check.mjs` và 800+ bài test. Nếu có lỗi, script dừng ngay lập tức để bảo vệ `main`.*

### 3.4. Chạy Dev Server cho từng Agent
```sh
# Chạy cho Claude (cổng 4174):
powershell -ExecutionPolicy Bypass -File scripts/agents/serve-worktree.ps1 claude

# Chạy cho Codex (cổng 4175):
powershell -ExecutionPolicy Bypass -File scripts/agents/serve-worktree.ps1 codex

# Chạy cho DeepSeek (cổng 4176):
powershell -ExecutionPolicy Bypass -File scripts/agents/serve-worktree.ps1 deepseek

# Chạy cho Antigravity (cổng 4177):
powershell -ExecutionPolicy Bypass -File scripts/agents/serve-worktree.ps1 antigravity
```

### 3.5. Khởi tạo / Khôi phục Worktrees trên máy mới
```sh
npm run agents:setup
# hoặc: powershell -ExecutionPolicy Bypass -File scripts/agents/setup-worktrees.ps1
```

---

## 4. Hướng dẫn làm việc theo vai trò gợi ý của từng Agent

| Agent | Thế mạnh phù hợp | Phân hệ gợi ý |
| :--- | :--- | :--- |
| **Claude** | Xử lý tài liệu, công văn pháp lý, UX biểu mẫu tinh tế | `js/features/documents/`, `css/official-letter*` |
| **DeepSeek** | Thuật toán tọa độ, hình học va chạm, tính toán logic bảo hiểm | `js/features/scene/`, `js/features/rescue/`, logic bồi thường |
| **Codex** | Xây dựng bảng biểu, quản trị người dùng, xuất Excel, giao diện | `js/features/reports/`, `js/features/claims/`, `js/features/contacts/` |
| **Antigravity** | Điều phối toàn dự án, refactoring hệ thống, bridge API, CI/CD | `scripts/`, `tests/`, `js/core/`, tích hợp đa agent |
