/* Lưu ảnh về máy (tuỳ chọn, mặc định TẮT, nhớ lựa chọn theo thiết bị). Ảnh được gom và lưu MỘT LẦN khi bấm "Xong".
 * Dùng cho camera tích hợp (camera.js) và camera hệ thống (uploads.js). Ảnh lưu là ảnh gốc vừa chụp,
 * chưa đóng dấu ngày giờ/toạ độ (bản đóng dấu vẫn được tải lên hồ sơ như cũ). */
(function (root) {
  const KEY = 'tasco-save-photo-to-device';
  const saved = new WeakSet();     // ảnh đã lưu về máy: không lưu lại khi đi qua nhánh khác
  let counter = 0;

  function enabled() { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } }
  function setEnabled(on) {
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) { /* bỏ qua */ }
    sync();
    if (typeof triggerToast === 'function') triggerToast(on ? 'Đã bật: khi bấm Xong, ảnh vừa chụp được lưu về máy một lần.' : 'Đã tắt lưu ảnh về máy.', on ? 'success' : 'info');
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

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
  }

  /** Lưu cả đợt ảnh MỘT LẦN: hộp chia sẻ của máy (iPhone: "Lưu ảnh", Android: Thư viện/Drive) → nếu không có thì 1 file ZIP → cuối cùng mới tải từng ảnh. */
  async function saveBatch(entries) {
    if (!entries.length) return 'none';
    const files = entries.map(e => new File([e.file], e.name, { type: e.file.type || 'image/jpeg', lastModified: e.file.lastModified || Date.now() }));
    try {
      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ files, title: 'Ảnh hồ sơ ' + (entries[0].caseLabel || '') });
        return 'share';
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancel';      // người dùng đóng hộp chia sẻ: không làm gì thêm
    }
    try {
      if (typeof JSZip !== 'undefined') {
        const zip = new JSZip();
        files.forEach(f => zip.file(f.name, f));
        const blob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(blob, 'TASCO_' + (slug(entries[0].caseLabel, 28) || 'anh') + '_' + stamp() + '.zip');
        return 'zip';
      }
    } catch (e) { console.warn('Không tạo được ZIP ảnh:', e); }
    for (const f of files) { downloadBlob(f, f.name); await new Promise(r => setTimeout(r, 350)); }
    return 'files';
  }

  const pending = [];   // ảnh chụp chờ lưu (gom đến khi bấm "Xong")
  /** Ghi nhận 1 ảnh vừa chụp để lưu khi bấm "Xong" (nếu tính năng đang bật). */
  function collect(file, ctx) {
    if (!file || !enabled() || saved.has(file)) return false;
    if (typeof Blob !== 'undefined' && !(file instanceof Blob)) return false;
    saved.add(file);
    pending.push({ file, name: fileName(file, ctx || {}), caseLabel: (ctx && ctx.caseLabel) || '' });
    return true;
  }
  /** Lưu toàn bộ ảnh đã gom. Gọi ngay trong lúc xử lý cú bấm "Xong" để trình duyệt cho phép mở hộp chia sẻ. */
  function flush() { return saveBatch(pending.splice(0)); }
  function discard() { pending.length = 0; }
  function pendingCount() { return pending.length; }

  /** Ảnh từ camera hệ thống: lưu 1 lần cho cả lượt chọn. */
  function saveMany(files, ctx) {
    let n = 0; Array.from(files || []).forEach(f => { if (collect(f, ctx)) n++; });
    if (n) flush();
    return n;
  }

  function sync() {
    const btn = typeof document !== 'undefined' && document.getElementById('btnSaveToDevice');
    if (!btn) return;
    const on = enabled();
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'Sẽ lưu ảnh về máy khi bấm Xong (bấm để tắt)' : 'Bấm để lưu ảnh về máy khi bấm Xong';
  }

  root.DevicePhotoSave = { enabled, setEnabled, toggle, collect, flush, discard, pendingCount, saveBatch, saveMany, sync, fileName, currentContext, slug };
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', sync);
})(typeof window !== 'undefined' ? window : globalThis);
