// Worker OCR giấy tờ chạy nền trên MÁY TRUNG GIAN (Windows, bật 24/24).
// Thay vì chờ ai đó mở hồ sơ trên trình duyệt, worker LẮNG NGHE Firebase theo thời gian thực (REST streaming): garage vừa tải ảnh
// là worker nhận sự kiện, chờ vài giây cho đợt tải xong rồi đọc ngay. Quét định kỳ vẫn chạy làm lưới an toàn (mất kết nối, khởi động lại).
// Worker đọc ảnh giấy tờ garage đã tải lên
// bằng Antigravity (CLIProxyAPI chạy ở 127.0.0.1:18317 trên chính máy này) rồi ghi kết quả vào cases/<id>/thongTinGiayTo
// đúng cấu trúc mà trang kết quả đang dùng. OCR gia tăng: chỉ đọc ảnh mới, giữ kết quả cũ.
//
// Cấu hình: %LOCALAPPDATA%\codex-antigravity-bridge\local-settings.json (cùng thư mục với cầu nối), thêm khối:
//   "ocrWorker": {"email": "<tài khoản Firebase của worker>", "password": "<mật khẩu>", "model": "gemini-3-flash", "intervalSeconds": 60, "scanLast": 80}
// Chạy: node scripts/ocr-worker.mjs          (chạy liên tục)
//       node scripts/ocr-worker.mjs --once   (quét một lượt rồi thoát)
//       node scripts/ocr-worker.mjs --check  (kiểm tra cấu hình + kết nối, không ghi gì)
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {bridgeDir, loadLocal} from './antigravity-local-bridge.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FIREBASE = {apiKey: 'AIzaSyCZoQ3_YFxGLPb7eRJ6Ming0mghMUafSKI', databaseURL: 'https://doi-chieu-gara-default-rtdb.asia-southeast1.firebasedatabase.app'};
export const UPSTREAM = 'http://127.0.0.1:18317/v1/chat/completions';
export const MAX_IMAGES = 8, FALLBACK_MODEL = 'gemini-3-flash', MAX_IMAGE_BYTES = 6 * 1024 * 1024;

// Nạp các hàm thuần (prompt, parseOcr, mapDocs, planOcr…) từ chính file chạy trên trình duyệt để hai nơi luôn cùng logic.
export async function loadAccidentNotice(base = root) {
  const ctx = {window: {}, document: {getElementById: () => null}, localStorage: {getItem: () => null}, console};
  vm.createContext(ctx);
  vm.runInContext(await readFile(join(base, 'js/features/documents/accident-notice.js'), 'utf8'), ctx);
  return ctx.window.AccidentNotice;
}

