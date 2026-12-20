/* Cổng Garage nhập liệu – giao diện app nhiều màn hình (dựng mới, không phụ thuộc skin cũ).
 *   home      : "Chi tiết giám định" – danh sách công việc + thông tin yêu cầu
 *   documents / overall / damages : "Quy trình giám định" – stepper từng hạng mục
 *   pool      : đối chiếu ảnh hiện trạng do GĐV tải lên
 *   info      : thông tin chi tiết & thời gian
 * Giữ nguyên các id/hook dữ liệu (evidenceRequestCard_i, garageEvidenceInput_i, ...) cho uploads.js/portal.js. */

window.garageScreen = window.garageScreen || 'home';

const GA_GROUPS = {
  documents: {
    title: 'Hồ sơ pháp lý & giấy tờ xe',
    short: 'Giấy tờ xe',
    desc: 'Cà vẹt xe, GPLX, đăng kiểm và giấy chứng nhận bảo hiểm',
    icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>'
  },
  overall: {
    title: 'Hình ảnh tổng thể xe',
    short: 'Ảnh tổng thể',
    desc: 'Ảnh 4 góc chéo, tem đăng kiểm, số khung (VIN) và thông số lốp',
    icon: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'
  },
  damages: {
    title: 'Giám định tổn thất',
    short: 'Tổn thất',
    desc: 'Chọn sửa chữa/thay thế và chụp ảnh minh chứng từng bộ phận',
    icon: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>'
  }
};

