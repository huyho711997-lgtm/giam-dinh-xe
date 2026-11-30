// Cổng chặn: gara phải cấp quyền vị trí trước khi dùng cổng giám định.
// Vị trí dùng để ghi địa chỉ lên ảnh chụp (js/features/evidence/camera.js). Không hiện nếu trình duyệt đã cấp quyền hoặc thiết bị không hỗ trợ định vị.
(function () {
  const MODAL_ID = 'workshopLocationConsent';
  const PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>';
  const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>';
  const OFF_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l20 20"></path><path d="M18.7 13.1c.8-1 1.3-2 1.3-3.1a8 8 0 0 0-13.7-5.6"></path><path d="M5.2 8.4A8 8 0 0 0 4 10c0 6 8 12 8 12a22 22 0 0 0 3.7-3.4"></path></svg>';

  const VIEWS = {
    ask: {
      icon: PIN_ICON, eyebrow: 'Xác thực ảnh hiện trường', title: 'Cho phép truy cập vị trí',
      text: 'Cần có vị trí để ghi địa chỉ lên ảnh chụp, giúp xác thực ảnh được chụp tại xưởng. Vui lòng cho phép trước khi sử dụng.',
      hint: 'Trình duyệt sẽ hỏi quyền. Hãy chọn “Cho phép” để tiếp tục.',
      primary: 'Cho phép vị trí', secondary: ''
    },
    loading: {
      icon: PIN_ICON, eyebrow: 'Đang xử lý', title: 'Đang xác định vị trí…',
      text: 'Vui lòng chọn “Cho phép” trong thông báo của trình duyệt.', hint: '', primary: '', secondary: ''
    },
    success: {
      icon: CHECK_ICON, eyebrow: 'Hoàn tất', title: 'Đã bật vị trí',
      text: 'Ảnh chụp tại xưởng sẽ được ghi kèm địa chỉ.', hint: '', primary: '', secondary: ''
    },
    denied: {
      icon: OFF_ICON, eyebrow: 'Quyền bị chặn', title: 'Vị trí đang bị tắt',
      text: 'Chạm biểu tượng ổ khóa cạnh thanh địa chỉ, chọn Vị trí → Cho phép, rồi tải lại trang.',
      hint: 'Sau khi cho phép, bấm “Thử lại” hoặc tải lại trang.',
      primary: 'Thử lại', secondary: 'Tải lại trang'
    },
    failed: {
      icon: OFF_ICON, eyebrow: 'Chưa có vị trí', title: 'Chưa lấy được vị trí',
      text: 'Hãy bật GPS hoặc dịch vụ vị trí của thiết bị, rồi thử lại.',
      hint: 'Cần có vị trí để tiếp tục sử dụng cổng giám định.',
      primary: 'Thử lại', secondary: ''
    }
  };

  // Khoá phần nền khi hộp thoại mở để không thao tác (kể cả bằng bàn phím) bên dưới.
  function lockBackground(locked) {
    const root = document.getElementById('appRoot');
    if (root) { try { root.inert = locked; } catch (_) {} }
  }

  async function readPermissionState() {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        return status.state; // 'granted' | 'prompt' | 'denied'
      }
    } catch (_) {}
    return 'unknown';
  }

  // Dùng lại bộ lấy vị trí của camera để hai nơi cùng một cách xử lý lỗi.
  function requestPosition() {
    if (typeof acquireCameraPosition === 'function') return acquireCameraPosition();
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        position => resolve({ status: 'ready', coords: position.coords }),
        error => resolve({ status: error && error.code === 1 ? 'denied' : 'unavailable' }),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  }

  function closeModal() {
    const el = document.getElementById(MODAL_ID);
    if (!el) return;
    if (el.__permWatch) el.__permWatch.onchange = null;
    lockBackground(false);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  }

  function paint(el, viewKey) {
    const view = VIEWS[viewKey];
    el.dataset.view = viewKey;
    el.querySelector('.wsl-icon').innerHTML = view.icon;
    el.querySelector('.wsl-eyebrow').textContent = view.eyebrow;
    el.querySelector('.wsl-title').textContent = view.title;
    el.querySelector('.wsl-text').textContent = view.text;
    const hint = el.querySelector('.wsl-hint');
    hint.textContent = view.hint;
    hint.hidden = !view.hint;
    const primary = el.querySelector('.wsl-primary');
    const secondary = el.querySelector('.wsl-secondary');
    primary.hidden = !view.primary; primary.textContent = view.primary;
    secondary.hidden = !view.secondary; secondary.textContent = view.secondary;
    if (!primary.hidden) primary.focus({ preventScroll: true });
  }

  async function onAllow(el) {
    paint(el, 'loading');
    const result = await requestPosition();
    if (!document.body.contains(el)) return;
    if (result && result.status === 'ready') {
      paint(el, 'success');
      setTimeout(closeModal, 1100);
    } else if (result && result.status === 'denied') {
      paint(el, 'denied');
    } else {
      paint(el, 'failed');
    }
  }

  function openModal(initialView) {
    if (document.getElementById(MODAL_ID)) return;
    const el = document.createElement('div');
    el.id = MODAL_ID;
    el.className = 'wsl-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'wslTitle');
    el.innerHTML = `
      <div class="wsl-card">
        <div class="wsl-icon" aria-hidden="true"></div>
        <span class="wsl-eyebrow"></span>
        <h2 class="wsl-title" id="wslTitle"></h2>
        <p class="wsl-text"></p>
        <p class="wsl-hint"></p>
        <div class="wsl-actions">
          <button type="button" class="wsl-primary"></button>
          <button type="button" class="wsl-secondary"></button>
        </div>
      </div>`;
    el.querySelector('.wsl-primary').addEventListener('click', () => onAllow(el));
    // Bước bắt buộc: chỉ có nút "Tải lại trang" (khi quyền bị chặn), không có nút bỏ qua và không đóng bằng Esc.
    el.querySelector('.wsl-secondary').addEventListener('click', () => location.reload());
    document.body.appendChild(el);
    lockBackground(true);
    paint(el, initialView);
    // Gara đổi quyền trong cài đặt trình duyệt thì tự mở khoá.
    try {
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then(status => {
          el.__permWatch = status;
          status.onchange = () => {
            if (status.state === 'granted' && document.body.contains(el)) { paint(el, 'success'); setTimeout(closeModal, 900); }
          };
        }).catch(() => {});
      }
    } catch (_) {}
  }

  // Gọi mỗi khi gara vào cổng (lần dựng đầu của một hồ sơ); đã cấp quyền thì không hiện.
  window.promptWorkshopLocationConsent = async function promptWorkshopLocationConsent() {
    try {
      if (!window.isSecureContext || !navigator.geolocation) return; // không có gì để xin
      if (document.getElementById(MODAL_ID)) return;
      const state = await readPermissionState();
      if (state === 'granted') return;
      openModal(state === 'denied' ? 'denied' : 'ask');
    } catch (_) { lockBackground(false); /* lỗi bất ngờ không được khoá cứng cổng gara */ }
  };
})();