// ---- Chọn ảnh giấy tờ của hồ sơ: cùng quy tắc với getCategoryGroupInfo() + normalizeEvidenceImageUrls() trên trình duyệt ----
export const normalizeVi = value => String(value || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');
// TASK-052: thêm tên mục TPAX (Đăng ký xe, Bằng lái xe, Đăng kiểm xe); khớp isDocumentName trong js/features/workshop/portal.js
const DOC_WORDS = ['ca vet', 'giay phep', 'gplx', 'cccd', 'can cuoc', 'so dang kiem', 'dang ky xe', 'bang lai', 'dang kiem xe',
  'giay chung nhan bao hiem', 'thong bao tai nan', 'tuong trinh', 'bien ban giam dinh', 'bao gia', 'du toan sua chua'];
export function isDocumentItem(item) {
  const explicit = item && item.phanLoai;
  if (explicit === 'documents') return true;
  if (['overall', 'damages'].includes(explicit)) return false;
  if (item && item.taoBoiGara) return false;
  const name = normalizeVi(item && item.tenHangMuc);
  if (name.includes('tem dang kiem')) return false;   // tem đăng kiểm là ảnh tổng thể
  return DOC_WORDS.some(word => name.includes(word));
}
export function evidenceUrls(item) {
  const raw = item?.hinhAnhGarage ?? item?.linkAnhGarage ?? [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (raw && typeof raw === 'object') return Object.values(raw).filter(Boolean);
  return raw ? [raw] : [];
}
// Giấy tờ không có trường nào cần trích (báo giá nhiều trang, biên bản, tường trình…): không gửi cho AI. Khớp NO_OCR_WORDS trong accident-notice.js.
const NO_OCR_WORDS = ['thong bao tai nan', 'tuong trinh', 'bien ban', 'bao gia', 'du toan'];
export const needsOcr = name => !NO_OCR_WORDS.some(word => normalizeVi(name).includes(word));
export function documentUrlsFromCase(node, {all = false} = {}) {
  const list = Array.isArray(node?.hangMucYeuCauAnh) ? node.hangMucYeuCauAnh : Object.values(node?.hangMucYeuCauAnh || {});
  return list.filter(item => isDocumentItem(item) && (all || needsOcr(item.tenHangMuc))).flatMap(evidenceUrls).filter(url => /^https:\/\//i.test(String(url))).slice(0, MAX_IMAGES);
}
// Cloudinary: xin sẵn bản thu nhỏ 1600px (nhẹ hơn nhiều, không cần thư viện xử lý ảnh trên máy).
export function resizedUrl(url) {
  return /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url) ? url.replace('/image/upload/', '/image/upload/c_limit,w_1600,q_85,f_jpg/') : url;
}

export const heavyModel = model => /thinking|opus|-high$|(^|-)pro(-|$)/i.test(String(model || ''));
// ---- Gọi mô hình (định dạng giống OfficialLetterAI cho Antigravity) ----
export function buildChatBody(parts, model, jsonMode = true) {
  const content = [];
  for (const part of parts) {
    if (typeof part.text === 'string') { const last = content[content.length - 1]; if (last && last.type === 'text') last.text += '\n\n' + part.text; else content.push({type: 'text', text: part.text}); }
    else if (part.inlineData) content.push({type: 'image_url', image_url: {url: 'data:' + part.inlineData.mimeType + ';base64,' + part.inlineData.data}});
  }
  const body = {model, messages: [{role: 'user', content}], max_tokens: 8192, stream: false, temperature: 0, reasoning_effort: 'low'};
  if (jsonMode) body.response_format = {type: 'json_object'};
  return body;
}
// ---- Đo token: cộng dồn theo ngày (giờ máy), lấy từ `usage` mà CLIProxyAPI trả về ----
export const dayKey = (at = Date.now()) => { const d = new Date(at); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export function createTokenMeter(saved = null, now = Date.now) {
  const n = value => Math.max(0, Math.round(Number(value) || 0)), blank = day => ({day, calls: 0, input: 0, output: 0, total: 0, images: 0});
  let sum = saved && saved.day === dayKey(now()) ? {...blank(saved.day), ...Object.fromEntries(['calls', 'input', 'output', 'total', 'images'].map(name => [name, n(saved[name])]))} : blank(dayKey(now()));
  const roll = () => { if (sum.day !== dayKey(now())) sum = blank(dayKey(now())); return sum; };
  return {
    add(usage, images = 0) {
      const input = n(usage?.prompt_tokens), total = n(usage?.total_tokens) || input + n(usage?.completion_tokens), output = Math.max(0, total - input);   // output gồm cả token suy luận
      const s = roll(); s.calls++; s.images += images; s.input += input; s.output += output; s.total += total;
      return {input, output, total};
    },
    today: () => ({...roll()})
  };
}
export async function callModel(parts, {model, key, fetchImpl = fetch, timeoutMs = 120000, onUsage = () => {}}) {
  const send = async (name, jsonMode) => {
    const response = await fetchImpl(UPSTREAM, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + key}, body: JSON.stringify(buildChatBody(parts, name, jsonMode)), signal: AbortSignal.timeout(timeoutMs)});
    const data = await response.json().catch(() => null);
    if (!response.ok) { const error = new Error('Antigravity HTTP ' + response.status + ': ' + String(data?.error?.message || '').slice(0, 160)); error.status = response.status; throw error; }
    onUsage(data?.usage, name);   // tính cả lượt trả về rỗng: vẫn tốn token
    const text = data?.choices?.[0]?.message?.content;
    const out = Array.isArray(text) ? text.map(item => item?.text || '').join('') : String(text || '');
    if (!out.trim()) throw new Error('Mô hình trả về nội dung rỗng.');
    return out;
  };
  const attempt = async name => {
    try { return await send(name, true); }
    catch (error) { if (error.status === 400 || error.status === 422) return send(name, false); throw error; }   // một số mô hình không hỗ trợ JSON mode
  };
  try { return {text: await attempt(model), model}; }
  catch (error) {
    if (model === FALLBACK_MODEL || error.name === 'TimeoutError') throw error;
    return {text: await attempt(FALLBACK_MODEL), model: FALLBACK_MODEL};
  }
}

// ---- Firebase (REST, đăng nhập bằng email/mật khẩu — không cần khoá tài khoản dịch vụ) ----
export function createFirebase({email, password, fetchImpl = fetch, now = Date.now}) {
  let token = '', refresh = '', expires = 0;
  async function auth() {
    if (token && now() < expires - 60000) return token;
    const response = refresh
      ? await fetchImpl('https://securetoken.googleapis.com/v1/token?key=' + FIREBASE.apiKey, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(refresh)})
      : await fetchImpl('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FIREBASE.apiKey, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email, password, returnSecureToken: true})});
    const data = await response.json().catch(() => null);
    if (!response.ok || !(data?.idToken || data?.id_token)) { refresh = ''; throw new Error('Đăng nhập Firebase thất bại: ' + (data?.error?.message || response.status)); }
    token = data.idToken || data.id_token; refresh = data.refreshToken || data.refresh_token || refresh;
    expires = now() + Number(data.expiresIn || data.expires_in || 3600) * 1000;
    return token;
  }
  async function request(path, init = {}, query = '') {
    const response = await fetchImpl(FIREBASE.databaseURL + '/' + path + '.json?auth=' + encodeURIComponent(await auth()) + query, {...init, signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error('Firebase ' + path + ' HTTP ' + response.status);
    return response.json();
  }
  return {
    auth,
    invalidate: () => { token = ''; expires = 0; },   // Firebase báo auth_revoked (token hết hạn) → lần sau làm mới bằng refresh token
    readCase: key => request('cases/' + encodeURIComponent(key)),
    streamUrl: async limit => FIREBASE.databaseURL + '/cases.json?auth=' + encodeURIComponent(await auth()) + '&orderBy=' + encodeURIComponent('"$key"') + '&limitToLast=' + Number(limit || 500),
    recentCases: limit => request('cases', {}, '&orderBy=' + encodeURIComponent('"$key"') + '&limitToLast=' + Number(limit || 80)),
    readStatus: () => request('settings/ocrWorkerStatus'),
    // Ghi cấu hình từ trình quản lý trên máy trung gian (cùng chỗ với Cài đặt OCR trên web).
    patchSettings: patch => request('settings/ocrWorker', {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(patch)}),
    readSettings: () => request('settings/ocrWorker'),   // cấu hình chỉnh trên web app (Admin → Cài đặt OCR)
    writeStatus: value => request('settings/ocrWorkerStatus', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(value)}),
    // clearKeys: các trường đã lưu của thông báo (thongTinTaiNan) cần bỏ để kết quả OCR mới hiện ra (đường dẫn nhiều cấp trong một PATCH, ghi nguyên tử).
    writeReading: (key, value, clearKeys = []) => request('cases/' + encodeURIComponent(key), {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({thongTinGiayTo: value, ...Object.fromEntries(clearKeys.map(name => ['thongTinTaiNan/' + name, null]))})})
  };
}

// Cấu hình hiệu lực = cấu hình chỉnh trên web app (nếu có) đè lên cấu hình cục bộ của máy; lỗi đọc Firebase thì dùng cấu hình cục bộ.
export function effectiveConfig(local, remote, AN) {
  const r = AN.normalizeWorkerSettings(remote);
  return {enabled: r.enabled, model: r.model || local.model, intervalSeconds: r.intervalSeconds || local.intervalSeconds, scanLast: local.scanLast};
}
// Đến lúc quét khi hết chu kỳ, hoặc khi người dùng bấm "Quét ngay" trên web (scanRequestedAt mới hơn lần đã xử lý).
export function dueForScan({now, lastScanAt, intervalSeconds, scanRequestedAt, handledRequest}) {
  return (Number(scanRequestedAt) || 0) > (Number(handledRequest) || 0) || now - lastScanAt >= intervalSeconds * 1000;
}

// ---- Xử lý một hồ sơ ----
export async function processCase(key, node, deps) {
  const {AN, model, upstreamKey, fetchImpl = fetch, firebase, log = () => {}, meter, answers} = deps;
  const urls = documentUrlsFromCase(node), read = node.thongTinGiayTo, allUrls = documentUrlsFromCase(node, {all: true});
  // Giấy tờ đã đọc trước đây nay không còn thuộc diện đọc (báo giá…) nhưng ảnh vẫn còn trong hồ sơ: không coi là "đã xóa", giữ nguyên phần người dùng đã sửa tay.
  const present = new Set(allUrls.map(AN.urlKey)), prevDocs = (Array.isArray(read?.docs) ? read.docs : Object.values(read?.docs || {})).filter(doc => !(doc.src && present.has(doc.src) && !urls.some(url => AN.urlKey(url) === doc.src)));
  const savedKeys = keys => keys.flatMap(name => [...(node.thongTinTaiNan && node.thongTinTaiNan[name] !== undefined ? [name] : []), ...(node.thongTinTaiNan?._xoa?.[name] ? ['_xoa/' + name] : [])]);
  if (!urls.length) {   // đã xóa hết ảnh giấy tờ: bỏ kết quả đọc cũ và các giá trị lấy từ giấy tờ đó
    if (!read || allUrls.length) return {status: 'skip'};
    await firebase.writeReading(key, null, savedKeys([...AN.staleKeys(Array.isArray(read.docs) ? read.docs : Object.values(read.docs || {}), [], []), ...Object.keys(read.truong || {}).filter(name => name !== 'loaiHinh')]));
    log('OK   ' + key + ': đã xóa hết ảnh giấy tờ, bỏ kết quả đọc cũ');
    return {status: 'updated', failed: 0};
  }
  const sig = AN.signature(urls);
  if (read?.sig === sig) return {status: 'skip'};
  const plan = AN.planOcr(read, urls, allUrls);
  let fresh = [], usedModel = String(read?.model || ''), failed = new Set();
  if (plan.mode !== 'none') {
    const batch = key + '|' + AN.signature(plan.fresh), cached = answers?.get(batch);   // lần trước AI đã đọc xong nhưng ghi Firebase lỗi → dùng lại, không gọi AI lần nữa
    const parts = [{text: AN.PROMPT}];
    if (!cached) for (const [index, url] of plan.fresh.entries()) {
      try {
        const response = await fetchImpl(resizedUrl(url), {signal: AbortSignal.timeout(30000)});
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!response.ok || !bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('ảnh không dùng được');
        const mime = /^image\/(jpeg|png|webp)/i.exec(response.headers.get('content-type') || '')?.[0] || 'image/jpeg';
        parts.push({text: 'Ảnh ' + (index + 1)}, {inlineData: {mimeType: mime, data: bytes.toString('base64')}});
      } catch (_) { failed.add(AN.urlKey(url)); }
    }
    if (!cached && parts.length < 2) return {status: 'error', message: 'Không tải được ảnh giấy tờ.'};
    const images = (parts.length - 1) / 2;
    const result = cached || await callModel(parts, {model, key: upstreamKey, fetchImpl, onUsage: (usage, name) => {
      const used = meter?.add(usage, images);
      if (used?.total) log('Token ' + key + ': ' + used.total.toLocaleString('vi-VN') + ' (gửi ' + used.input.toLocaleString('vi-VN') + ', trả lời + suy luận ' + used.output.toLocaleString('vi-VN') + ') · ' + images + ' ảnh · ' + name + ' · hôm nay ' + meter.today().total.toLocaleString('vi-VN'));
    }});
    fresh = AN.parseOcr(result.text);
    // AI trả lời hợp lệ nhưng không thấy giấy tờ nào (ảnh chụp nhầm…): đánh dấu đã đọc thay vì gửi lại ảnh đó ở các lượt sau.
    if (!fresh.length && !(AN.ocrAnswered(result.text) && (plan.mode === 'partial' || !read))) return {status: 'error', message: 'AI không đọc được nội dung giấy tờ.', paid: true};
    if (answers) { answers.set(batch, {...result, failed: result.failed || [...failed]}); if (answers.size > 50) answers.delete(answers.keys().next().value); }
    if (cached) failed = new Set(cached.failed);
    usedModel = 'Antigravity (máy trung gian) · ' + result.model;
  }
  const merged = AN.mergeOcrDocs(plan.kept, fresh, plan.fresh, urls), fields = AN.mapDocs(merged);
  const srcs = [...new Set([...plan.srcs, ...plan.fresh.map(AN.urlKey).filter(item => !failed.has(item))])];
  const stale = savedKeys([...AN.staleKeys(prevDocs, plan.kept, fresh)]);
  await firebase.writeReading(key, {sig: failed.size ? '' : sig, srcs, at: Date.now(), truong: fields, docs: AN.slimDocs(merged), model: usedModel.slice(0, 300), by: 'worker'}, stale);
  answers?.delete(key + '|' + AN.signature(plan.fresh));
  log('OK   ' + key + ': ' + (plan.mode === 'none' ? 'cập nhật danh sách' : 'đọc ' + plan.fresh.length + ' ảnh') + (failed.size ? ' (' + failed.size + ' ảnh lỗi, sẽ thử lại)' : ''));
  return {status: 'updated', failed: failed.size};
}

// Xử lý một hồ sơ, có đếm lỗi: lỗi liên tiếp 3 lần với cùng bộ ảnh thì tạm bỏ qua đến khi đổi ảnh. Trả về 'updated' | 'skip' | 'skipped' | 'error'.
export async function handleCase(key, node, deps, state) {
  if (!node || typeof node !== 'object') return 'skip';
  const urls = documentUrlsFromCase(node), tag = deps.AN.signature(urls) + '|' + (node.thongTinGiayTo?.sig || '');
  const seen = state.failures.get(key);
  if (seen && seen.tag === tag && seen.count >= (seen.paid ? 2 : 3)) return 'skipped';   // lỗi đã tốn token (AI trả lời không dùng được) chỉ thử lại một lần
  try {
    const result = await processCase(key, node, deps);
    if (result.status === 'error') throw Object.assign(new Error(result.message), {paid: !!result.paid});
    if (result.status === 'updated') { state.failures.delete(key); state.touchedAt?.set(key, Date.now()); }
    return result.status;
  } catch (error) {
    state.failures.set(key, {tag, count: seen && seen.tag === tag ? seen.count + 1 : 1, paid: !!error.paid});
    (deps.log || console.log)('LỖI ' + key + ': ' + (error.message || error));
    return 'error';
  }
}
// Một lượt quét (dự phòng): lấy các hồ sơ mới nhất, xử lý lần lượt. `deps.exclusive` (nếu có) xếp hàng chung với luồng realtime
// để không xử lý cùng lúc; hồ sơ realtime vừa đọc sau thời điểm tải danh sách thì bỏ qua (dữ liệu trong danh sách đã cũ).
export async function scanOnce(deps, state = {failures: new Map()}) {
  const fetchedAt = Date.now(), cases = await deps.firebase.recentCases(deps.scanLast) || {}, exec = deps.exclusive || (fn => fn());
  const summary = {checked: 0, updated: 0, errors: 0, skipped: 0};
  for (const [key, node] of Object.entries(cases)) {
    if (!node || typeof node !== 'object') continue;
    summary.checked++;
    const status = await exec(() => (state.touchedAt?.get(key) || 0) > fetchedAt ? 'skip' : handleCase(key, node, deps, state));
    if (status === 'updated') summary.updated++; else if (status === 'error') summary.errors++; else if (status === 'skipped') summary.skipped++;
  }
  return summary;
}

// ---- Realtime: Firebase REST streaming (Server-Sent Events) ----
// Tách các sự kiện hoàn chỉnh khỏi bộ đệm; phần chưa trọn trả lại trong `rest`.
export function parseSse(text) {
  const blocks = String(text).split(/\r?\n\r?\n/), rest = blocks.pop(), events = [];
  for (const block of blocks) {
    let event = 'message', data = '';
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data += (data ? '\n' : '') + line.slice(5).trim();
    }
    events.push({event, data});
  }
  return {events, rest};
}
// Trường do chính worker/trang kết quả ghi — thay đổi ở đây không phải ảnh mới, bỏ qua để không tự kích hoạt lại.
const OWN_FIELDS = new Set(['thongTinGiayTo', 'thongTinTaiNan']);
// Từ một sự kiện put/patch, lấy các hồ sơ có thay đổi liên quan: [{key, node}] — `node` là toàn bộ hồ sơ khi sự kiện mang đủ dữ liệu
// (để khỏi phải đọc lại), ngược lại undefined. `initial`: sự kiện put đầu tiên (toàn bộ dữ liệu) → bỏ qua.
export function changedCaseEntries(event, payload, {initial = false} = {}) {
  if (event !== 'put' && event !== 'patch') return [];
  let message; try { message = JSON.parse(payload); } catch (_) { return []; }
  const parts = String(message?.path || '/').split('/').filter(Boolean), data = message?.data;
  if (data === null || data === undefined) return [];   // xoá / hồ sơ rơi khỏi cửa sổ theo dõi
  const relevant = (rest, value) => {
    if (rest.length) return !OWN_FIELDS.has(rest[0]);
    if (value && typeof value === 'object' && event === 'patch') return Object.keys(value).some(field => !OWN_FIELDS.has(field.split('/')[0]));
    return true;
  };
  if (!parts.length) {
    if (initial || typeof data !== 'object') return [];
    const out = new Map();
    for (const [path, value] of Object.entries(data)) {
      const [key, ...rest] = path.split('/').filter(Boolean);
      if (key && value !== null && relevant(rest, value)) out.set(key, rest.length ? undefined : (event === 'put' ? value : undefined));
    }
    return [...out].map(([key, node]) => ({key, node}));
  }
  const [key, ...rest] = parts;
  return relevant(rest, data) ? [{key, node: !rest.length && event === 'put' && data && typeof data === 'object' ? data : undefined}] : [];
}
export const changedCaseKeys = (event, payload, options) => changedCaseEntries(event, payload, options).map(entry => entry.key);
// Hồ sơ (đã biết đủ dữ liệu) có cần đọc không: có ảnh giấy tờ chưa đọc / ảnh đã đổi, hoặc còn kết quả cũ trong khi không còn ảnh.
export function needsWork(AN, node) {
  const urls = documentUrlsFromCase(node), read = node?.thongTinGiayTo;
  return urls.length ? read?.sig !== AN.signature(urls) : !!read && !documentUrlsFromCase(node, {all: true}).length;
}
// Gộp nhiều thay đổi liên tiếp của cùng hồ sơ (garage tải nhiều ảnh) rồi xử lý tuần tự từng hồ sơ một.
// Chờ `debounceMs` sau thay đổi cuối, nhưng không quá `maxWaitMs` kể từ thay đổi đầu.
export function createCaseQueue({run, debounceMs = 1500, maxWaitMs = 8000, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout}) {
  const pending = new Map(), ready = new Set();
  let busy = false;
  async function pump() {
    if (busy) return; busy = true;
    try {
      while (ready.size) { const key = ready.values().next().value; ready.delete(key); try { await run(key); } catch (_) { /* run tự ghi log */ } }
    } finally { busy = false; }
  }
  function touch(key) {
    const item = pending.get(key) || {first: now(), timer: null};
    if (item.timer) clearTimer(item.timer);
    const wait = Math.max(0, Math.min(debounceMs, maxWaitMs - (now() - item.first)));
    item.timer = setTimer(() => { pending.delete(key); ready.add(key); pump(); }, wait);
    pending.set(key, item);
  }
  return {touch, size: () => pending.size + ready.size, idle: () => !busy && !pending.size && !ready.size};
}
// Giữ một luồng SSE tới cases (giới hạn `limit` hồ sơ mới nhất), tự kết nối lại (lùi dần 2s → 60s), làm mới token khi Firebase báo hết hạn.
// Không nhận dữ liệu (kể cả keep-alive ~30s/lần) quá `idleMs` thì coi như đứt và kết nối lại.
export function createRealtime({firebase, onCase, onConnect = () => {}, limit = 500, fetchImpl = fetch, log = () => {}, idleMs = 90000, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))}) {
  let stopped = false, controller = null, connected = false;
  async function connectOnce() {
    controller = new AbortController();
    let idle = null;
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => controller.abort(new Error('không nhận dữ liệu ' + Math.round(idleMs / 1000) + ' giây')), idleMs); };
    arm();
    try {
      const response = await fetchImpl(await firebase.streamUrl(limit), {headers: {Accept: 'text/event-stream'}, signal: controller.signal});
      if (!response.ok || !response.body) throw new Error('Firebase stream HTTP ' + response.status);
      connected = true; onConnect();
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let buffer = '', initial = true;
      for (;;) {
        const {value, done} = await reader.read();
        if (done) throw new Error('luồng bị đóng');
        arm();
        const parsed = parseSse(buffer + decoder.decode(value, {stream: true})); buffer = parsed.rest;
        for (const item of parsed.events) {
          if (item.event === 'auth_revoked') { firebase.invalidate?.(); throw new Error('token hết hạn, làm mới'); }
          if (item.event === 'cancel') throw new Error('Firebase huỷ luồng: ' + item.data);
          for (const entry of changedCaseEntries(item.event, item.data, {initial})) onCase(entry.key, entry.node);
          if (item.event === 'put') initial = false;
        }
      }
    } finally { clearTimeout(idle); connected = false; }
  }
  async function loop() {
    let delay = 2000;
    while (!stopped) {
      const startedAt = Date.now();
      try { await connectOnce(); }
      catch (error) {
        if (stopped) return;
        if (Date.now() - startedAt > 60000) delay = 2000;   // đã chạy ổn một lúc → kết nối lại nhanh
        log('Realtime: ' + (error?.message || error) + ' — kết nối lại sau ' + Math.round(delay / 1000) + ' giây.');
        await sleep(delay); delay = Math.min(delay * 2, 60000);
      }
    }
  }
  const done = loop();
  return {stop() { stopped = true; controller?.abort(); return done; }, get connected() { return connected; }};
}

