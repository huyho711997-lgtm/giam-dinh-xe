# CODEX-HANDOFF.md — Bàn giao để Codex tiếp tục sửa dự án

Tài liệu bàn giao phần **cổng Garage nhập liệu (mobile)** và **camera chụp ảnh** vừa được làm lại hoàn toàn (12/2026). Đọc cùng `AGENTS.md`, `CLAUDE.md`, `TASKS.md`. Trả lời/ghi chú cho người dùng bằng **tiếng Việt**.

## 1. Quy trình bắt buộc (người dùng yêu cầu)
1. Mở `TASKS.md`, đăng ký task `IN_PROGRESS` kèm tên `[Codex]` và danh sách file; không đụng file agent khác đang khóa.
2. Trước khi đẩy: `git fetch origin && git rebase origin/main` (không bao giờ force-push, không ghi đè commit của agent khác).
3. Kiểm tra bắt buộc: `npm run check` và `node --test tests/*.test.mjs` (hiện **812 pass / 0 fail**). Trang sơ đồ hiện trường: `npm run sync:scene-page` sau khi đổi `index.html` phần chung.
4. **Sau mỗi lần chỉnh sửa xong phải đẩy lên `main`** (chỉ thị thường trực của người dùng). Commit theo Conventional Commits, kèm `Co-Authored-By: Codex <noreply@openai.com>`.
5. Mỗi lần đổi CSS/JS tĩnh phải **tăng `?v=`** trong `index.html` (không có build step, trình duyệt cache mạnh). Bảo người dùng `git pull --rebase` và tải lại cứng trang.
6. Với thay đổi mã, người dùng thích phản hồi 4 phần: Chẩn đoán / Mã đã sửa / Thay đổi cốt lõi / Tối ưu & lưu ý (bản rút gọn được chấp nhận).

## 2. Kiến trúc cổng Garage (Vanilla JS, không ES module)
- `js/features/workshop/app-flow.js` — **ứng dụng nhiều màn hình** (`home | documents | overall | damages | pool | info`) vẽ vào `rootContainer` dưới dạng `.portal-shell.ga-app[data-garage-portal="active"]`. Hàm chính: `renderGarageApp()`, `garageGoto(screen)`, `syncGarageAppFlow()` (cập nhật số đếm/trạng thái tại chỗ), `gaStep()` (thẻ hạng mục + stepper), `gaDamageControls()` / `gaRefreshDamageControls()` (phương án + loại tổn thất, **cập nhật thuộc tính tại chỗ, không thay DOM**), `gaToggleGallery()` (chạm thẻ để xem ảnh), `gaAddItemBox()`.
- `css/workshop-app.css` — toàn bộ giao diện cổng Garage. Token màu đặt trên `.ga-app` (sáng mặc định; tối qua `body:not(.light-mode) .ga-app`). **Màu phẳng navy, không gradient.** CSS cũ (`workshop-mobile.css`…) vẫn rò vào các class dùng chung (`evidence-request-card`, `badge-status`, `workshop-plan-button`, `autosave-state`) nên nhiều rule phải dùng `!important`.
- `js/features/workshop/portal.js` — `renderPortalGarageInteractiveInputView()` gọi `renderGarageApp()` rồi gắn sự kiện; giữ `setProposedAction`, `toggleDamageSeverityTag` (**loại tổn thất chỉ chọn 1**), `triggerRemoveGarageCustomItem` (xóa trên bản sao đã lọc `undefined`, ghi Firebase thành công mới cập nhật local), `openMobileCameraForEvidence`.
- `js/features/workshop/presentation.js` — chỉ còn stub `syncWorkshopDisclosures()`.
- `js/features/evidence/uploads.js` — `refreshGarageProgressUI()` cuối hàm gọi `syncGarageAppFlow()`; chip trạng thái ảnh ghi "N ảnh".
- `js/features/evidence/camera.js` + `css/administration.css` (cuối file) — camera tùy biến (`openCustomCameraModal`).
- `css/workshop-location-consent.css` — màn xin quyền vị trí (token `--wsl-*`).
- `js/core/application.js` — có watchdog 8 giây cho `onAuthStateChanged` (tránh treo "Đang tải dữ liệu").

### DOM hook phải giữ nguyên (code cũ/realtime phụ thuộc)
`evidenceRequestCard_i` (+ class `is-complete`), `evidenceStatus_i`, `garageEvidenceInput_i` (class `garage-evidence-input`, `data-request-index`), `garageEvidencePreview_i`, `evidenceCount_i`, `evidenceGalleryContainer_i`, `txtGarageNewItemName`, `mobileBottomBarProgressCount/Percent`, `btnMobileSubmitGarageResponse`, và thuộc tính `[data-garage-portal="active"]` (realtime dùng làm guard).

### Dữ liệu hạng mục
Ảnh: `hinhAnhGarage`/`linkAnhGarage` (qua `normalizeEvidenceImageUrls`); `phuongAnDeXuat` (`'sua_chua'|'thay_the'`); `mucDoHuHong` (chuỗi, hiện chỉ 1 giá trị); `ghiChuGarage`; `taoBoiGara`. Nhóm: `getCategoryGroupInfo(...).key` ∈ `documents|overall|damages`. Hồ sơ đã nộp có trạng thái `'Đã điền'`.

