// Cổng chặn quyền của cổng giám định: gara phải cấp đủ quyền trước khi dùng app.
//  - Vị trí: ghi địa chỉ lên ảnh chụp (js/features/evidence/camera.js).
//  - Camera: chụp ảnh hiện trường.
//  - Chuyển động & hướng (chỉ iOS hỏi): xoay ảnh đúng chiều theo cách cầm máy.
// Hàng nào thiết bị không hỗ trợ hoặc không cần hỏi thì ẩn. Đã cấp đủ thì không hiện.
(function () {
  const MODAL_ID = 'workshopLocationConsent';
  const ICONS = {
    location: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>',
    motion: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"></rect><path d="M11 18h2"></path></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"></path><path d="m9 12 2 2 4-4"></path></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"></path><path d="M12 8v4"></path><path d="M12 16h.01"></path></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>'
  };
  const ITEMS = {
    location: { title: 'Vị trí', note: 'Ghi địa chỉ lên ảnh chụp' },
    camera: { title: 'Camera', note: 'Chụp ảnh hiện trường' },
    motion: { title: 'Chuyển động & hướng', note: 'Xoay ảnh đúng chiều khi cầm máy' }
  };

  // Trình duyệt iOS không có nút ổ khóa để cấp quyền: quyền do Cài đặt của iPhone quản lý, nên hướng dẫn theo từng trình duyệt.
  function deviceInfo() {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let browser = 'Safari', settingsName = 'Safari';
    if (navigator.brave && typeof navigator.brave.isBrave === 'function') { browser = 'Brave'; settingsName = 'Brave'; }
    else if (/CriOS/i.test(ua)) { browser = 'Chrome'; settingsName = 'Chrome'; }
    else if (/FxiOS/i.test(ua)) { browser = 'Firefox'; settingsName = 'Firefox'; }
    else if (/EdgiOS/i.test(ua)) { browser = 'Edge'; settingsName = 'Edge'; }
    return { ios, browser, settingsName, locationName: browser === 'Safari' ? 'Trang web Safari' : browser };
  }

  function guideSteps(key) {
    const { ios, browser, locationName } = deviceInfo();
    if (!ios) {
      const what = key === 'camera' ? 'Camera' : 'Vị trí';
      return ['Chạm biểu tượng ổ khóa (hoặc ⋮) cạnh thanh địa chỉ.', 'Chọn Quyền hoặc Cài đặt trang web, cho phép ' + what + '.', 'Quay lại và bấm “Thử lại”.'];
    }
    if (key === 'location') return ['Mở Cài đặt của iPhone → Quyền riêng tư & Bảo mật → Dịch vụ định vị.', 'Bật Dịch vụ định vị, chọn “' + locationName + '” → “Khi dùng ứng dụng”.', 'Quay lại trang này và bấm “Thử lại”.'];
    if (key === 'camera') return ['Mở Cài đặt của iPhone, cuộn xuống chọn “' + browser + '” (nằm trong mục Ứng dụng nếu có).', 'Bật Camera (hoặc chọn Hỏi / Cho phép).', 'Quay lại trang này và bấm “Thử lại”.'];
    return ['Đóng hẳn ' + browser + ' (vuốt ứng dụng lên để tắt).', 'Mở lại trang, bấm “Cho phép tất cả”.', 'Khi iPhone hỏi “chuyển động và hướng”, chọn “Cho phép”.'];
  }
  const ORDER = ['motion', 'camera', 'location']; // chuyển động hỏi đầu tiên vì iOS chỉ cho gọi khi đang có thao tác chạm

  const needs = {
    location: () => window.isSecureContext && !!navigator.geolocation,
    camera: () => window.isSecureContext && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    motion: () => !!(window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === 'function')
  };

  async function queryPermission(name) {
    try {
      if (navigator.permissions && navigator.permissions.query) return (await navigator.permissions.query({ name })).state;
    } catch (_) {}
    return 'unknown';
  }

  // iOS không cho hỏi trạng thái chuyển động: nếu đã cấp thì sự kiện xoay máy tự đến.
  function probeMotion() {
    return new Promise(resolve => {
      let done = false;
      const finish = value => { if (done) return; done = true; window.removeEventListener('deviceorientation', onEvent); clearTimeout(timer); resolve(value); };
      const onEvent = event => { if (Number.isFinite(event.beta) || Number.isFinite(event.gamma) || Number.isFinite(event.alpha)) finish('granted'); };
      const timer = setTimeout(() => finish('prompt'), 450);
      window.addEventListener('deviceorientation', onEvent);
    });
  }

  // Trả về 'granted' | 'prompt' | 'denied'
  async function detect(key) {
    if (key === 'motion') return probeMotion();
    const state = await queryPermission(key === 'camera' ? 'camera' : 'geolocation');
    return state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt';
  }

  async function requestMotion() {
    try { return (await window.DeviceOrientationEvent.requestPermission()) === 'granted' ? 'granted' : 'denied'; }
    catch (_) { return 'denied'; }
  }

  async function requestCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      stream.getTracks().forEach(track => track.stop()); // chỉ để xin quyền, tắt ngay để camera không chạy nền
      return 'granted';
    } catch (error) {
      const name = error && error.name;
      if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'granted'; // máy không có camera: không khoá app
      return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'prompt';
    }
  }

  async function requestLocation() {
    let result = null;
    if (typeof acquireCameraPosition === 'function') result = await acquireCameraPosition();
    else {
      result = await new Promise(resolve => navigator.geolocation.getCurrentPosition(
        position => resolve({ status: 'ready', coords: position.coords }),
        error => resolve({ status: error && error.code === 1 ? 'denied' : 'unavailable' }),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }));
    }
    if (result && result.status === 'ready') return 'granted';
    return result && result.status === 'denied' ? 'denied' : 'prompt'; // hết giờ/không có GPS: cho thử lại
  }
  const REQUESTERS = { motion: requestMotion, camera: requestCamera, location: requestLocation };

  // Chưa đủ quyền thì ẩn hẳn trang bên dưới (không chỉ làm mờ): thông tin hồ sơ không hiện ra, kể cả thanh dưới và nút nổi.
  function lockBackground(locked) {
    const root = document.getElementById('appRoot');
    if (root) { try { root.inert = locked; } catch (_) {} }
    document.documentElement.classList.toggle('wsl-gate-open', locked);
  }

  function closeModal() {
    const el = document.getElementById(MODAL_ID);
    if (!el) return;
    document.removeEventListener('visibilitychange', el.__refresh);
    window.removeEventListener('focus', el.__refresh);
    lockBackground(false);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  }

  const STATUS_TEXT = { granted: 'Đã cấp', prompt: 'Chờ cấp', denied: 'Bị chặn', busy: 'Đang xin…' };

  function render(el) {
    const state = el.__state, keys = el.__keys;
    const allGranted = keys.every(key => state[key] === 'granted');
    const anyDenied = keys.some(key => state[key] === 'denied');
    const busy = !!el.__busy;
    el.dataset.view = allGranted ? 'success' : anyDenied ? 'denied' : busy ? 'loading' : 'ask';
    el.querySelector('.wsl-icon').innerHTML = allGranted ? ICONS.check : anyDenied ? ICONS.alert : ICONS.shield;
    el.querySelector('.wsl-eyebrow').textContent = allGranted ? 'Hoàn tất' : 'Bước bắt buộc';
    el.querySelector('.wsl-title').textContent = allGranted ? 'Đã đủ quyền' : 'Cấp quyền để sử dụng';
    el.querySelector('.wsl-text').textContent = allGranted
      ? 'Bạn có thể bắt đầu chụp ảnh hồ sơ.'
      : anyDenied
        ? 'Chưa thể dùng app khi còn quyền bị chặn. Làm theo hướng dẫn bên dưới để bật lại.'
        : 'Cổng giám định cần các quyền dưới đây để chụp ảnh và xác thực vị trí. Vui lòng cho phép trước khi tiếp tục.';
    const list = el.querySelector('.wsl-list');
    list.hidden = allGranted;
    list.innerHTML = keys.map(key => {
      const shown = busy && el.__current === key ? 'busy' : state[key];
      return `<li class="wsl-row" data-state="${shown}"><span class="wsl-row-icon">${ICONS[key]}</span><span class="wsl-row-copy"><strong>${ITEMS[key].title}</strong><small>${ITEMS[key].note}</small></span><span class="wsl-badge">${STATUS_TEXT[shown]}</span></li>`;
    }).join('');
    const hint = el.querySelector('.wsl-hint');
    const denied = keys.filter(key => state[key] === 'denied');
    hint.hidden = !denied.length || allGranted;
    hint.innerHTML = denied.map(key => `<div class="wsl-guide"><b>Bật ${ITEMS[key].title}</b><ol>${guideSteps(key).map(step => `<li>${step}</li>`).join('')}</ol></div>`).join('');
    const primary = el.querySelector('.wsl-primary'), secondary = el.querySelector('.wsl-secondary');
    primary.hidden = allGranted;
    primary.disabled = busy;
    primary.textContent = busy ? 'Đang xin quyền…' : anyDenied ? 'Tôi đã bật, thử lại' : 'Cho phép tất cả';
    secondary.hidden = allGranted || !anyDenied || busy;
  }

  async function onAllow(el) {
    if (el.__busy) return;
    el.__busy = true;
    // Chuyển động & hướng (iOS) chỉ hỏi được khi đang xử lý thao tác chạm: gọi ngay, trước mọi await.
    const queue = el.__keys.filter(key => el.__state[key] !== 'granted');
    let motionPromise = null;
    if (queue.includes('motion')) motionPromise = REQUESTERS.motion();
    el.__current = queue[0]; render(el);
    for (const key of queue) {
      el.__current = key; render(el);
      el.__state[key] = key === 'motion' ? await motionPromise : await REQUESTERS[key]();
      if (!document.body.contains(el)) return;
    }
    el.__busy = false; el.__current = null; render(el);
    if (el.__keys.every(key => el.__state[key] === 'granted')) setTimeout(closeModal, 1000);
  }

  // Gara quay lại từ Cài đặt: kiểm tra lại, đủ quyền thì tự mở khoá.
  async function refresh(el) {
    if (!document.body.contains(el) || el.__busy) return;
    for (const key of el.__keys) {
      if (el.__state[key] === 'granted') continue;
      let next = await detect(key);
      // iOS không cập nhật trạng thái quyền tới khi hỏi lại: thử xin thật (không hiện hộp hỏi nếu vẫn đang bị chặn).
      if (next !== 'granted' && el.__state[key] === 'denied' && key !== 'motion') next = await REQUESTERS[key]();
      if (next === 'granted') el.__state[key] = 'granted';
    }
    if (!document.body.contains(el)) return;
    render(el);
    if (el.__keys.every(key => el.__state[key] === 'granted')) setTimeout(closeModal, 900);
  }

  function openModal(keys, state) {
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
        <ul class="wsl-list"></ul>
        <p class="wsl-hint" hidden></p>
        <div class="wsl-actions">
          <button type="button" class="wsl-primary"></button>
          <button type="button" class="wsl-secondary">Tải lại trang</button>
        </div>
      </div>`;
    el.__keys = keys; el.__state = state; el.__busy = false;
    el.querySelector('.wsl-primary').addEventListener('click', () => onAllow(el));
    el.querySelector('.wsl-secondary').addEventListener('click', () => location.reload());
    el.__refresh = () => { if (!document.hidden) refresh(el); };
    document.addEventListener('visibilitychange', el.__refresh);
    window.addEventListener('focus', el.__refresh);
    document.body.appendChild(el);
    lockBackground(true);
    render(el);
  }

  // Gọi mỗi khi gara vào cổng (lần dựng đầu của một hồ sơ). Chỉ hiện khi còn quyền chưa cấp.
  window.promptWorkshopLocationConsent = async function promptWorkshopLocationConsent() {
    try {
      if (document.getElementById(MODAL_ID)) return;
      const keys = ORDER.filter(key => needs[key]());
      if (!keys.length) return;
      const state = {};
      await Promise.all(keys.map(async key => { state[key] = await detect(key); }));
      if (keys.every(key => state[key] === 'granted')) return;
      openModal(keys, state);
    } catch (_) { lockBackground(false); /* lỗi bất ngờ không được khoá cứng cổng gara */ }
  };
  window.promptWorkshopPermissions = window.promptWorkshopLocationConsent;
})();