export async function loadConfig(dir = bridgeDir(), read = readFile) {
  const local = await loadLocal(dir, read);
  let settings = {};
  try { settings = JSON.parse(await read(join(dir, 'local-settings.json'), 'utf8'))?.ocrWorker || {}; } catch (_) { /* báo ở problems */ }
  const problems = [...local.problems.filter(text => /config\.yaml/.test(text))];
  const email = String(process.env.OCR_WORKER_EMAIL || settings.email || '').trim(), password = String(process.env.OCR_WORKER_PASSWORD || settings.password || '');
  if (!email || !password) problems.push('Thiếu "ocrWorker": {"email","password"} trong ' + join(dir, 'local-settings.json') + ' (tài khoản đăng nhập Firebase dành cho worker).');
  return {email, password, upstreamKey: local.key, model: String(settings.model || FALLBACK_MODEL), intervalSeconds: Math.max(15, Number(settings.intervalSeconds) || 60), scanLast: Math.min(300, Math.max(10, Number(settings.scanLast) || 80)), realtime: settings.realtime !== false, streamLast: Math.min(2000, Math.max(50, Number(settings.streamLast) || 500)), problems};
}

async function main() {
  const config = await loadConfig();
  const log = text => console.log(new Date().toLocaleString('vi-VN') + '  ' + text);
  if (config.problems.length) { console.error('Chưa chạy được worker OCR:\n- ' + config.problems.join('\n- ')); process.exit(1); }
  const firebase = createFirebase({email: config.email, password: config.password}), AN = await loadAccidentNotice();
  if (process.argv.includes('--check')) {
    try { await firebase.auth(); console.log('OK    Đăng nhập Firebase (' + config.email + ')'); } catch (error) { console.log('LỖI  ' + error.message); process.exit(1); }
    try { const list = await firebase.recentCases(5); console.log('OK    Đọc được danh sách hồ sơ (' + Object.keys(list || {}).length + ' hồ sơ mới nhất)'); } catch (error) { console.log('LỖI  ' + error.message); process.exit(1); }
    try { const r = await fetch('http://127.0.0.1:18317/v1/models', {headers: {Authorization: 'Bearer ' + config.upstreamKey}, signal: AbortSignal.timeout(5000)}); console.log(r.ok ? 'OK    CLIProxyAPI (Antigravity) đang chạy' : 'LỖI  CLIProxyAPI HTTP ' + r.status); if (!r.ok) process.exit(1); } catch { console.log('LỖI  Không kết nối được CLIProxyAPI ở cổng 18317'); process.exit(1); }
    return;
  }
  const startedAt = Date.now(), state = {failures: new Map(), touchedAt: new Map()}, once = process.argv.includes('--once');
  const meter = createTokenMeter((await firebase.readStatus().catch(() => null))?.tokens), answers = new Map();   // khởi động lại trong ngày vẫn cộng tiếp
  let lastScanAt = 0, lastBeat = 0, totalUpdated = 0, lastScan = null, handledRequest = null, announced = '', lastRealtime = null, lastEvent = null;
  let current = effectiveConfig(config, null, AN), chain = Promise.resolve();
  // Mọi lần xử lý hồ sơ (realtime + quét dự phòng) đi qua một hàng đợi duy nhất → không bao giờ đọc cùng một hồ sơ hai lần song song.
  const exclusive = fn => { const result = chain.then(fn); chain = result.catch(() => {}); return result; };
  const deps = () => ({AN, firebase, model: current.model, upstreamKey: config.upstreamKey, scanLast: current.scanLast, log, exclusive, meter, answers});
  let realtime = null;
  if (!once && config.realtime) {
    const queue = createCaseQueue({run: key => exclusive(async () => {
      if (!current.enabled) return;
      const started = Date.now(), status = await handleCase(key, await firebase.readCase(key), deps(), state);
      if (status === 'updated') { totalUpdated++; lastRealtime = {at: Date.now(), key, ms: Date.now() - started}; lastBeat = 0; }
    })});
    let firstConnect = true;
    realtime = createRealtime({firebase, limit: config.streamLast, log, onCase: (key, node) => {
      if (!current.enabled) return;   // đọc nền đang tắt: có ảnh mới cũng không làm gì
      if (node && !needsWork(AN, node)) return;   // đủ dữ liệu và không có gì mới (vd. chỉ là kết quả worker vừa ghi) → bỏ qua, khỏi tốn một lượt đọc
      lastEvent = {at: Date.now(), key}; log('⚡ Hồ sơ ' + key + ' có thay đổi — đọc sau ~1,5 giây.'); queue.touch(key);
    }, onConnect: () => {
      log('Realtime: đã kết nối' + (current.enabled ? ' — ảnh giấy tờ mới được đọc ngay khi garage tải lên.' : ' (đọc nền đang tắt).'));
      if (!firstConnect) lastScanAt = 0;   // kết nối lại sau khi đứt → quét bù ngay những gì lỡ trong lúc mất kết nối
      firstConnect = false; lastBeat = 0;
    }});
  }
  log('Worker OCR chạy (' + (realtime ? 'realtime + ' : '') + 'quét dự phòng ' + config.scanLast + ' hồ sơ mới nhất; cấu hình bật/tắt, mô hình, chu kỳ có thể chỉnh trên web app).');
  for (;;) {
    let remote = null;
    try { remote = await firebase.readSettings(); } catch (_) { /* dùng cấu hình cục bộ */ }
    const cfg = current = effectiveConfig(config, remote, AN);
    if (handledRequest === null) handledRequest = Number(remote?.scanRequestedAt) || 0;   // bỏ qua yêu cầu cũ từ trước khi worker khởi động
    const label = cfg.model + '/' + cfg.intervalSeconds + 's/' + (cfg.enabled ? 'bật' : 'tắt');
    if (label !== announced) { announced = label; log('Cấu hình: mô hình ' + cfg.model + ', chu kỳ ' + cfg.intervalSeconds + 's, ' + (cfg.enabled ? 'đang bật' : 'ĐỌC NỀN ĐANG TẮT, không tự gọi AI') + '.'); if (heavyModel(cfg.model)) log('LƯU Ý: ' + cfg.model + ' là mô hình suy luận nặng, tốn nhiều token. Đọc giấy tờ chỉ cần bản flash (vd. ' + FALLBACK_MODEL + ').'); }
    const requested = Number(remote?.scanRequestedAt) || 0;
    if (cfg.enabled && (once || dueForScan({now: Date.now(), lastScanAt, intervalSeconds: cfg.intervalSeconds, scanRequestedAt: requested, handledRequest}))) {
      handledRequest = Math.max(handledRequest, requested); lastScanAt = Date.now();
      try {
        const s = await scanOnce(deps(), state);
        totalUpdated += s.updated; lastScan = {at: Date.now(), checked: s.checked, updated: s.updated, errors: s.errors};
        if (s.updated || s.errors) log('Lượt quét: ' + s.updated + ' đã đọc, ' + s.errors + ' lỗi, ' + s.skipped + ' tạm bỏ qua.');
      } catch (error) { log('LỖI lượt quét: ' + (error.message || error)); lastScan = {at: Date.now(), checked: 0, updated: 0, errors: 1}; }
      lastBeat = 0;   // báo trạng thái ngay sau lượt quét
    }
    if (Date.now() - lastBeat >= 30000 || once) {
      lastBeat = Date.now();
      await firebase.writeStatus({at: Date.now(), startedAt, enabled: cfg.enabled, model: cfg.model, intervalSeconds: cfg.intervalSeconds, totalUpdated, tokens: meter.today(), realtime: !!realtime?.connected, ...(lastScan ? {lastScan} : {}), ...(lastRealtime ? {lastRealtime} : {}), ...(lastEvent ? {lastEvent} : {})}).catch(() => {});
    }
    if (once) return;
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
