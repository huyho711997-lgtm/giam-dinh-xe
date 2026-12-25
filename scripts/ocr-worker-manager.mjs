// Trình quản lý Worker OCR — chạy trên MÁY TRUNG GIAN (Windows), mở bảng điều khiển ngay trong trình duyệt của máy này.
//   • Bật / tắt / khởi động lại worker (tự bật lại nếu worker bị dừng bất ngờ)
//   • Đổi mô hình AI (danh sách lấy trực tiếp từ CLIProxyAPI) và thử mô hình trước khi dùng
//   • Chu kỳ quét, số hồ sơ theo dõi, realtime, tài khoản Firebase của worker, "Quét ngay"
//   • Xem nhật ký trực tiếp; tự khởi động cùng Windows (không cần quyền quản trị)
// Không cần cài thêm gì: chỉ Node 18+. Mở bằng scripts\OCR-Manager.cmd hoặc:  node scripts/ocr-worker-manager.mjs
// Bảng điều khiển chỉ nghe ở 127.0.0.1 (không ra mạng), có mã chống gửi lệnh từ trang web khác. Mật khẩu không bao giờ gửi ra trình duyệt.
import http from 'node:http';
import {readFile, writeFile, rename, copyFile, appendFile, mkdir, access, unlink} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {bridgeDir, loadLocal, MODEL_PATTERN} from './antigravity-local-bridge.mjs';
import {createFirebase, FALLBACK_MODEL} from './ocr-worker.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..');
export const MANAGER_PORT = 18320, PROXY_MODELS = 'http://127.0.0.1:18317/v1/models', PROXY_CHAT = 'http://127.0.0.1:18317/v1/chat/completions';

