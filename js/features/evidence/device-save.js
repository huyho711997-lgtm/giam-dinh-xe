/* Lưu ảnh về máy ngay khi chụp (tuỳ chọn, mặc định TẮT, nhớ lựa chọn theo thiết bị).
 * Dùng cho camera tích hợp (camera.js) và camera hệ thống (uploads.js). Ảnh lưu là ảnh gốc vừa chụp,
 * chưa đóng dấu ngày giờ/toạ độ (bản đóng dấu vẫn được tải lên hồ sơ như cũ). */
(function (root) {
  const KEY = 'tasco-save-photo-to-device';
  const saved = new WeakSet();     // ảnh đã lưu về máy: không lưu lại khi đi qua nhánh khác
  const queue = [];
  let draining = false;
  let counter = 0;

  function enabled() { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } }
  function setEnabled(on) {
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) { /* bỏ qua */ }
    sync();
    if (typeof triggerToast === 'function') triggerToast(on ? 'Đã bật: ảnh chụp sẽ được lưu về máy.' : 'Đã tắt lưu ảnh về máy.', on ? 'success' : 'info');
  }
  function toggle() { setEnabled(!enabled()); }

  function slug(text, max) {
    return String(text == null ? '' : text).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, max || 40);
  }
  function stamp(ms) {
    const d = new Date(ms || Date.now()), p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  // TASCO_<hồ sơ>_<hạng mục>_<yyyymmdd-hhmmss>_<stt>.jpg  (stt tránh trùng tên khi chụp liên tiếp trong 1 giây)
  function fileName(file, ctx) {
    counter = (counter % 999) + 1;
    const ext = /png/i.test(file && file.type) ? 'png' : /webp/i.test(file && file.type) ? 'webp' : 'jpg';
    const parts = ['TASCO', slug(ctx && ctx.caseLabel, 28), slug(ctx && ctx.itemName, 32), stamp(ctx && ctx.capturedAt || (file && file.lastModified)), String(counter).padStart(2, '0')].filter(Boolean);
    return parts.join('_') + '.' + ext;
  }

  function currentContext(index) {
    let caseLabel = '', itemName = '';
    try {
      const c = typeof localActiveCaseNode !== 'undefined' ? localActiveCaseNode : null;
      caseLabel = (c && (c.bienSoXe || c.bienSo || c.soHoSo || c.idCa)) || '';
      const i = (index != null && typeof localActiveRequestedItems !== 'undefined') ? localActiveRequestedItems[index] : null;
      itemName = (i && i.tenHangMuc) || '';
    } catch (_) { /* bỏ qua */ }
    return { caseLabel, itemName };
  }

  function drain() {
    if (draining) return;
    draining = true;
    const step = () => {
      const job = queue.shift();
      if (!job) { draining = false; return; }
      try {
        const url = URL.createObjectURL(job.file);
        const a = document.createElement('a');
        a.href = url; a.download = job.name; a.rel = 'noopener'; a.style.display = 'none';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 8000);
      } catch (e) { console.warn('Không lưu được ảnh về máy:', e); }
      setTimeout(step, 350);   // giãn cách để trình duyệt không chặn tải nhiều tệp liên tiếp
    };
    step();
  }

  /** Lưu 1 ảnh (File/Blob) về máy nếu tính năng đang bật. Trả về true khi đã xếp hàng lưu. */
  function save(file, ctx) {
    if (!file || !enabled() || saved.has(file)) return false;
    if (typeof Blob !== 'undefined' && !(file instanceof Blob)) return false;
    saved.add(file);
    queue.push({ file, name: fileName(file, ctx || {}) });
    drain();
    return true;
  }
  function saveMany(files, ctx) { let n = 0; Array.from(files || []).forEach(f => { if (save(f, ctx)) n++; }); return n; }

  function sync() {
    const btn = typeof document !== 'undefined' && document.getElementById('btnSaveToDevice');
    if (!btn) return;
    const on = enabled();
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'Đang lưu ảnh về máy khi chụp (bấm để tắt)' : 'Bấm để lưu ảnh về máy khi chụp';
  }

  root.DevicePhotoSave = { enabled, setEnabled, toggle, save, saveMany, sync, fileName, currentContext, slug };
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', sync);
})(typeof window !== 'undefined' ? window : globalThis);
