# Hướng dẫn triển khai luật Firebase cho hồ sơ giám định từ xa (TASK-048)

## Thay đổi gì

| Ai | Trước | Sau |
| :--- | :--- | :--- |
| Link garage (chưa đăng nhập) | Đọc được toàn bộ hồ sơ mãi mãi, kể cả sau khi đã gửi | Chỉ đọc được khi hồ sơ còn mở (chưa "Đã điền"). Gửi xong là link đóng. Trả lại hồ sơ thì link mở lại |
| Tài khoản tự đăng ký (không có `users/<uid>/profile`) | Đọc, sửa, xoá được mọi hồ sơ | Không đọc, không sửa, không xoá |
| Nhân viên có hồ sơ người dùng | Đọc, sửa, xoá mọi hồ sơ | Đọc, tạo, sửa như cũ. Xoá: quản trị viên, người được cấp quyền "Xóa" danh sách, người chưa được phân quyền chi tiết (giữ hành vi cũ), hoặc người tạo hồ sơ |

Các quyền ghi của garage (ảnh, hạng mục, giấy tờ, bấm Gửi) giữ nguyên.

## Thứ tự triển khai

1. **Code trước (đã đẩy main):** trang garage hiểu lỗi "không có quyền đọc" và báo "Hồ sơ đã hoàn thành. Liên kết chụp ảnh đã bị khóa…". Với luật cũ, code này không làm thay đổi gì.
2. **Kiểm tra tài khoản máy (bắt buộc trước bước 3):** Firebase console → Realtime Database → Data → `users`. Mỗi tài khoản dưới đây phải có nhánh `profile`:
   - Tài khoản máy OCR trung gian (`scripts/ocr-worker.mjs`).
   - Tài khoản gửi thông báo trên máy Windows (nếu đang chạy `case-web-push/windows`).
   - Tài khoản đăng nhập app điện thoại.
   Tài khoản nào thiếu `profile` thì tạo qua trang Quản lý thành viên của webapp trước.
3. **Luật sau:** Firebase console → Realtime Database → Rules. Chỉ sửa 3 dòng trong nhánh `"cases"` (cách an toàn nhất, giữ nguyên mọi phần khác đang chạy, ví dụ `caseWebPushWindows`):

```json
"cases": {
  ".read": "auth != null && root.child('users').child(auth.uid).child('profile').exists()",
  "$caseId": {
    ".read": "auth != null && root.child('users').child(auth.uid).child('profile').exists() || data.child('trangThai').val() !== 'Đã điền'",
    ".write": "auth != null && root.child('users').child(auth.uid).child('profile').exists() && (newData.exists() || (root.child('users').child(auth.uid).child('profile/role').val() === 'Admin' || root.child('users').child(auth.uid).child('profile/role').val() === 'admin' || root.child('users').child(auth.uid).child('profile/permissions/users/admin').val() === true) || (root.child('users').child(auth.uid).child('profile/permissions/list/delete').val() === true || !root.child('users').child(auth.uid).child('profile/permissions').exists()) || data.child('nguoiTao/uid').val() === auth.uid)",
```

   Thay đúng 3 dòng `.read` / `.read` / `.write` cũ (cũ là `"auth != null"`, `true`, `"auth != null"`), giữ nguyên các nhánh con (`hangMucYeuCauAnh`, `hinhAnh`, `trangThai`, `thongTinTaiNan`…) và `.indexOn` / `.validate` nếu có. Bấm **Publish**.

   Nếu muốn dán cả file `firebase/database.rules.json`: file này đã sửa 4 biểu thức mà Firebase không chấp nhận (`\s` trong regex, `numChildren()`), nhưng chỉ dán cả file khi chắc bản đang chạy không có phần nào thêm ngoài file (ví dụ `caseWebPushWindows`).

4. **Thử ngay sau khi Publish:**
   - Mở link garage của một hồ sơ đang chờ: vẫn chụp, tải ảnh, bấm Gửi được.
   - Mở lại link garage của hồ sơ đã hoàn thành: thấy "Hồ sơ đã hoàn thành. Liên kết chụp ảnh đã bị khóa…".
   - Webapp và app điện thoại: danh sách hồ sơ, xem kết quả, sửa, trả lại hồ sơ vẫn chạy.
   - Máy OCR: đọc giấy tờ hồ sơ mới vẫn chạy.

## Quay lại luật cũ (nếu có sự cố)

Firebase console → Rules → đổi 3 dòng về `"auth != null"`, `true`, `"auth != null"` rồi Publish. Không mất dữ liệu.

## Kiểm thử

- `node --test tests/case-access-rules.test.mjs tests/garage-submission-lock.test.mjs`
- Đã chạy với Firebase Database Emulator thật (23 tình huống: garage, tài khoản tự đăng ký, giám định viên, quản trị viên) đều đạt.