// ---- Cấu hình cục bộ (local-settings.json, khối "ocrWorker"): đọc, hợp nhất có kiểm tra, ghi an toàn ----
export const clampInt = (value, min, max, fallback) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
export function readOcrSettings(raw) {
  const w = raw && typeof raw.ocrWorker === 'object' && raw.ocrWorker ? raw.ocrWorker : {};
  return {email: String(w.email || ''), hasPassword: !!w.password, model: String(w.model || FALLBACK_MODEL), intervalSeconds: clampInt(w.intervalSeconds, 15, 3600, 60), scanLast: clampInt(w.scanLast, 10, 300, 80), realtime: w.realtime !== false, streamLast: clampInt(w.streamLast, 50, 2000, 500)};
}
// Trả về {raw: đối tượng mới, errors: [...]}. Giữ nguyên mọi khoá khác trong file (email cầu nối, allowedHosts…). Mật khẩu để trống = giữ nguyên.
export function mergeOcrSettings(raw, patch) {
  const next = {...raw}, w = {...(raw.ocrWorker || {})}, errors = [];
  if (patch.model !== undefined) { const model = String(patch.model).trim(); if (model && !MODEL_PATTERN.test(model)) errors.push('Tên mô hình không hợp lệ (chỉ chữ, số, . _ : @ + -).'); else w.model = model || FALLBACK_MODEL; }
  if (patch.intervalSeconds !== undefined) w.intervalSeconds = clampInt(patch.intervalSeconds, 15, 3600, 60);
  if (patch.scanLast !== undefined) w.scanLast = clampInt(patch.scanLast, 10, 300, 80);
  if (patch.streamLast !== undefined) w.streamLast = clampInt(patch.streamLast, 50, 2000, 500);
  if (patch.realtime !== undefined) w.realtime = !!patch.realtime;
  if (patch.email !== undefined) { const email = String(patch.email).trim(); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Email của worker không hợp lệ.'); else if (email) w.email = email; }
  if (patch.password !== undefined && String(patch.password) !== '') w.password = String(patch.password).slice(0, 200);
  next.ocrWorker = w;
  return {raw: next, errors};
}
// Chỉ các thay đổi sau cần khởi động lại worker (mô hình, chu kỳ, bật/tắt được worker tự đọc lại từ Firebase mỗi 5 giây).
export const needsRestart = (before, after) => ['scanLast', 'streamLast', 'realtime', 'email'].some(key => String(before[key]) !== String(after[key])) || (after._passwordChanged === true);

// ---- Bộ đệm nhật ký (vòng tròn) ----
export function createLogBuffer(limit = 600, sink = null, now = () => Date.now()) {
  const lines = []; let counter = 0;
  const add = (text, kind = 'out') => {
    String(text).split(/\r?\n/).filter(line => line.trim()).forEach(line => {
      lines.push({n: ++counter, t: now(), kind, text: line.slice(0, 600)}); if (lines.length > limit) lines.shift();
      if (sink) sink(line);
    });
  };
  return {add, since: n => lines.filter(line => line.n > n), last: () => counter, clear: () => { lines.length = 0; }};
}

// ---- Điều khiển tiến trình worker (tự bật lại khi dừng bất ngờ, lùi dần 3s → 60s) ----
export function createWorkerProcess({spawnImpl = spawn, nodePath = process.execPath, script = join(root, 'scripts', 'ocr-worker.mjs'), cwd = root, log, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout}) {
  let child = null, desired = false, startedAt = 0, lastExit = null, restartTimer = null, delay = 3000;
  function launch() {
    if (child) return;
    log.add('▶ Khởi động worker…', 'sys');
    const proc = spawnImpl(nodePath, [script], {cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true});
    child = proc; startedAt = now();
    proc.stdout?.on('data', data => log.add(String(data)));
    proc.stderr?.on('data', data => log.add(String(data), 'err'));
    proc.on('error', error => { log.add('Không chạy được worker: ' + error.message, 'err'); child = null; schedule(); });
    proc.on('exit', (code, signal) => {
      if (child !== proc) return;
      child = null; lastExit = {code, signal, at: now()};
      const ran = now() - startedAt; if (ran > 60000) delay = 3000;
      log.add('■ Worker đã dừng' + (code !== null ? ' (mã ' + code + ')' : '') + (desired ? ' — sẽ tự bật lại sau ' + Math.round(delay / 1000) + ' giây.' : '.'), desired ? 'err' : 'sys');
      schedule();
    });
  }
  function schedule() {
    if (!desired || restartTimer) return;
    restartTimer = setTimer(() => { restartTimer = null; delay = Math.min(delay * 2, 60000); if (desired) launch(); }, delay);
  }
  return {
    start() { desired = true; delay = 3000; if (restartTimer) { clearTimer(restartTimer); restartTimer = null; } launch(); },
    stop() { desired = false; if (restartTimer) { clearTimer(restartTimer); restartTimer = null; } if (child) { const proc = child; try { proc.kill(); } catch (_) { /* đã thoát */ } } },
    async restart() { this.stop(); await new Promise(resolve => setTimer(resolve, 600)); child = null; this.start(); },
    info: () => ({running: !!child, pid: child?.pid || null, startedAt: child ? startedAt : 0, desired, lastExit})
  };
}

// ---- Tự khởi động cùng Windows: một file .cmd trong thư mục Startup của người dùng (không cần quyền quản trị) ----
export const startupFile = (appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming')) => join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'OCR Worker Manager.cmd');
export const startupScript = (nodePath = process.execPath, repo = root) => '@echo off\r\ncd /d "' + repo + '"\r\nstart "OCR Worker Manager" /min "' + nodePath + '" scripts\\ocr-worker-manager.mjs --no-open\r\n';

// ---- Dịch vụ: trạng thái, kiểm tra, mô hình ----
export async function listModels({fetchImpl = fetch, key}) {
  const response = await fetchImpl(PROXY_MODELS, {headers: {Authorization: 'Bearer ' + key}, signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('CLIProxyAPI trả về HTTP ' + response.status + (response.status === 401 ? ' — khoá api-keys trong config.yaml sai.' : '.'));
  const data = await response.json().catch(() => ({}));
  const ids = (Array.isArray(data?.data) ? data.data : []).map(item => String(item?.id || '')).filter(id => MODEL_PATTERN.test(id));
  return [...new Set(ids)].sort((a, b) => (/gemini/.test(b) - /gemini/.test(a)) || a.localeCompare(b));
}
export async function testModel({fetchImpl = fetch, key, model, now = () => Date.now()}) {
  if (!MODEL_PATTERN.test(String(model || ''))) throw new Error('Tên mô hình không hợp lệ.');
  const started = now();
  const response = await fetchImpl(PROXY_CHAT, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + key}, body: JSON.stringify({model, messages: [{role: 'user', content: 'Chỉ trả lời đúng một từ: OK'}], max_tokens: 16, stream: false, temperature: 0}), signal: AbortSignal.timeout(45000)});
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + String(data?.error?.message || '').slice(0, 200));
  const text = data?.choices?.[0]?.message?.content;
  return {ms: now() - started, reply: (Array.isArray(text) ? text.map(item => item?.text || '').join('') : String(text || '')).trim().slice(0, 60)};
}

// ---- Máy chủ cục bộ ----
export function createManager({dir = bridgeDir(), fetchImpl = fetch, workerProc, log, firebaseFactory = createFirebase, startup = {file: startupFile(), script: startupScript()}, token = randomBytes(18).toString('hex'), now = () => Date.now(), readFileImpl = readFile, writeFileImpl = writeFile, fsOps = {rename, copyFile, mkdir, access, unlink}}) {
  const settingsPath = join(dir, 'local-settings.json');
  let backedUp = false, cache = null, fbCache = null;
  const loadRaw = async () => JSON.parse(await readFileImpl(settingsPath, 'utf8'));
  async function saveRaw(raw) {
    if (!backedUp) { await fsOps.copyFile(settingsPath, settingsPath + '.bak').catch(() => {}); backedUp = true; }
    const temp = settingsPath + '.tmp'; await writeFileImpl(temp, JSON.stringify(raw, null, 2) + '\n', 'utf8'); await fsOps.rename(temp, settingsPath);   // ghi nguyên tử: không bao giờ để lại file dở dang
  }
  async function firebase() {
    const raw = await loadRaw(), w = raw.ocrWorker || {};
    if (!w.email || !w.password) throw new Error('Chưa nhập email và mật khẩu của worker.');
    const id = w.email + '\n' + w.password;   // dùng lại một phiên đăng nhập (không đăng nhập lại mỗi 3 giây)
    if (!fbCache || fbCache.id !== id) fbCache = {id, fb: firebaseFactory({email: w.email, password: w.password, fetchImpl})};
    return fbCache.fb;
  }
  async function proxyKey() { const local = await loadLocal(dir, readFileImpl); if (!local.key) throw new Error('Không đọc được khoá api-keys trong config.yaml.'); return local.key; }
  async function remoteState() {
    if (cache && now() - cache.at < 3500) return cache.value;
    let value;
    try { const fb = await firebase(); const [settings, status] = await Promise.all([fb.readSettings(), fb.readStatus()]); value = {ok: true, settings: settings || {}, status: status || null}; }
    catch (error) { value = {ok: false, error: String(error.message || error), settings: {}, status: null}; }
    cache = {at: now(), value}; return value;
  }
  async function state() {
    let raw = {}, fileError = '';
    try { raw = await loadRaw(); } catch (error) { fileError = 'Không đọc được ' + settingsPath + ': ' + error.message; }
    const remote = fileError ? {ok: false, error: fileError, settings: {}, status: null} : await remoteState();
    let proxy = {ok: false, message: ''};
    try { const key = await proxyKey(); const response = await fetchImpl(PROXY_MODELS, {headers: {Authorization: 'Bearer ' + key}, signal: AbortSignal.timeout(4000)}); proxy = {ok: response.ok, message: response.ok ? 'CLIProxyAPI đang chạy' : 'CLIProxyAPI trả về HTTP ' + response.status}; }
    catch (error) { proxy = {ok: false, message: /fetch failed|abort|timeout/i.test(String(error.message)) ? 'Không kết nối được CLIProxyAPI (cổng 18317) — hãy bật cầu nối Antigravity.' : String(error.message)}; }
    const autostart = await fsOps.access(startup.file).then(() => true, () => false);
    return {fileError, worker: workerProc.info(), config: readOcrSettings(raw), remote, proxy, autostart, serverTime: now()};
  }
  const json = (res, status, body) => { res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(body)); };
  async function readBody(req) { let size = 0; const chunks = []; for await (const chunk of req) { size += chunk.length; if (size > 20000) throw new Error('Yêu cầu quá lớn.'); chunks.push(chunk); } return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; }
  async function handle(req, res) {
    // Chống DNS-rebinding / trang web lạ gọi vào: chỉ nhận Host nội bộ; lệnh ghi phải kèm đúng mã và là fetch cùng nguồn.
    const localPort = req.socket.localPort, host = String(req.headers.host || '').toLowerCase();
    if (host !== '127.0.0.1:' + localPort && host !== 'localhost:' + localPort) return json(res, 403, {error: 'Host không được phép.'});
    const url = new URL(req.url, 'http://127.0.0.1'), path = url.pathname;
    if (req.method === 'GET' && path === '/') { res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'"}); return res.end(renderPage(token)); }
    if (req.headers['x-manager-token'] !== token) return json(res, 403, {error: 'Thiếu mã xác thực — hãy tải lại trang.'});
    try {
      if (req.method === 'GET' && path === '/api/state') return json(res, 200, await state());
      if (req.method === 'GET' && path === '/api/logs') { const since = Number(url.searchParams.get('since')) || 0; return json(res, 200, {lines: log.since(since), last: log.last()}); }
      if (req.method === 'GET' && path === '/api/models') return json(res, 200, {models: await listModels({fetchImpl, key: await proxyKey()})});
      if (req.method !== 'POST') return json(res, 404, {error: 'Không có.'});
      const body = await readBody(req);
      if (path === '/api/worker') {
        if (body.action === 'start') workerProc.start(); else if (body.action === 'stop') workerProc.stop(); else if (body.action === 'restart') await workerProc.restart(); else return json(res, 400, {error: 'Lệnh không hợp lệ.'});
        cache = null; return json(res, 200, {ok: true, worker: workerProc.info()});
      }
      if (path === '/api/logs/clear') { log.clear(); return json(res, 200, {ok: true}); }
      if (path === '/api/test-model') return json(res, 200, await testModel({fetchImpl, key: await proxyKey(), model: body.model, now}));
      if (path === '/api/scan') { const fb = await firebase(); if ((await fb.readSettings())?.autoRead !== true) return json(res, 400, {error: 'Đọc nền đang tắt. Bật “Tự động đọc giấy tờ nền” và lưu trước khi quét.'}); await fb.patchSettings({scanRequestedAt: now()}); log.add('⟳ Đã yêu cầu quét ngay.', 'sys'); return json(res, 200, {ok: true}); }
      if (path === '/api/config') {
        const raw = await loadRaw(), before = readOcrSettings(raw), {raw: next, errors} = mergeOcrSettings(raw, body);
        if (errors.length) return json(res, 400, {error: errors.join(' ')});
        await saveRaw(next);
        const after = readOcrSettings(next); after._passwordChanged = body.password !== undefined && String(body.password) !== '';
        let remoteNote = '';
        try {   // Cấu hình trên web (Firebase) đè lên cấu hình máy → ghi cùng giá trị để hai nơi luôn khớp; worker tự áp dụng trong vài giây.
          const patch = {model: after.model, intervalSeconds: after.intervalSeconds, updatedAt: now(), updatedBy: 'Máy trung gian'};
          if (typeof body.enabled === 'boolean') patch.enabled = patch.autoRead = body.enabled;
          await (await firebase()).patchSettings(patch); cache = null;
        } catch (error) { remoteNote = 'Đã lưu trên máy nhưng chưa đồng bộ lên web: ' + (error.message || error); }
        const restarted = needsRestart(before, after) && workerProc.info().desired;
        if (restarted) await workerProc.restart();
        log.add('⚙ Đã lưu cấu hình: mô hình ' + after.model + ', chu kỳ ' + after.intervalSeconds + 's' + (typeof body.enabled === 'boolean' ? ', ' + (body.enabled ? 'bật' : 'tắt') : '') + (restarted ? ' (đã khởi động lại worker)' : '') + '.', 'sys');
        return json(res, 200, {ok: true, restarted, note: remoteNote, config: readOcrSettings(next)});
      }
      if (path === '/api/autostart') {
        if (body.enable) { await fsOps.mkdir(dirname(startup.file), {recursive: true}); await writeFileImpl(startup.file, startup.script, 'utf8'); log.add('✔ Đã bật tự khởi động cùng Windows.', 'sys'); }
        else { await fsOps.unlink(startup.file).catch(() => {}); log.add('✔ Đã tắt tự khởi động cùng Windows.', 'sys'); }
        return json(res, 200, {ok: true, autostart: !!body.enable});
      }
      return json(res, 404, {error: 'Không có.'});
    } catch (error) { return json(res, 500, {error: String(error.message || error)}); }
  }
  return {server: http.createServer((req, res) => { handle(req, res).catch(error => json(res, 500, {error: String(error.message || error)})); }), handle, token, state};
}

// ---- Giao diện (một trang, không phụ thuộc thư viện ngoài) ----
export function renderPage(token) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quản lý Worker OCR</title><style>
:root{--bg:#0e1218;--panel:#161b24;--soft:#1d2430;--line:rgba(255,255,255,.09);--ink:#eef1f6;--muted:#97a1b3;--accent:#e5a24b;--accent-ink:#1c1405;--ok:#3ecf8e;--bad:#ef6b5b;--warn:#f2b25c;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 "Segoe UI",system-ui,sans-serif}
.wrap{max-width:1040px;margin:0 auto;padding:22px 20px 40px}
header{display:flex;align-items:center;gap:14px;margin-bottom:18px}header h1{margin:0;font-size:20px;letter-spacing:-.02em}header p{margin:2px 0 0;color:var(--muted);font-size:12.5px}
.mark{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;background:color-mix(in srgb,var(--accent) 14%,transparent);border:1px solid color-mix(in srgb,var(--accent) 32%,transparent);color:var(--accent);font-weight:800}
.grow{flex:1}.pill{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:var(--soft);border:1px solid var(--line);font-weight:700;font-size:12.5px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--muted)}.on .dot{background:var(--ok);box-shadow:0 0 0 4px rgba(62,207,142,.18)}.off .dot{background:var(--bad)}.wait .dot{background:var(--warn)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:820px){.grid{grid-template-columns:1fr}}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px 18px}.card.full{grid-column:1/-1}
.card h2{margin:0 0 4px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}.hint{color:var(--muted);font-size:12px;margin:0 0 12px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px}.stat{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:10px 12px}.stat small{display:block;color:var(--muted);font-size:11px}.stat b{font-size:13.5px;overflow-wrap:anywhere}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.field{display:grid;gap:6px;margin:12px 0}.field>label{font-weight:700;font-size:12.5px}.field small{color:var(--muted);font-size:11.5px}
input[type=text],input[type=password],input[type=number],select{width:100%;min-height:40px;padding:0 12px;border-radius:11px;border:1px solid var(--line);background:var(--soft);color:var(--ink);font:inherit}
input:focus,select:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px rgba(229,162,75,.28)}
button{min-height:40px;padding:0 16px;border-radius:11px;border:1px solid var(--line);background:var(--soft);color:var(--ink);font:inherit;font-weight:700;cursor:pointer;transition:.15s}button:hover{border-color:var(--accent);color:var(--accent)}button:disabled{opacity:.5;cursor:not-allowed}
button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}button.primary:hover{filter:brightness(1.07);color:var(--accent-ink)}button.danger:hover{border-color:var(--bad);color:var(--bad)}
.seg{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:12px;background:var(--soft);border:1px solid var(--line)}.seg label{cursor:pointer}.seg input{position:absolute;opacity:0}.seg span{display:block;padding:6px 12px;border-radius:9px;color:var(--muted);font-weight:600;font-size:12.5px}.seg input:checked+span{background:var(--accent);color:var(--accent-ink)}
.switch{display:flex;gap:12px;align-items:flex-start;padding:11px 13px;border:1px solid var(--line);border-radius:12px;background:var(--soft);margin:10px 0;cursor:pointer}.switch input{position:absolute;opacity:0}.track{flex:0 0 38px;height:22px;border-radius:999px;background:var(--panel);border:1px solid var(--line);padding:2px}.track i{display:block;width:16px;height:16px;border-radius:50%;background:var(--muted);transition:.18s}.switch input:checked+.track{background:var(--accent);border-color:var(--accent)}.switch input:checked+.track i{transform:translateX(16px);background:var(--accent-ink)}.switch b{display:block;font-size:13px}.switch small{color:var(--muted);font-size:11.5px}
#log{height:300px;overflow:auto;background:#0a0d12;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font:12px/1.55 Consolas,"Cascadia Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere}#log .err{color:#ff9b8e}#log .sys{color:var(--accent)}#log .t{color:#5d6879;margin-right:8px}
.msg{margin-top:10px;padding:10px 12px;border-radius:11px;font-size:12.5px;display:none}.msg.ok{display:block;background:rgba(62,207,142,.12);color:var(--ok)}.msg.bad{display:block;background:rgba(239,107,91,.12);color:var(--bad)}
.banner{display:none;margin-bottom:14px;padding:11px 14px;border-radius:12px;background:rgba(242,178,92,.12);border:1px solid rgba(242,178,92,.35);color:var(--warn);font-size:13px}
</style></head><body><div class="wrap">
<header><span class="mark">OCR</span><div><h1>Quản lý Worker OCR</h1><p>Máy trung gian · tự đọc giấy tờ khi garage tải ảnh lên</p></div><span class="grow"></span><span class="pill wait" id="mainPill"><i class="dot"></i><span id="mainText">Đang kiểm tra…</span></span></header>
<div class="banner" id="banner"></div>
<div class="grid">
<section class="card"><h2>Trạng thái</h2><div class="stats" id="stats"></div>
<div class="row" style="margin-top:14px"><button class="primary" id="bStart">▶ Bật worker</button><button id="bRestart">↻ Khởi động lại</button><button class="danger" id="bStop">■ Tắt</button><button id="bScan">⟳ Quét ngay</button></div><div class="msg" id="msgCtl"></div></section>
<section class="card"><h2>Kết nối</h2><p class="hint">Ba mắt xích cần thông suốt để worker đọc được giấy tờ.</p><div class="stats" id="checks"></div>
<label class="switch" style="margin-top:14px"><input type="checkbox" id="autostart"><span class="track"><i></i></span><span><b>Tự chạy cùng Windows</b><small>Mở trình quản lý và worker mỗi khi đăng nhập Windows (không cần quyền quản trị).</small></span></label></section>
<section class="card full"><h2>Cấu hình</h2><p class="hint">Mô hình, chu kỳ và bật/tắt áp dụng trong vài giây, không cần khởi động lại. Giá trị được lưu cả trên máy này lẫn trên web (Cài đặt OCR).</p>
<div class="grid"><div>
<label class="switch"><input type="checkbox" id="cEnabled"><span class="track"><i></i></span><span><b>Tự động đọc giấy tờ nền</b><small>Mặc định tắt: chỉ đọc khi bấm nút trong hồ sơ trên web. Bật thì ảnh mới tự gửi cho AI, tốn thêm token.</small></span></label>
<div class="field"><label for="cModelSel">Mô hình AI</label><select id="cModelSel"></select><input type="text" id="cModel" autocomplete="off" spellcheck="false" placeholder="hoặc gõ tên mô hình, vd: gemini-3-flash"><small>Danh sách lấy từ CLIProxyAPI. Phải là mô hình đọc được ảnh.</small>
<div class="row"><button id="bTest">🧪 Thử mô hình</button><span id="testOut" class="hint" style="margin:0"></span></div></div>
<div class="field"><label>Quét dự phòng mỗi</label><div class="seg" id="cInterval"></div><small>Ảnh mới vẫn được đọc ngay nhờ realtime; quét định kỳ chỉ là lưới an toàn.</small></div></div>
<div><div class="field"><label for="cScan">Số hồ sơ mới nhất quét dự phòng</label><input type="number" id="cScan" min="10" max="300"></div>
<label class="switch"><input type="checkbox" id="cRealtime"><span class="track"><i></i></span><span><b>Realtime (đọc ngay khi có ảnh)</b><small>Đổi mục này sẽ khởi động lại worker.</small></span></label>
<div class="field"><label for="cEmail">Tài khoản Firebase của worker</label><input type="text" id="cEmail" autocomplete="off" placeholder="email đăng nhập web app"><input type="password" id="cPass" autocomplete="new-password" placeholder="Mật khẩu (để trống = giữ nguyên)"><small id="passHint"></small></div></div></div>
<div class="row" style="margin-top:6px"><button class="primary" id="bSave">Lưu cấu hình</button></div><div class="msg" id="msgCfg"></div></section>
<section class="card full"><div class="row"><h2 style="margin:0">Nhật ký</h2><span class="grow"></span><button id="bCopy">Sao chép</button><button id="bClear">Xóa</button></div><div id="log" style="margin-top:10px"></div></section>
</div></div><script>
var TOKEN=${JSON.stringify(token).replace(/</g, '\\u003c')},INTERVALS=[[30,'30 giây'],[60,'1 phút'],[120,'2 phút'],[300,'5 phút'],[600,'10 phút']],lastLog=0,loaded=false,dirty=false;
function $(id){return document.getElementById(id)}
function api(path,body){var opt={headers:{'X-Manager-Token':TOKEN}};if(body!==undefined){opt.method='POST';opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}return fetch(path,opt).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||('HTTP '+r.status));return d})})}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ago(at){var s=Math.max(0,Math.round((Date.now()-at)/1000));return s<60?s+' giây trước':s<3600?Math.round(s/60)+' phút trước':Math.round(s/3600)+' giờ trước'}
function up(at){var s=Math.max(0,Math.round((Date.now()-at)/1000));return s<60?s+' giây':s<3600?Math.round(s/60)+' phút':Math.floor(s/3600)+' giờ '+Math.round(s%3600/60)+' phút'}
function stat(l,v){return '<div class="stat"><small>'+esc(l)+'</small><b>'+esc(v)+'</b></div>'}
function flash(id,ok,text){var el=$(id);el.className='msg '+(ok?'ok':'bad');el.textContent=text;setTimeout(function(){el.className='msg'},ok?4000:9000)}
function buildInterval(v){var h='';INTERVALS.forEach(function(p){h+='<label><input type="radio" name="iv" value="'+p[0]+'"'+(p[0]===v?' checked':'')+'><span>'+p[1]+'</span></label>'});$('cInterval').innerHTML=h;[].forEach.call($('cInterval').querySelectorAll('input'),function(i){i.onchange=function(){dirty=true}})}
function applyState(s){
  var w=s.worker,st=s.remote.status,online=st&&st.at&&Date.now()-st.at<120000,cfg=s.config,rs=s.remote.settings||{};
  var pill=$('mainPill');if(w.running&&s.proxy.ok&&(online||Date.now()-w.startedAt<45000)){pill.className='pill on';$('mainText').textContent=rs.autoRead!==true?'Worker chạy · đọc nền đang tắt':'Worker đang hoạt động'}else if(w.running){pill.className='pill wait';$('mainText').textContent='Worker đang chạy — chờ kết nối'}else{pill.className='pill off';$('mainText').textContent='Worker đang tắt'}
  var b=$('banner');if(s.fileError){b.style.display='block';b.textContent=s.fileError}else if(!w.running&&online){b.style.display='block';b.textContent='Có một worker khác đang chạy ngoài trình quản lý này (cửa sổ dòng lệnh hoặc Task Scheduler). Hãy tắt nó trước khi bật worker ở đây để tránh đọc trùng.'}else b.style.display='none';
  $('stats').innerHTML=stat('Tiến trình',w.running?'Đang chạy · '+up(w.startedAt)+' (PID '+w.pid+')':(w.lastExit?'Đã dừng ('+ago(w.lastExit.at)+')':'Chưa chạy'))+stat('Chế độ',st&&st.realtime?'Tức thì (realtime)':'Quét định kỳ')+stat('Mô hình đang dùng',(st&&st.model)||cfg.model)+stat('Đã đọc từ lúc chạy',st?(st.totalUpdated||0)+' hồ sơ':'—')+stat('Đọc gần nhất',st&&st.lastRealtime?ago(st.lastRealtime.at)+' · '+Math.max(1,Math.round(st.lastRealtime.ms/1000))+' giây':(st&&st.lastScan?'quét '+ago(st.lastScan.at):'—'))+stat('Token hôm nay',st&&st.tokens?(st.tokens.total||0).toLocaleString('vi-VN')+' · '+(st.tokens.calls||0)+' lần gọi · '+(st.tokens.images||0)+' ảnh':'—')+stat('Sự kiện realtime gần nhất',st&&st.lastEvent?ago(st.lastEvent.at):'chưa có')+stat('Tín hiệu từ web',st&&st.at?ago(st.at):'—');
  $('checks').innerHTML=stat('CLIProxyAPI (Antigravity)',s.proxy.ok?'✔ Sẵn sàng':'✖ '+s.proxy.message)+stat('Firebase',s.remote.ok?'✔ Đã kết nối':'✖ '+(s.remote.error||'Lỗi'))+stat('Tài khoản worker',cfg.email?cfg.email:'Chưa nhập');
  $('bStart').disabled=w.running;$('bStop').disabled=!w.running;$('bRestart').disabled=!w.running;$('autostart').checked=s.autostart;
  if(!loaded||!dirty){if(document.activeElement!==$('cModel')){$('cModel').value=cfg.model}buildInterval(cfg.intervalSeconds);$('cScan').value=cfg.scanLast;$('cRealtime').checked=cfg.realtime;$('cEnabled').checked=rs.autoRead===true;if(document.activeElement!==$('cEmail'))$('cEmail').value=cfg.email;$('passHint').textContent=cfg.hasPassword?'Đã có mật khẩu được lưu trên máy (không hiển thị).':'Chưa có mật khẩu — worker chưa đăng nhập được.';loaded=true}
}
function poll(){api('/api/state').then(applyState).catch(function(e){$('mainPill').className='pill off';$('mainText').textContent='Mất kết nối trình quản lý';$('banner').style.display='block';$('banner').textContent=e.message})}
function pollLog(){api('/api/logs?since='+lastLog).then(function(d){if(d.last<lastLog){lastLog=0;$('log').innerHTML=''}var box=$('log'),stick=box.scrollTop+box.clientHeight>=box.scrollHeight-30;d.lines.forEach(function(l){var t=new Date(l.t).toLocaleTimeString('vi-VN');box.insertAdjacentHTML('beforeend','<div class="'+l.kind+'"><span class="t">'+t+'</span>'+esc(l.text)+'</div>');lastLog=l.n});while(box.children.length>600)box.removeChild(box.firstChild);if(stick)box.scrollTop=box.scrollHeight}).catch(function(){})}
function act(action){api('/api/worker',{action:action}).then(poll).catch(function(e){flash('msgCtl',false,e.message)})}
$('bStart').onclick=function(){act('start')};$('bStop').onclick=function(){if(confirm('Tắt worker? Ảnh mới sẽ không được đọc cho đến khi bật lại.'))act('stop')};$('bRestart').onclick=function(){act('restart')};
$('bScan').onclick=function(){api('/api/scan',{}).then(function(){flash('msgCtl',true,'Đã yêu cầu quét ngay (trong vài giây).')}).catch(function(e){flash('msgCtl',false,e.message)})};
$('autostart').onchange=function(){api('/api/autostart',{enable:$('autostart').checked}).then(function(){flash('msgCtl',true,$('autostart').checked?'Đã bật tự chạy cùng Windows.':'Đã tắt tự chạy cùng Windows.')}).catch(function(e){flash('msgCtl',false,e.message);poll()})};
['cModel','cScan','cEmail','cPass'].forEach(function(id){$(id).oninput=function(){dirty=true}});['cRealtime','cEnabled'].forEach(function(id){$(id).onchange=function(){dirty=true}});
$('cModelSel').onchange=function(){if($('cModelSel').value){$('cModel').value=$('cModelSel').value;dirty=true}};
function loadModels(){api('/api/models').then(function(d){var h='<option value="">— Chọn từ danh sách ('+d.models.length+' mô hình) —</option>';d.models.forEach(function(m){h+='<option value="'+esc(m)+'">'+esc(m)+'</option>'});$('cModelSel').innerHTML=h}).catch(function(e){$('cModelSel').innerHTML='<option value="">Không tải được danh sách: '+esc(e.message)+'</option>'})}
$('bTest').onclick=function(){var m=$('cModel').value.trim();if(!m){$('testOut').textContent='Hãy chọn hoặc nhập tên mô hình.';return}$('bTest').disabled=true;$('testOut').textContent='Đang thử '+m+'…';api('/api/test-model',{model:m}).then(function(r){$('testOut').textContent='✔ Dùng được — phản hồi sau '+(r.ms/1000).toFixed(1)+' giây ("'+r.reply+'")'}).catch(function(e){$('testOut').textContent='✖ '+e.message}).then(function(){$('bTest').disabled=false})};
$('bSave').onclick=function(){var iv=document.querySelector('#cInterval input:checked'),body={model:$('cModel').value.trim(),intervalSeconds:iv?Number(iv.value):60,scanLast:Number($('cScan').value)||80,realtime:$('cRealtime').checked,enabled:$('cEnabled').checked,email:$('cEmail').value.trim()};if($('cPass').value)body.password=$('cPass').value;$('bSave').disabled=true;api('/api/config',body).then(function(r){dirty=false;$('cPass').value='';flash('msgCfg',true,'Đã lưu.'+(r.restarted?' Worker đã được khởi động lại.':'')+(r.note?' '+r.note:''));poll()}).catch(function(e){flash('msgCfg',false,e.message)}).then(function(){$('bSave').disabled=false})};
$('bClear').onclick=function(){api('/api/logs/clear',{}).then(function(){$('log').innerHTML=''})};
$('bCopy').onclick=function(){var t=$('log').innerText;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){flash('msgCtl',true,'Đã sao chép nhật ký.')},function(){var r=document.createRange();r.selectNodeContents($('log'));var s=getSelection();s.removeAllRanges();s.addRange(r)})};
poll();pollLog();loadModels();setInterval(poll,3000);setInterval(pollLog,1500);
</script></body></html>`;
}

// ---- Khởi chạy ----
async function main() {
  const args = process.argv.slice(2), noOpen = args.includes('--no-open'), noWorker = args.includes('--no-worker'), dir = bridgeDir();
  await mkdir(dir, {recursive: true}).catch(() => {});
  const logFile = join(dir, 'ocr-worker.log');
  const log = createLogBuffer(600, line => { appendFile(logFile, new Date().toLocaleString('vi-VN') + '  ' + line + '\n').catch(() => {}); });
  const workerProc = createWorkerProcess({log});
  const manager = createManager({dir, workerProc, log});
  manager.server.on('error', error => {
    if (error.code === 'EADDRINUSE') { console.error('Trình quản lý đã chạy ở cửa sổ khác. Mở http://127.0.0.1:' + MANAGER_PORT); if (!noOpen) openBrowser(); process.exit(0); }
    console.error('Lỗi trình quản lý:', error.message); process.exit(1);
  });
  manager.server.listen(MANAGER_PORT, '127.0.0.1', () => {
    console.log('Trình quản lý Worker OCR: http://127.0.0.1:' + MANAGER_PORT + '  (giữ cửa sổ này mở; đóng cửa sổ là dừng cả worker)');
    if (!noWorker) workerProc.start();
    if (!noOpen) openBrowser();
  });
  const bye = () => { workerProc.stop(); setTimeout(() => process.exit(0), 400); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye); process.on('exit', () => workerProc.stop());
}
function openBrowser() {
  const url = 'http://127.0.0.1:' + MANAGER_PORT;
  try { if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], {detached: true, stdio: 'ignore', windowsHide: true}).unref(); else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], {detached: true, stdio: 'ignore'}).unref(); } catch (_) { /* người dùng tự mở */ }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