## 3. Các hành vi UI đã chốt với người dùng (đừng đổi nếu không được yêu cầu)
- Nhãn: "Giám định tổn thất" (không "báo giá"), nút "Chụp ảnh" / "Chụp thêm", "Thêm hạng mục giám định".
- Chỉ màn hình chính có chân trang (tiến độ + "Hoàn thành giám định"); đã bỏ "Lưu nháp".
- Hạng mục tổn thất: nhãn phương án phía trên tên (không chọn → **đỏ cảnh báo** "Chưa chọn phương án"); nút "Phương án" mở khối gồm thanh segmented Sửa chữa/Thay thế + nhãn loại tổn thất (chọn 1). Đã bỏ "Tải từ máy" ở hạng mục tổn thất.
- Ảnh của hạng mục ẩn mặc định; chạm đầu thẻ (đã có ảnh) để mở/thu gọn.
- Nút xóa (thùng rác) chỉ hiện khi hạng mục **chưa có ảnh**; hiệu ứng chỉ chạy trên phần tử được chạm, hiệu ứng vào màn hình chỉ chạy khi đổi màn hình (`.ga-enter`).
- Camera: giao diện sáng khi `body.light-mode`; không có nút "Tự động"; thanh ống kính 0,5/1x/2 nằm **sát nút chụp**; nút "Hạng mục kế ›" ở phía trên khu vực điều khiển, lưu ảnh hiện tại rồi chuyển hạng mục kế trong cùng nhóm; xem trước watermark ở góc dưới phải khung hình.
- Camera khi máy khóa xoay màn hình nhưng cầm ngang: **xoay cả giao diện 90°** (`data-ui-rotate`), đổi hướng chỉ sau khi tư thế ổn định ≥0,8 giây, ngưỡng nghiêng ≥~45°; máy nằm phẳng/chúi đầu xuống thì giữ hướng ổn định gần nhất; khi chưa có hướng thì dùng hướng mặc định của màn hình.

## 4. Việc còn mở / chưa xác nhận
1. **Xóa hạng mục trên máy thật:** đã bổ sung kiểm thử, lọc `undefined`, báo lỗi ghi/quyền hoặc hồ sơ đã hoàn thành; nếu còn lỗi cần nội dung toast và trạng thái hồ sơ để xác định nguyên nhân. Rules Firebase kế thừa quyền `.write` từ cấp hồ sơ cho người đã đăng nhập, nên điều kiện khóa tại nút con không phủ quyết quyền cấp trên; cần quyết định riêng về thay đổi chính sách trước khi sửa rules.
2. **Treo "Đang tải dữ liệu":** watchdog chưa được xác nhận trên máy người dùng.
3. Có bỏ "Tải từ máy" ở nhóm Giấy tờ/Tổng quan không — chưa trả lời.
4. Camera iPhone thật chưa kiểm: zoom phần cứng, camera siêu rộng theo `label`, quyền `DeviceOrientationEvent.requestPermission` và ảnh zoom số 2x. Đã có kiểm thử giả lập; Safari có thể không cung cấp nhãn hoặc điều khiển phần cứng.
5. Watermark ảnh lưu đã được giới hạn theo kích thước ảnh và kiểm thử bố cục dọc/ngang với nội dung dài. Cần ảnh gốc/mẫu thực tế nếu chữ vẫn bị cắt hoặc khó đọc trên máy thật.
6. Khung xem trước dùng `cover` để phủ kín; ảnh lưu cắt giữa theo tỉ lệ khung ngắm. Cần xác nhận khớp hình trên iPhone thật ở cả hai hướng và zoom số.
7. Đã thêm kiểm thử `tests/codex-garage-camera.test.mjs` cho cập nhật Garage, xóa, hướng, chuyển hạng mục, quyền cảm biến, zoom và watermark; không thay thế kiểm thử thiết bị thật.

## 5. Cách kiểm tra giao diện nhanh
- Chạy `node scripts/serve.mjs` (cổng 4173).
- Giao diện cần Firebase/đăng nhập nên kiểm bằng trình duyệt headless (puppeteer-core + Chrome, `--no-proxy-server`, viewport 390×844) với Firebase giả: gán `localActiveRequestedItems`, `localActiveCaseNode`, `dbNodeInstance = { ref: () => ({ set: () => Promise.resolve() }) }`, gỡ `#workshopLocationConsent`, `appRoot.inert = false`, rồi gọi `renderPortalGarageInteractiveInputView()`. Camera giả: ghi đè `navigator.mediaDevices.getUserMedia` bằng `canvas.captureStream()`.
- Luôn chụp cả chế độ sáng (`body.classList.add('light-mode')`) và tối; chờ ~600ms để hiệu ứng vào màn hình kết thúc trước khi chụp.

## 6. Lưu ý chung
- Không tự ý chuyển sang ES Modules/bundler; file JS mới phải khai báo `<script>` trong `index.html` (trước `js/core/runtime.js`).
- Không commit ảnh chụp màn hình, file tạm, thư mục `Claude outputs/`.
- Người dùng thường gửi ảnh chụp màn hình từ iPhone (Safari) để phản hồi: xem kỹ chi tiết nhỏ, giữ phong cách phẳng, gọn, cỡ chữ nhỏ vừa phải, không tràn viền, không gradient.