function gaIcon(path, size) {
  const s = size || 22;
  return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

const GA_ICONS = {
  back: '<polyline points="15 18 9 12 15 6"/>',
  chevron: '<polyline points="9 18 15 12 9 6"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  images: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7"/><path d="M6.2 7l.8 11.2A2 2 0 0 0 9 20h6a2 2 0 0 0 2-1.8L17.8 7"/>',
  wrench: GA_GROUPS.damages.icon,
  swap: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  car: '<path d="M5 17h14M3 13l2-6a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 6v4H3z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>'
};

function gaGroupKey(item) {
  return getCategoryGroupInfo(item.tenHangMuc, !!item.taoBoiGara).key;
}

function gaGroupIndices(key) {
  const out = [];
  localActiveRequestedItems.forEach((item, index) => { if (gaGroupKey(item) === key) out.push(index); });
  return out;
}

function gaGroupStats(key) {
  const indices = gaGroupIndices(key);
  const done = indices.filter(i => normalizeEvidenceImageUrls(localActiveRequestedItems[i]).length > 0).length;
  return { total: indices.length, done, complete: indices.length > 0 && done === indices.length };
}

function gaStateOf(stats) {
  if (stats.complete) return { cls: 'is-done', text: 'Hoàn thành' };
  if (stats.done > 0) return { cls: 'is-progress', text: 'Đang thực hiện' };
  return { cls: 'is-todo', text: 'Chưa thực hiện' };
}

function gaOverallStats() {
  const total = localActiveRequestedItems.length;
  const done = localActiveRequestedItems.filter(item => normalizeEvidenceImageUrls(item).length > 0).length;
  return { total, done, percent: total ? Math.round(done / total * 100) : 100, complete: total > 0 && done === total };
}

function gaRequesterInfo(node) {
  const requester = node.nguoiTao || {};
  const stamp = typeof formatCaseTimestamp === 'function' ? formatCaseTimestamp(node.createdAt) : { date: '—', time: '' };
  return {
    name: requester.tenHienThi || requester.email || 'Giám định viên',
    when: [stamp.date, stamp.time].filter(Boolean).join(' '),
    caseId: node.idCa || node.id || '—',
    plate: node.bienSo || 'N/A',
    garage: node.tenGara || 'N/A'
  };
}

function gaAppbar(title, opts) {
  const o = opts || {};
  const left = o.back
    ? `<button type="button" class="ga-icon-btn" aria-label="Quay lại" onclick="garageGoto('home')">${gaIcon(GA_ICONS.back, 22)}</button>`
    : '<span class="ga-appbar-spacer"></span>';
  const themeIcon = (typeof currentTheme !== 'undefined' && currentTheme === 'light') ? SVGS.MOON : SVGS.SUN;
  return `<header class="ga-appbar">${left}<h1>${escapeHtmlOutput(title)}</h1>${o.chip ? `<span class="ga-chip">${escapeHtmlOutput(o.chip)}</span>` : ''}<button type="button" class="ga-icon-btn theme-toggle-btn-node" title="Chuyển đổi giao diện Sáng/Tối" aria-label="Chuyển đổi giao diện Sáng/Tối" onclick="toggleTheme()">${themeIcon}</button></header>`;
}

function gaFooter(screen) {
  // Chỉ màn hình chính có thanh dưới; các màn hình chi tiết ẩn đi (dữ liệu vẫn tự động lưu).
  if (screen !== 'home') return '';
  const stats = gaOverallStats();
  return `<footer class="ga-footer"><div class="ga-footer-progress"><span>Đã chụp <strong id="mobileBottomBarProgressCount">${stats.done}/${stats.total}</strong></span><span class="ga-footer-pct" id="mobileBottomBarProgressPercent">${stats.percent}%</span></div><button type="button" id="btnMobileSubmitGarageResponse" class="ga-btn ga-btn-primary">${gaIcon(GA_ICONS.check, 18)}<span>Hoàn thành giám định</span></button></footer>`;
}

/* ---------- Màn hình chính ---------- */
function gaTaskCard(opts) {
  const state = gaStateOf(opts.stats);
  return `<button type="button" class="ga-task" data-ga-task="${opts.key}" onclick="garageGoto('${opts.key}')">
    <span class="ga-task-icon ga-tone-${opts.tone}">${gaIcon(opts.icon, 24)}</span>
    <span class="ga-task-body"><strong>${escapeHtmlOutput(opts.title)}</strong><small>${escapeHtmlOutput(opts.desc)}</small>
      <span class="ga-task-meta"><span class="ga-state ${state.cls}" data-ga-state="${opts.key}">${state.text}</span><em data-ga-count="${opts.key}">${opts.stats.done}/${opts.stats.total} hạng mục</em></span><span class="ga-bar ga-bar-sm"><i data-ga-bar="${opts.key}" style="width:${opts.stats.total ? Math.round(opts.stats.done / opts.stats.total * 100) : 0}%"></i></span></span>
    <span class="ga-task-chev">${gaIcon(GA_ICONS.chevron, 20)}</span></button>`;
}

// Biểu mẫu lấy từ dữ liệu hiện có, không ghi đè hồ sơ khi tải.
/* Nút "Tải xuống toàn bộ hình ảnh": lưu ảnh của hồ sơ vào THƯ VIỆN ẢNH của máy (không tạo ZIP).
 * Web không ghi thẳng vào thư viện được; cách duy nhất là hộp chia sẻ của máy (iPhone: "Lưu ảnh", Android: Thư viện/Google Ảnh).
 * Hộp chia sẻ chỉ mở được ngay trong cú bấm, mà tải ảnh về máy mất thời gian, nên chia 2 bước:
 *   bước 1 (bấm lần 1): tải toàn bộ ảnh về bộ nhớ tạm, hiện tiến độ;  bước 2 (bấm lần 2): mở hộp chia sẻ → Lưu ảnh.
 * Mỗi lần chia sẻ tối đa GA_SHARE_CHUNK ảnh (iOS/Android hay lỗi khi gửi quá nhiều tệp một lúc). */
const GA_SHARE_CHUNK = 20;
const gaGalleryState = { caseId: '', files: [], total: 0, loading: false };

function gaDownloadAllImageCount() {
  try { return (localActiveRequestedItems || []).reduce((sum, item) => sum + normalizeEvidenceImageUrls(item).length, 0); } catch (_) { return 0; }
}
function gaGalleryReady() {
  const id = (typeof localActiveCaseNode !== 'undefined' && localActiveCaseNode && localActiveCaseNode.idCa) || '';
  if (gaGalleryState.caseId !== id) { gaGalleryState.caseId = id; gaGalleryState.files = []; gaGalleryState.total = 0; }
  return gaGalleryState.files.length;
}
function gaGallerySlug(text, max) {
  return String(text == null ? '' : text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, max || 40);
}
function gaGalleryLabels() {
  const n = gaDownloadAllImageCount(), ready = gaGalleryReady();
  if (gaGalleryState.loading) return { label: 'Đang tải ảnh...', hint: 'Vui lòng chờ, không đóng màn hình' };
  if (ready) return { label: `Lưu ${ready} ảnh vào Thư viện`, hint: 'Bấm để mở hộp chia sẻ, rồi chọn "Lưu ảnh" / Thư viện' + (ready > GA_SHARE_CHUNK ? ` (lưu mỗi lượt ${GA_SHARE_CHUNK} ảnh)` : '') };
  if (n) return { label: `Tải xuống toàn bộ hình ảnh (${n})`, hint: `${n} ảnh sẽ được lưu vào Thư viện ảnh của máy` };
  return { label: 'Tải xuống toàn bộ hình ảnh', hint: 'Chưa có ảnh nào để tải' };
}
function gaRenderDownloadAll() {
  const n = gaDownloadAllImageCount(), t = gaGalleryLabels();
  return `<section class="ga-download-all" aria-label="Tải xuống hình ảnh"><button type="button" class="ga-btn ga-btn-ghost ga-btn-block${gaGalleryReady() ? ' is-ready' : ''}" id="gaDownloadAllBtn" ${n || gaGalleryReady() ? '' : 'disabled'} onclick="gaDownloadAllImages(this)">${gaIcon(GA_ICONS.download, 18)}<span id="gaDownloadAllLabel">${t.label}</span></button><small id="gaDownloadAllHint">${t.hint}</small></section>`;
}
function gaPaintDownloadAll(overrideLabel) {
  const t = gaGalleryLabels();
  const label = document.getElementById('gaDownloadAllLabel'), hint = document.getElementById('gaDownloadAllHint'), btn = document.getElementById('gaDownloadAllBtn');
  if (label) label.textContent = overrideLabel || t.label;
  if (hint) hint.textContent = t.hint;
  if (btn) btn.classList.toggle('is-ready', !!gaGalleryReady());
}
function gaGalleryFileName(item, itemIndex, n, plate, blob, url) {
  const m = String(url).split('?')[0].match(/\.(png|jpe?g|webp|heic|heif)$/i);
  const ext = m ? m[1].toLowerCase().replace('jpeg', 'jpg') : (/png/.test(blob.type) ? 'png' : 'jpg');
  return ['TASCO', gaGallerySlug(plate, 14), gaGallerySlug(item.tenHangMuc || ('HangMuc' + (itemIndex + 1)), 30), String(n).padStart(2, '0')].filter(Boolean).join('_') + '.' + ext;
}
/* Máy có mở được hộp chia sẻ ảnh không? iPhone/Android: cần Safari/Chrome; trình duyệt nhúng (Zalo, Facebook, Messenger...) thường không có. */
function gaIsInAppBrowser() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|MicroMessenger/i.test(ua);
}
function gaShareSupport(files) {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const mobile = /iPhone|iPad|iPod|Android/i.test(ua);
  const inapp = gaIsInAppBrowser();
  // Thử thật trước: nhiều trình duyệt nhúng vẫn có navigator.share; chỉ khi không có mới hướng dẫn sang Safari/Chrome.
  const fail = reason => ({ ok: false, mobile, reason: inapp ? 'inapp' : reason });
  if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return fail('noapi');
  try { if (!navigator.canShare({ files: (files || []).slice(0, GA_SHARE_CHUNK) })) return fail('nofiles'); } catch (_) { return fail('nofiles'); }
  return { ok: true, mobile, reason: '' };
}
async function gaCopyPageLink() {
  const url = (typeof location !== 'undefined' && location.href) || '';
  try { await navigator.clipboard.writeText(url); triggerToast('Đã sao chép liên kết. Dán vào Safari/Chrome để mở.', 'success'); }
  catch (_) { triggerToast('Không sao chép được. Hãy bấm ⋯ ở góc trên Zalo → "Mở bằng trình duyệt".', 'warning'); }
}
let gaGalleryThumbUrls = [];
function gaCloseGalleryModal() {
  const m = document.getElementById('gaGalleryModal'); if (m) m.remove();
  gaGalleryThumbUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) { /* bỏ qua */ } }); gaGalleryThumbUrls = [];
}
/* Bảng hướng dẫn bước 2: mode 'share' = nút Lưu vào Thư viện (mở hộp chia sẻ); mode 'manual' = máy không hỗ trợ → lưu từng ảnh bằng cách nhấn giữ */
function gaShowGalleryModal(mode, reason) {
  gaCloseGalleryModal();
  gaGalleryState.manualShown = mode === 'manual';
  const n = gaGalleryState.files.length;
  const wrap = document.createElement('div');
  wrap.id = 'gaGalleryModal'; wrap.className = 'ga-gal-modal'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
  let body;
  if (mode === 'share') {
    body = `<h3>Đã tải xong ${n} ảnh</h3><p>Bấm nút bên dưới, rồi trong bảng hiện ra chọn <b>"Lưu ${n} ảnh"</b> (iPhone) hoặc <b>Thư viện / Google Ảnh</b> (Android).</p>
      <button type="button" class="ga-btn ga-btn-block is-ready" onclick="gaGalleryModalSave()">${gaIcon(GA_ICONS.download, 18)}<span>Lưu ${n} ảnh vào Thư viện</span></button>`;
  } else {
    const why = reason === 'inapp' ? 'Bạn đang mở app trong Zalo/Facebook..., nơi không cho lưu hàng loạt. Cách nhanh nhất: bấm <b>⋯ ở góc trên → "Mở bằng trình duyệt"</b> (Safari/Chrome) rồi bấm tải lại, hoặc sao chép liên kết bên dưới và dán vào Safari/Chrome.' : 'Trình duyệt này không hỗ trợ lưu hàng loạt vào Thư viện. Hãy dùng <b>Safari</b> (iPhone) hoặc <b>Chrome</b> (Android), hoặc lưu từng ảnh bên dưới.';
    const thumbs = gaGalleryState.files.slice(0, 60).map(f => { const u = URL.createObjectURL(f); gaGalleryThumbUrls.push(u); return `<img src="${u}" alt="${escapeHtmlOutput(f.name)}">`; }).join('');
    body = `<h3>Chưa lưu hàng loạt được</h3><p>${why}</p><p>Cách lưu từng ảnh: <b>nhấn giữ ảnh</b> → chọn <b>"Thêm vào Ảnh"</b> / <b>"Lưu ảnh"</b>.</p>${reason === 'inapp' ? '<button type="button" class="ga-btn ga-btn-block is-ready" onclick="gaCopyPageLink()"><span>Sao chép liên kết để mở bằng Safari/Chrome</span></button>' : ''}<div class="ga-gal-grid">${thumbs}</div>`;
  }
  wrap.innerHTML = `<div class="ga-gal-card">${body}<button type="button" class="ga-btn ga-btn-ghost ga-btn-block ga-gal-close" onclick="gaCloseGalleryModal()">Đóng</button></div>`;
  document.body.appendChild(wrap);
}
async function gaGalleryModalSave() {
  gaGalleryState.manualShown = false;
  await gaDownloadAllImages(null);                          // chạy ngay trong cú bấm => hộp chia sẻ mở được
  if (gaGalleryState.manualShown) return;                   // chia sẻ lỗi → đã chuyển sang bảng lưu thủ công, giữ nguyên bảng đó
  if (!gaGalleryState.files.length) gaCloseGalleryModal();
  else { const b = document.querySelector('#gaGalleryModal .ga-btn.is-ready span'); if (b) b.textContent = `Lưu tiếp ${gaGalleryState.files.length} ảnh còn lại`; }
}
/* Bước 1: tải toàn bộ ảnh về bộ nhớ tạm (4 ảnh song song) */
async function gaFetchCaseImages() {
  const plate = (typeof localActiveCaseNode !== 'undefined' && localActiveCaseNode && (localActiveCaseNode.bienSo || localActiveCaseNode.idCa)) || '';
  const jobs = [];
  (localActiveRequestedItems || []).forEach((item, idx) => normalizeEvidenceImageUrls(item).forEach((url, k) => jobs.push({ item, idx, url, n: k + 1 })));
  const out = new Array(jobs.length); let done = 0, cursor = 0, failed = 0;
  const worker = async () => {
    while (cursor < jobs.length) {
      const my = cursor++, job = jobs[my];
      try {
        const res = await fetch(job.url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        const name = gaGalleryFileName(job.item, job.idx, job.n, plate, blob, job.url);
        out[my] = new File([blob], name, { type: blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg', lastModified: Date.now() });
      } catch (e) { failed++; console.warn('Không tải được ảnh', job.url, e); }
      done++; gaPaintDownloadAll(`Đang tải ảnh ${done}/${jobs.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
  return { files: out.filter(Boolean), failed };
}
/* Máy không có hộp chia sẻ ảnh (thường là máy tính): tải từng ảnh về thư mục Tải xuống */
async function gaDownloadFilesIndividually(files) {
  for (const f of files) {
    const url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = f.name; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    await new Promise(r => setTimeout(r, 350));
  }
}
async function gaDownloadAllImages(btn) {
  if (gaGalleryState.loading) return;
  if (!gaGalleryReady()) {
    // ---- Bước 1: tải ảnh ----
    if (!gaDownloadAllImageCount()) { triggerToast('Chưa có ảnh nào để tải!', 'warning'); return; }
    gaGalleryState.loading = true; if (btn) btn.disabled = true; gaPaintDownloadAll();
    let result;
    try { result = await gaFetchCaseImages(); }
    finally { gaGalleryState.loading = false; if (btn) btn.disabled = false; }
    if (!result.files.length) { triggerToast('Không tải được ảnh nào, vui lòng kiểm tra mạng và thử lại.', 'error'); gaPaintDownloadAll(); return; }
    if (result.failed) triggerToast(`Có ${result.failed} ảnh chưa tải được, các ảnh còn lại đã sẵn sàng.`, 'warning');
    gaGalleryState.files = result.files; gaGalleryState.total = result.files.length;
    const support = gaShareSupport(result.files);
    if (!support.ok && !support.mobile) {      // máy tính: không có thư viện ảnh để lưu → tải từng ảnh về thư mục Tải xuống
      const files = gaGalleryState.files; gaGalleryState.files = [];
      await gaDownloadFilesIndividually(files); gaPaintDownloadAll();
      triggerToast(`Đã tải ${files.length} ảnh về máy.`, 'success'); return;
    }
    gaPaintDownloadAll();
    if (support.ok) gaShowGalleryModal('share');
    else { gaShowGalleryModal('manual', support.reason); gaGalleryState.files = []; gaPaintDownloadAll(); }
    return;
  }
  // ---- Bước 2: mở hộp chia sẻ (phải gọi ngay trong cú bấm) ----
  const chunk = gaGalleryState.files.slice(0, GA_SHARE_CHUNK);
  try {
    await navigator.share({ files: chunk });
    gaGalleryState.files = gaGalleryState.files.slice(chunk.length);
    if (gaGalleryState.files.length) triggerToast(`Đã lưu ${chunk.length} ảnh, còn ${gaGalleryState.files.length} ảnh. Bấm tiếp để lưu nốt.`, 'info');
    else triggerToast('Đã lưu toàn bộ ảnh vào Thư viện.', 'success');
  } catch (e) {
    // AbortError = người dùng đóng hộp chia sẻ: giữ nguyên ảnh đã tải để bấm lại
    if (!(e && e.name === 'AbortError')) {
      // Máy báo hỗ trợ nhưng chia sẻ thất bại (hay gặp trong Zalo/Facebook): chuyển sang hướng dẫn lưu thủ công
      console.warn('Chia sẻ ảnh lỗi:', e);
      gaShowGalleryModal('manual', gaIsInAppBrowser() ? 'inapp' : 'sharefail');
      gaGalleryState.files = [];
    }
  }
  gaPaintDownloadAll();
}

function gaRenderDocuments() {
  const icon = '<path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/>';
  const row = (kind, title, description) => `<button type="button" class="ga-document-row" data-ga-document="${kind}" onclick="gaDownloadDocument('${kind}', this)"><span class="ga-document-icon">${gaIcon(GA_ICONS.note, 20)}</span><span class="ga-document-copy"><strong>${title}</strong><small>${description}</small></span><span class="ga-document-type">DOCX</span><span class="ga-document-download" aria-hidden="true">${gaIcon(icon, 19)}</span></button>`;
  return `<section class="ga-documents" aria-labelledby="gaDocumentsTitle"><div class="ga-documents-head"><div><h2 id="gaDocumentsTitle">Tài liệu hồ sơ</h2><p>Tải biểu mẫu từ thông tin hiện có.</p></div></div><div class="ga-document-list">${row('notice', 'Thông báo tai nạn', 'Yêu cầu bồi thường')}${row('report', 'Biên bản giám định', 'Xác định thiệt hại')}</div><p class="ga-documents-status" id="gaDocumentsStatus" role="status" aria-live="polite"></p></section>`;
}
async function gaDownloadDocument(kind, button) {
  if (button?.disabled) return;
  const status = document.getElementById('gaDocumentsStatus');
  const node = typeof localActiveCaseNode !== 'undefined' ? localActiveCaseNode : null;
  const api = kind === 'notice' ? window.AccidentNotice : kind === 'report' ? window.DamageReport : null;
  if (!api || !node) {
    if (status) status.textContent = 'Không thể tải biểu mẫu. Vui lòng tải lại trang và thử lại.';
    return;
  }
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
  if (status) status.textContent = 'Đang chuẩn bị tệp…';
  try {
    const data = kind === 'notice' ? api.buildData(node) : api.buildData(node, localActiveRequestedItems.filter(item => getCategoryGroupInfo(item.tenHangMuc, !!item.taoBoiGara, item).key === 'damages'));
    const blob = kind === 'notice' ? await api.buildNoticeBlob(data) : await api.buildReportBlob(data);
    const plate = String(data.plate || node.bienSo || 'xe').replace(/[^\w-]+/g, '') || 'xe';
    const filename = (kind === 'notice' ? 'Thong-bao-tai-nan-' : 'Bien-ban-giam-dinh-') + plate + '.docx';
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (status) status.textContent = 'Đã chuẩn bị ' + filename + '. Hãy kiểm tra lại thông tin trong biểu mẫu.';
  } catch (error) {
    if (status) status.textContent = 'Không tải được biểu mẫu. Vui lòng thử lại.';
    if (typeof triggerToast === 'function') triggerToast('Không tải được biểu mẫu: ' + (error.message || error), 'warning');
  } finally {
    if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
  }
}

function gaRenderHome(node) {
  const info = gaRequesterInfo(node);
  const overall = gaOverallStats();
  const tones = { documents: 'blue', overall: 'green', damages: 'amber' };
  const taskCards = ['documents', 'overall', 'damages'].map(key => {
    const stats = gaGroupStats(key);
    if (!stats.total && key !== 'damages') return '';
    return gaTaskCard({ key, tone: tones[key], icon: GA_GROUPS[key].icon, title: GA_GROUPS[key].title, desc: GA_GROUPS[key].desc, stats });
  }).join('');
  const poolCard = localActiveImageStack.length
    ? `<button type="button" class="ga-task" data-ga-task="pool" onclick="garageGoto('pool')"><span class="ga-task-icon ga-tone-violet">${gaIcon(GA_ICONS.images, 24)}</span><span class="ga-task-body"><strong>Đối chiếu ảnh hiện trạng</strong><small>Ảnh tổn thất do giám định viên tải lên lúc lập hồ sơ</small><span class="ga-task-meta"><em>${localActiveImageStack.length} ảnh</em></span></span><span class="ga-task-chev">${gaIcon(GA_ICONS.chevron, 20)}</span></button>`
    : '';
  const rows = `<div class="ga-rows">
    <button type="button" class="ga-row" onclick="garageGoto('info')"><span class="ga-row-icon">${gaIcon(GA_ICONS.info, 20)}</span><span>Thông tin chi tiết</span><span class="ga-task-chev">${gaIcon(GA_ICONS.chevron, 18)}</span></button>
    <button type="button" class="ga-row" onclick="garageGoto('info')"><span class="ga-row-icon">${gaIcon(GA_ICONS.clock, 20)}</span><span>Thời gian và ghi chú</span><span class="ga-task-chev">${gaIcon(GA_ICONS.chevron, 18)}</span></button>
  </div>`;
  return `${gaAppbar('Chi tiết giám định', { chip: 'Tại xưởng' })}
    <main class="ga-scroll"><h2 class="ga-h2">Các công việc cần thực hiện</h2>
      <section class="ga-hero" aria-label="Thông tin hồ sơ">
        <span class="ga-hero-eyebrow">Số hồ sơ</span>
        <strong class="ga-hero-id">${escapeHtmlOutput(info.caseId)}</strong>
        <div class="ga-hero-meta"><span>${gaIcon(GA_ICONS.car, 15)}${escapeHtmlOutput(info.plate)}</span><span>${gaIcon(GA_ICONS.pin, 15)}${escapeHtmlOutput(info.garage)}</span></div>
        <div class="ga-hero-req"><span class="ga-avatar">${gaIcon(GA_ICONS.user, 16)}</span><div><b>${escapeHtmlOutput(info.name)}</b><small>Yêu cầu lúc ${escapeHtmlOutput(info.when)}</small></div></div>
      </section>
      <div class="ga-tasks">${poolCard}${taskCards}</div>${gaRenderDownloadAll()}${gaRenderDocuments()}${rows}</main>${gaFooter('home')}`;
}

/* ---------- Stepper từng hạng mục ---------- */
const GA_DAMAGE_TYPES = ['Trầy xước', 'Móp méo', 'Bể / Vỡ', 'Cong vênh', 'Rách', 'Bong tróc'];

window.gaDamageOpen = window.gaDamageOpen || {};
window.gaGalleryOpen = window.gaGalleryOpen || {};

// Chạm vào hạng mục đã có ảnh để mở/thu gọn toàn bộ ảnh của hạng mục đó.
function gaToggleGallery(index) {
  const card = document.getElementById(`evidenceRequestCard_${index}`);
  if (!card || !card.classList.contains('is-complete')) return;
  window.gaGalleryOpen[index] = !window.gaGalleryOpen[index];
  card.classList.toggle('is-gallery-open', window.gaGalleryOpen[index]);
}
const GA_PLAN_LABEL = { sua_chua: 'Sửa chữa', thay_the: 'Thay thế' };

function gaTogglePlanPanel(index) {
  window.gaDamageOpen[index] = !window.gaDamageOpen[index];
  gaRefreshDamageControls(index);
}

function gaPlanEyebrow(item, index) {
  const label = GA_PLAN_LABEL[item.phuongAnDeXuat];
  return `<span id="gaPlanEyebrow_${index}" class="ga-plan-eyebrow${label ? ' is-set is-' + item.phuongAnDeXuat : ''}">${label ? gaIcon(item.phuongAnDeXuat === 'thay_the' ? GA_ICONS.swap : GA_ICONS.wrench, 12) : ''}${label || 'Chưa chọn phương án'}</span>`;
}

function gaPlanButton(item, index) {
  const open = !!window.gaDamageOpen[index];
  const label = GA_PLAN_LABEL[item.phuongAnDeXuat];
  return `<button type="button" id="gaPlanBtn_${index}" class="ga-btn ga-btn-ghost ga-btn-sm ga-plan-btn${open ? ' is-open' : ''}${label ? ' is-set' : ''}" aria-expanded="${open}" onclick="gaTogglePlanPanel(${index})">${gaIcon(item.phuongAnDeXuat === 'thay_the' ? GA_ICONS.swap : GA_ICONS.wrench, 17)}<span>${label || 'Phương án'}</span><svg class="ga-plan-chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg></button>`;
}

function gaDamageControls(item, index) {
  const selected = String(item.mucDoHuHong || '').split(',').map(t => t.trim()).filter(Boolean);
  const open = !!window.gaDamageOpen[index];
  const planCard = (key, icon, title) => `<button type="button" class="workshop-plan-button ga-plan-card" aria-pressed="${item.phuongAnDeXuat === key}" onclick="setProposedAction(${index}, '${key}')">${gaIcon(icon, 16)}<span>${title}</span></button>`;
  const types = GA_DAMAGE_TYPES.map(type => {
    const on = selected.includes(type);
    return `<button type="button" class="ga-pill" aria-pressed="${on}" onclick="toggleDamageSeverityTag(${index}, '${type}')">${on ? gaIcon(GA_ICONS.check, 13) : ''}${type}</button>`;
  }).join('');
  return `<div class="ga-damage${open ? ' is-open' : ''}">
    <div class="ga-panel">
      <span class="ga-label">Phương án đề xuất</span>
      <div class="ga-plan-cards">${planCard('sua_chua', GA_ICONS.wrench, 'Sửa chữa')}${planCard('thay_the', GA_ICONS.swap, 'Thay thế')}</div>
      <span class="ga-label">Loại tổn thất <em>· chọn 1</em></span>
      <div class="ga-pills">${types}</div>
    </div>
  </div>`;
}

// Cập nhật tại chỗ nhãn phương án, nút Phương án và khối mở rộng của một hạng mục (không vẽ lại cả trang).
function gaRefreshDamageControls(index) {
  const item = localActiveRequestedItems[index];
  const card = document.getElementById(`evidenceRequestCard_${index}`);
  const holder = card && card.querySelector('.ga-damage');
  if (!item || !holder) return false;
  // Chỉ chỉnh thuộc tính của đúng phần tử vừa thao tác để transition chạy và các phần khác không bị vẽ lại.
  const open = !!window.gaDamageOpen[index];
  holder.classList.toggle('is-open', open);
  const plan = item.phuongAnDeXuat;
  holder.querySelectorAll('.ga-plan-card').forEach((btn, i) => btn.setAttribute('aria-pressed', String(plan === (i === 0 ? 'sua_chua' : 'thay_the'))));
  const selected = String(item.mucDoHuHong || '').split(',').map(t => t.trim()).filter(Boolean);
  holder.querySelectorAll('.ga-pill').forEach((pill, i) => {
    const on = selected.includes(GA_DAMAGE_TYPES[i]);
    if (pill.getAttribute('aria-pressed') === String(on)) return;
    pill.setAttribute('aria-pressed', String(on));
    const icon = pill.querySelector('svg');
    if (on && !icon) pill.insertAdjacentHTML('afterbegin', gaIcon(GA_ICONS.check, 13));
    else if (!on && icon) icon.remove();
  });
  const label = GA_PLAN_LABEL[plan];
  const planIcon = gaIcon(plan === 'thay_the' ? GA_ICONS.swap : GA_ICONS.wrench, 12);
  const eyebrow = document.getElementById(`gaPlanEyebrow_${index}`);
  if (eyebrow) {
    eyebrow.className = `ga-plan-eyebrow${label ? ' is-set is-' + plan : ''}`;
    eyebrow.innerHTML = `${label ? planIcon : ''}${label || 'Chưa chọn phương án'}`;
  }
  const btn = document.getElementById(`gaPlanBtn_${index}`);
  if (btn) {
    btn.classList.toggle('is-open', open);
    btn.classList.toggle('is-set', !!label);
    btn.setAttribute('aria-expanded', String(open));
    const text = btn.querySelector('span');
    if (text) text.textContent = label || 'Phương án';
    const lead = btn.querySelector('svg:not(.ga-plan-chev)');
    if (lead) lead.outerHTML = gaIcon(plan === 'thay_the' ? GA_ICONS.swap : GA_ICONS.wrench, 17);
  }
  return true;
}

// TASK-050: hướng dẫn chụp cho hạng mục GPLX mẫu mới (VNeID/VNeTraffic có điểm). Hạng mục cũ "Giấy phép lái xe (2 mặt)" không đổi.
function gaItemGuide(name) {
  const n = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  if (/(gplx|giay phep lai xe|bang lai)/.test(n) && /(vneid|vne ?traffic|diem)/.test(n))
    return 'Chụp màn hình GPLX trên ứng dụng VNeID hoặc VNeTraffic, thấy rõ số GPLX, hạng, hạn và số điểm còn lại. Có thẻ GPLX thì chụp thêm 2 mặt.';
  return '';
}
function gaStep(item, index, number, isLast, isDamage) {
  const urls = normalizeEvidenceImageUrls(item);
  const done = urls.length > 0;
  const canDelete = true; // nút luôn có trong DOM, CSS ẩn khi hạng mục đã có ảnh (cập nhật tức thời khi xóa/chụp ảnh)
  const title = escapeHtmlOutput(item.tenHangMuc || `Hạng mục ${index + 1}`);
  return `<li class="ga-step${done ? ' is-done' : ''}">
    <span class="ga-step-rail"><span class="ga-step-dot">${done ? gaIcon(GA_ICONS.check, 16) : number}</span>${isLast ? '' : '<span class="ga-step-line"></span>'}</span>
    <article id="evidenceRequestCard_${index}" class="evidence-request-card ga-step-card${done ? ' is-complete' : ''}${done && window.gaGalleryOpen[index] ? ' is-gallery-open' : ''}">
      <header class="ga-step-head" onclick="gaToggleGallery(${index})"><div>${isDamage ? gaPlanEyebrow(item, index) : ''}<h3>${title}</h3>${item.taoBoiGara ? '<small>Garage tự thêm</small>' : ''}${gaItemGuide(item.tenHangMuc) ? `<p class="ga-step-guide">${escapeHtmlOutput(gaItemGuide(item.tenHangMuc))}</p>` : ''}</div>
        <span id="evidenceStatus_${index}" class="evidence-request-status badge-status ga-state ${done ? 'is-done completed' : 'is-todo pending'}">${done ? `${urls.length} ảnh` : 'Chưa chụp'}</span>
        <svg class="ga-step-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
        ${canDelete ? `<button type="button" class="ga-icon-btn ga-del" aria-label="Xóa hạng mục" onclick="triggerRemoveGarageCustomItem(${index})">${gaIcon(GA_ICONS.trash, 17)}</button>` : ''}</header>
      <input id="garageEvidenceInput_${index}" class="garage-evidence-input" data-request-index="${index}" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden />
      <div class="ga-step-actions">
        <button type="button" class="ga-btn ga-btn-primary ga-btn-sm" onclick="openMobileCameraForEvidence(${index})">${gaIcon(GA_ICONS.camera, 17)}<span id="gaCamLabel_${index}">${done ? 'Chụp thêm' : 'Chụp ảnh'}</span></button>
        ${isDamage ? gaPlanButton(item, index) : `<button type="button" class="ga-btn ga-btn-ghost ga-btn-sm" onclick="triggerUploadFromGallery(${index})">${gaIcon(GA_ICONS.upload, 17)}<span>Tải từ máy</span></button>`}
      </div>
      ${isDamage ? gaDamageControls(item, index) : ''}
      <div id="evidenceGalleryContainer_${index}" class="evidence-existing-wrap ga-gallery" style="${done ? '' : 'display:none;'}">
        <div class="ga-gallery-title"><span>Ảnh đã lưu</span><span id="evidenceCount_${index}">${urls.length} ảnh</span></div>
        <div id="garageEvidencePreview_${index}" class="evidence-preview-grid ga-thumbs">${renderEvidenceGalleryMarkup(item, index)}</div>
      </div>
    </article></li>`;
}

function gaToggleAddItem(open) {
  const wrap = document.getElementById('gaAddWrap');
  if (!wrap) return;
  const show = typeof open === 'boolean' ? open : !wrap.classList.contains('is-open');
  wrap.classList.toggle('is-open', show);
  const input = document.getElementById('txtGarageNewItemName');
  if (show && input) setTimeout(() => input.focus(), 50);
}

// Gợi ý tên bộ phận: danh mục mẫu + các tên gara đã từng thêm trên máy này (lưu localStorage, lỗi thì bỏ qua).
const GA_PART_DEFAULTS = ['Vè trước trái', 'Vè trước phải', 'Vè sau trái', 'Vè sau phải', 'Cản trước', 'Cản sau', 'Đèn pha trái', 'Đèn pha phải', 'Đèn hậu trái', 'Đèn hậu phải', 'Gương chiếu hậu trái', 'Gương chiếu hậu phải', 'Cánh cửa trước trái', 'Cánh cửa trước phải', 'Cánh cửa sau trái', 'Cánh cửa sau phải', 'Mui xe', 'Nắp capo', 'Cốp sau', 'Kính chắn gió trước', 'Kính hậu', 'Ba đờ sốc trước', 'Ba đờ sốc sau', 'Lazang', 'Lốp xe', 'Ốp hông trái', 'Ốp hông phải', 'Lưới tản nhiệt', 'Két nước', 'Trụ A', 'Trụ B', 'Trụ C'];
const GA_PART_KEY = 'gaPartNameHistory';
function gaFold(text) { return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim(); }
function gaPartHistory() {
  try { const list = JSON.parse(localStorage.getItem(GA_PART_KEY) || '[]'); return Array.isArray(list) ? list.filter(x => typeof x === 'string') : []; } catch (_) { return []; }
}
function gaRememberPart(name) {
  const clean = String(name || '').trim();
  if (!clean || clean.length > 60) return;
  try {
    const list = gaPartHistory().filter(x => gaFold(x) !== gaFold(clean));
    list.unshift(clean);
    localStorage.setItem(GA_PART_KEY, JSON.stringify(list.slice(0, 80)));
  } catch (_) { /* không lưu được thì thôi, không ảnh hưởng thêm hạng mục */ }
}
function gaPartSuggestions(query) {
  const key = gaFold(query);
  if (!key) return [];
  const existing = new Set((window.localActiveRequestedItems || localActiveRequestedItems || []).map(item => gaFold(item && item.tenHangMuc)));
  const seen = new Set(), out = [];
  [...gaPartHistory(), ...GA_PART_DEFAULTS].forEach(name => {
    const f = gaFold(name);
    if (seen.has(f) || existing.has(f) || !f.includes(key)) return;
    seen.add(f); out.push(name);
  });
  return out.sort((a, b) => (gaFold(a).startsWith(key) ? 0 : 1) - (gaFold(b).startsWith(key) ? 0 : 1)).slice(0, 6);
}
function gaOnPartInput(input) {
  const box = document.getElementById('gaSuggest');
  if (!box || !input) return;
  const list = gaPartSuggestions(input.value);
  box.hidden = !list.length;
  box.innerHTML = list.map(name => `<button type="button" class="ga-suggest-item" data-name="${escapeAttributeData(name)}" onclick="gaQuickAddItem(this.dataset.name)">${escapeHtmlOutput(name)}</button>`).join('');
}
function gaSubmitNewItem() {
  const input = document.getElementById('txtGarageNewItemName');
  const name = input ? input.value.trim() : '';
  triggerAddNewGarageItemFromPortal();
  gaRememberPart(name);
}
function gaQuickAddItem(name) {
  const input = document.getElementById('txtGarageNewItemName');
  if (!input) return;
  input.value = name;
  gaSubmitNewItem();
}

function gaAddItemBox(isEmpty) {
  return `<section class="ga-add${isEmpty ? ' is-open is-empty' : ''}" id="gaAddWrap" aria-label="Thêm hạng mục giám định">
    ${isEmpty ? '' : `<button type="button" class="ga-add-toggle" onclick="gaToggleAddItem()">${gaIcon(GA_ICONS.plus, 18)}<span>Thêm hạng mục giám định</span></button>`}
    <div class="ga-add-form">
      <div class="ga-add-row"><input id="txtGarageNewItemName" class="ga-input" type="text" enterkeyhint="done" autocomplete="off" aria-label="Tên bộ phận" placeholder="Nhập tên bộ phận..." oninput="gaOnPartInput(this)" onkeydown="if(event.key==='Enter'){event.preventDefault();gaSubmitNewItem();}">
        <button type="button" class="ga-btn ga-btn-primary ga-btn-sm" onclick="gaSubmitNewItem()">${gaIcon(GA_ICONS.plus, 17)}<span>Thêm</span></button></div>
      <div class="ga-suggest" id="gaSuggest" hidden></div>
    </div></section>`;
}

function gaRenderTask(key) {
  const group = GA_GROUPS[key];
  const indices = gaGroupIndices(key);
  const stats = gaGroupStats(key);
  const steps = indices.map((idx, n) => gaStep(localActiveRequestedItems[idx], idx, n + 1, n === indices.length - 1, key === 'damages')).join('');
  const empty = indices.length || key === 'damages' ? '' : '<p class="ga-empty">Chưa có hạng mục nào trong nhóm này.</p>';
  return `${gaAppbar('Quy trình giám định', { back: true })}
    <main class="ga-scroll"><section class="ga-card ga-task-head"><span class="ga-task-icon ga-tone-${key === 'documents' ? 'blue' : key === 'overall' ? 'green' : 'amber'}">${gaIcon(group.icon, 20)}</span><div><strong>${group.title}</strong><small id="gaTaskCount">${stats.done}/${stats.total} hạng mục đã chụp</small></div></section>
      ${steps ? `<ol class="ga-steps">${steps}</ol>` : ''}${empty}${key === 'damages' ? gaAddItemBox(!indices.length) : ''}</main>${gaFooter(key)}`;
}

/* ---------- Bể ảnh & thông tin ---------- */
function gaRenderPool() {
  let body;
  if (localActiveRequestedItems.length > 0) {
    body = `<div class="ga-pool">${localActiveImageStack.map((item, index) => {
      const mapped = [];
      localActiveRequestedItems.forEach((req, reqIdx) => { if (normalizeEvidenceImageUrls(req).includes(item.linkAnh)) mapped.push(req.tenHangMuc || `Hạng mục ${reqIdx + 1}`); });
      return `<figure class="ga-pool-item"><img src="${escapeAttributeData(item.linkAnh)}" alt="Ảnh ${index + 1}" loading="lazy" onclick="openLightbox(localActiveImageStack.map(x => x.linkAnh), ${index})"><figcaption>Ảnh ${index + 1}<span id="imageMapLabel_${index}" class="${mapped.length ? 'is-mapped' : ''}">${mapped.length ? escapeHtmlOutput(mapped.join(', ')) : 'Chưa gán'}</span></figcaption></figure>`;
    }).join('')}</div>`;
  } else {
    body = localActiveImageStack.map((item, index) => `<article class="ga-card ga-frame"><img src="${escapeAttributeData(item.linkAnh)}" alt="Ảnh hiện trạng ${index + 1}" loading="lazy" onclick="openLightbox(localActiveImageStack.map(x => x.linkAnh), ${index})"><div><span class="ga-label">Ảnh hiện trạng ${String(index + 1).padStart(2, '0')} · Tên bộ phận và phương án khắc phục</span><textarea class="garage-quote-textarea-node ga-input ga-textarea" data-index-token="${index}" rows="3" placeholder="Nhập tên bộ phận, phương án khắc phục...">${escapeHtmlOutput(item.hangMucBaoGia || '')}</textarea></div></article>`).join('');
  }
  return `${gaAppbar('Đối chiếu ảnh hiện trạng', { back: true })}<main class="ga-scroll"><p class="ga-lead">Kho ảnh hiện trạng do giám định viên tải lên. Đối chiếu với các hạng mục khi chụp tại xưởng.</p>${body}</main>${gaFooter('pool')}`;
}

/* Thông tin OCR từ giấy tờ (đăng kiểm, GPLX): hiển thị tách thẻ, gara/giám định viên chỉnh tay được.
   Dữ liệu = OCR (thongTinGiayTo.truong) bị chỉnh tay (thongTinTaiNan) đè lên — cùng nguồn với Thông báo tai nạn, nên sửa ở đây là sửa ở đó. */
const GA_OCR_CARDS = [
  {id: 'dangkiem', title: 'Đăng kiểm', hint: 'Sổ/tem đăng kiểm', icon: 'check', tone: 'green', fields: [['dkSo', 'Số đăng kiểm'], ['dkFrom', 'Ngày kiểm định'], ['dkTo', 'Hạn kiểm định']]},
  {id: 'gplx', title: 'Giấy phép lái xe', hint: 'GPLX', icon: 'user', tone: 'blue', fields: [['driver', 'Họ tên'], ['gplxSo', 'Số GPLX'], ['gplxHang', 'Hạng'], ['gplxFrom', 'Có hiệu lực từ'], ['gplxTo', 'Có giá trị đến']]}
];
function gaOcrValues(node) {
  const api = window.AccidentNotice, data = api && api.buildData ? api.buildData(node || {}) : {}, ai = node?.thongTinGiayTo?.truong || {}, manual = new Set(api && api.manualKeys ? api.manualKeys(node || {}) : []);
  return {data, ai, manual};
}
function gaOcrCardState(card, values) {
  const fromAi = card.fields.some(([key]) => values.ai[key] && !values.manual.has(key)), edited = card.fields.some(([key]) => values.manual.has(key));
  return edited ? {cls: 'is-edited', text: 'Đã chỉnh tay'} : fromAi ? {cls: 'is-ai', text: 'AI đã đọc'} : {cls: 'is-empty', text: 'Chưa có dữ liệu'};
}
function gaRenderOcrCards(node) {
  const values = gaOcrValues(node), reading = !!node?.thongTinGiayTo === false;
  return GA_OCR_CARDS.map(card => {
    const state = gaOcrCardState(card, values);
    const inputs = card.fields.map(([key, label]) => `<div class="ga-field ga-ocr-field"><label class="ga-label" for="gaOcr_${key}">${label}${values.ai[key] && !values.manual.has(key) ? '<i class="ga-ocr-ai" title="AI đọc từ giấy tờ">AI</i>' : ''}</label><div class="ga-ocr-input-wrap"><input id="gaOcr_${key}" class="ga-input" type="text" data-ga-ocr="${key}" value="${escapeAttributeData(values.data[key] || '')}" placeholder="${/From|To$|Hang$/.test(key) ? (key === 'gplxHang' ? 'VD: B2' : 'dd/mm/yyyy') : 'Chưa có'}" autocomplete="off" oninput="gaOcrDirty(this)"><button type="button" class="ga-ocr-clear" aria-label="Xóa ${label}" title="Xóa ${label}" onclick="gaOcrClear(this)"${values.data[key] ? '' : ' hidden'}><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div></div>`).join('');
    return `<section class="ga-card ga-ocr-card" data-ga-ocr-card="${card.id}"><header class="ga-ocr-head"><span class="ga-task-icon ga-tone-${card.tone}">${gaIcon(GA_ICONS[card.icon] || GA_ICONS.info, 18)}</span><div><strong>${card.title}</strong><small>${reading && state.cls === 'is-empty' ? 'Đang chờ AI đọc ' + card.hint.toLowerCase() + '…' : 'Thông tin đọc từ ' + card.hint.toLowerCase()}</small></div><span class="ga-ocr-state ${state.cls}" data-ga-ocr-state>${state.text}</span></header><div class="ga-ocr-grid">${inputs}</div><div class="ga-ocr-foot"><small>Kiểm tra và sửa nếu AI đọc chưa đúng.</small><button type="button" class="ga-btn ga-btn-primary ga-btn-sm" data-ga-ocr-save onclick="gaSaveOcrCard('${card.id}')" disabled>Lưu thay đổi</button></div></section>`;
  }).join('');
}
function gaOcrUpdateClear(input) {
  const button = input?.parentElement?.querySelector('.ga-ocr-clear');
  if (button) button.hidden = !input.value;
}
function gaOcrClear(button) {
  const input = button.closest('.ga-ocr-input-wrap')?.querySelector('[data-ga-ocr]');
  if (!input) return;
  input.value = '';
  input.focus();
  input.dispatchEvent(new Event('input', {bubbles: true}));
}
function gaOcrDirty(input) {
  gaOcrUpdateClear(input);
  input.dataset.dirty = '1';
  const card = input.closest('[data-ga-ocr-card]'), button = card && card.querySelector('[data-ga-ocr-save]');
  if (button) button.disabled = false;
}
// Làm mới giá trị khi AI vừa đọc xong (dữ liệu Firebase đổi), không đụng vào ô đang gõ hoặc đã sửa dở.
function gaSyncOcrCards() {
  const node = window.localActiveCaseNode || (typeof localActiveCaseNode !== 'undefined' ? localActiveCaseNode : null);
  if (!node || !document.querySelector('[data-ga-ocr-card]')) return;
  const values = gaOcrValues(node);
  GA_OCR_CARDS.forEach(card => {
    const box = document.querySelector(`[data-ga-ocr-card="${card.id}"]`); if (!box) return;
    card.fields.forEach(([key]) => {
      const input = box.querySelector(`[data-ga-ocr="${key}"]`);
      if (input && input !== document.activeElement && input.dataset.dirty !== '1') input.value = values.data[key] || '';
      if (input) gaOcrUpdateClear(input);
    });
    const state = gaOcrCardState(card, values), chip = box.querySelector('[data-ga-ocr-state]');
    if (chip) { chip.className = `ga-ocr-state ${state.cls}`; chip.textContent = state.text; }
  });
}
async function gaSaveOcrCard(id) {
  const card = GA_OCR_CARDS.find(item => item.id === id), box = document.querySelector(`[data-ga-ocr-card="${id}"]`), node = typeof localActiveCaseNode !== 'undefined' ? localActiveCaseNode : null;
  if (!card || !box || !node || !node.idCa || typeof dbNodeInstance === 'undefined' || !dbNodeInstance) return;
  const button = box.querySelector('[data-ga-ocr-save]'), update = {};
  // Chỉ lưu phần KHÁC giá trị tự động (vụ tổn thất + OCR); xóa trắng ô đang có giá trị tự động thì lưu rỗng kèm cờ _xoa; ô trùng thì bỏ bản lưu để OCR mới còn cập nhật được.
  const auto = window.AccidentNotice.buildData({...node, thongTinTaiNan: null});
  card.fields.forEach(([key]) => {
    const input = box.querySelector(`[data-ga-ocr="${key}"]`); if (!input) return;
    const value = String(input.value || '').replace(/\s+/g, ' ').trim().slice(0, 200), same = value === String(auto[key] || '');
    update[key] = same ? null : value;
    update['_xoa/' + key] = !same && !value ? true : null;
  });
  if (button) button.disabled = true;
  try {
    await dbNodeInstance.ref(`cases/${node.idCa}/thongTinTaiNan`).update(update);   // chỉ ghi các trường của thẻ này, giữ nguyên phần còn lại
    box.querySelectorAll('[data-dirty]').forEach(input => { delete input.dataset.dirty; });
    if (typeof triggerToast === 'function') triggerToast(`Đã lưu thông tin ${card.title.toLowerCase()}.`, 'success');
  } catch (error) {
    if (button) button.disabled = false;
    if (typeof triggerToast === 'function') {
      const denied = /permission.denied/i.test(String(error?.code || '') + ' ' + String(error?.message || ''));
      triggerToast(denied ? 'Không lưu được: hồ sơ có thể đã hoàn tất hoặc chưa được cấp quyền lưu thông tin giấy tờ. Vui lòng liên hệ giám định viên.' : 'Không lưu được: ' + (error?.message || 'Lỗi kết nối, vui lòng thử lại.'), 'warning');
    }
  }
}

function gaRenderInfo(node) {
  const info = gaRequesterInfo(node);
  const field = (label, value, full) => {
    const text = String(value === undefined || value === null ? '' : value).trim();
    const empty = !text || text === '—';
    return `<div class="ga-field ga-info-field${full ? ' is-full' : ''}"><span class="ga-label">${label}</span><span class="ga-info-value${empty ? ' is-empty' : ''}">${escapeHtmlOutput(empty ? 'Chưa có' : text)}</span></div>`;
  };
  return `${gaAppbar('Thông tin chi tiết', { back: true })}<main class="ga-scroll"><section class="ga-card ga-info-card"><header class="ga-ocr-head"><span class="ga-task-icon ga-tone-violet">${gaIcon(GA_ICONS.info, 18)}</span><div><strong>Thông tin hồ sơ</strong><small>Yêu cầu giám định gửi từ Garage</small></div></header><div class="ga-info-grid">${field('Số hồ sơ', info.caseId, true)}${field('Biển số / Xe', info.plate)}${field('Garage', info.garage)}${field('Người yêu cầu', info.name)}${field('Thời gian yêu cầu', info.when)}${node.ghiChu ? field('Ghi chú', node.ghiChu, true) : ''}</div></section>${gaRenderOcrCards(node)}</main>${gaFooter('info')}`;
}

/* ---------- Điều phối ---------- */
function gaResolveScreen() {
  const screen = window.garageScreen || 'home';
  if (screen === 'pool' && !localActiveImageStack.length) return 'home';
  return screen;
}

function renderGarageApp() {
  const node = localActiveCaseNode || {};
  const screen = gaResolveScreen();
  const prevScroll = document.querySelector('.ga-app .ga-scroll');
  const sameScreen = rootContainer.querySelector('.ga-app')?.dataset.gaScreen === screen;
  const keepScroll = prevScroll && sameScreen ? prevScroll.scrollTop : 0;
  let inner;
  if (screen === 'home') inner = gaRenderHome(node);
  else if (GA_GROUPS[screen]) inner = gaRenderTask(screen);
  else if (screen === 'pool') inner = gaRenderPool();
  else inner = gaRenderInfo(node);
  const enterKey = String(node.idCa || '');
  const isFirstPaint = window.__workshopPaintedCase !== enterKey;
  window.__workshopPaintedCase = enterKey;
  rootContainer.innerHTML = `<div class="portal-shell ga-app${sameScreen ? '' : ' ga-enter'}" data-garage-portal="active" data-ga-screen="${screen}">${inner}</div>`;
  const scroller = rootContainer.querySelector('.ga-scroll');
  if (scroller && keepScroll) scroller.scrollTop = keepScroll;
  return { isFirstPaint };
}

function garageGoto(screen) {
  window.garageScreen = screen;
  if (typeof renderPortalGarageInteractiveInputView === 'function') renderPortalGarageInteractiveInputView();
  const scroller = document.querySelector('.ga-app .ga-scroll');
  if (scroller) scroller.scrollTop = 0;
}

// Cập nhật trạng thái trực tiếp (không vẽ lại) khi gara chụp/xoá ảnh.
function syncGarageAppFlow() {
  if (!document.querySelector('.ga-app')) return;
  ['documents', 'overall', 'damages'].forEach(key => {
    const stats = gaGroupStats(key), state = gaStateOf(stats);
    const chip = document.querySelector(`[data-ga-state="${key}"]`);
    if (chip) { chip.className = `ga-state ${state.cls}`; chip.textContent = state.text; }
    const count = document.querySelector(`[data-ga-count="${key}"]`);
    if (count) count.textContent = `${stats.done}/${stats.total} hạng mục`;
    const bar = document.querySelector(`[data-ga-bar="${key}"]`);
    if (bar) bar.style.width = `${stats.total ? Math.round(stats.done / stats.total * 100) : 0}%`;
  });
  document.querySelectorAll('.ga-step-card').forEach(card => {
    const index = Number(String(card.id).replace('evidenceRequestCard_', ''));
    const done = card.classList.contains('is-complete');
    const label = document.getElementById(`gaCamLabel_${index}`);
    if (label) label.textContent = done ? 'Chụp thêm' : 'Chụp ảnh';
    if (!done) { card.classList.remove('is-gallery-open'); if (window.gaGalleryOpen) window.gaGalleryOpen[index] = false; }
  });
  const screen = document.querySelector('.ga-app')?.dataset.gaScreen;
  const head = document.getElementById('gaTaskCount');
  if (head && GA_GROUPS[screen]) { const s = gaGroupStats(screen); head.textContent = `${s.done}/${s.total} hạng mục đã chụp`; }
  document.querySelectorAll('.ga-step').forEach(step => {
    const card = step.querySelector('.evidence-request-card');
    const done = !!card && card.classList.contains('is-complete');
    step.classList.toggle('is-done', done);
    const dot = step.querySelector('.ga-step-dot');
    if (dot) {
      const idx = [...step.parentNode.children].indexOf(step) + 1;
      dot.innerHTML = done ? gaIcon(GA_ICONS.check, 16) : String(idx);
    }
    const status = step.querySelector('.badge-status');
    if (status) status.classList.toggle('is-done', done), status.classList.toggle('is-todo', !done);
  });
}

window.garageGoto = garageGoto;
window.gaOcrDirty = gaOcrDirty;
window.gaSaveOcrCard = gaSaveOcrCard;
window.gaSyncOcrCards = gaSyncOcrCards;
window.gaOcrValues = gaOcrValues;
window.gaOcrCardState = gaOcrCardState;
window.gaRenderOcrCards = gaRenderOcrCards;
window.gaRefreshDamageControls = gaRefreshDamageControls;
window.gaTogglePlanPanel = gaTogglePlanPanel;
window.gaToggleGallery = gaToggleGallery;
window.gaToggleAddItem = gaToggleAddItem;
window.gaQuickAddItem = gaQuickAddItem;
window.gaOnPartInput = gaOnPartInput;
window.gaSubmitNewItem = gaSubmitNewItem;
window.renderGarageApp = renderGarageApp;
window.syncGarageAppFlow = syncGarageAppFlow;
