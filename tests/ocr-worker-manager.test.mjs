import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import http from 'node:http';
import {mkdtemp, writeFile, readFile, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as M from '../scripts/ocr-worker-manager.mjs';

const j = v => JSON.parse(JSON.stringify(v));
const BASE = {email: 'bridge@x.com', allowedHosts: ['h.ts.net'], ocrWorker: {email: 'w@x.com', password: 'secret-pw', model: 'gemini-3-flash', intervalSeconds: 60, scanLast: 80}};

test('mergeOcrSettings: giữ nguyên khoá khác, kiểm tra giá trị, mật khẩu trống = giữ nguyên', () => {
  const {raw, errors} = M.mergeOcrSettings(BASE, {model: 'gemini-3-pro-high', intervalSeconds: 5, scanLast: 9999, realtime: false, password: ''});
  assert.deepEqual(errors, []);
  assert.equal(raw.email, 'bridge@x.com'); assert.deepEqual(j(raw.allowedHosts), ['h.ts.net']);
  assert.deepEqual(j(raw.ocrWorker), {email: 'w@x.com', password: 'secret-pw', model: 'gemini-3-pro-high', intervalSeconds: 15, scanLast: 300, realtime: false});
  assert.match(M.mergeOcrSettings(BASE, {model: 'x; rm -rf'}).errors[0], /không hợp lệ/);
  assert.match(M.mergeOcrSettings(BASE, {email: 'không phải email'}).errors[0], /Email/);
  assert.equal(M.mergeOcrSettings(BASE, {password: 'mới'}).raw.ocrWorker.password, 'mới');
  assert.equal(M.mergeOcrSettings(BASE, {model: ''}).raw.ocrWorker.model, 'gemini-3-flash', 'để trống = mặc định');
  assert.equal(BASE.ocrWorker.model, 'gemini-3-flash', 'không sửa đối tượng gốc');
  const view = M.readOcrSettings(BASE); assert.equal(view.hasPassword, true); assert.equal(JSON.stringify(view).includes('secret-pw'), false);
});

test('needsRestart: chỉ khi đổi realtime/scanLast/email/mật khẩu — đổi mô hình & chu kỳ thì không', () => {
  const a = M.readOcrSettings(BASE);
  assert.equal(M.needsRestart(a, {...a, model: 'x', intervalSeconds: 300}), false);
  assert.equal(M.needsRestart(a, {...a, scanLast: 100}), true); assert.equal(M.needsRestart(a, {...a, realtime: false}), true);
  assert.equal(M.needsRestart(a, {...a, _passwordChanged: true}), true);
});

test('log buffer: đánh số, lấy phần mới, giới hạn dung lượng', () => {
  const sink = [], log = M.createLogBuffer(3, line => sink.push(line));
  log.add('a\nb'); log.add('c'); log.add('d', 'err');
  assert.deepEqual(log.since(0).map(l => l.text), ['b', 'c', 'd']); assert.deepEqual(log.since(3).map(l => l.text), ['d']); assert.equal(log.last(), 4);
  assert.equal(log.since(0).at(-1).kind, 'err'); assert.equal(sink.length, 4);
});

function fakeSpawn() {
  const procs = [];
  const spawnImpl = () => { const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.pid = 100 + procs.length; p.kill = () => setImmediate(() => p.emit('exit', null, 'SIGTERM')); procs.push(p); return p; };
  return {procs, spawnImpl};
}
test('worker process: bật, nhận log, tự bật lại khi chết bất ngờ, tắt thì không bật lại', async () => {
  const {procs, spawnImpl} = fakeSpawn(), log = M.createLogBuffer(), timers = [];
  const wp = M.createWorkerProcess({spawnImpl, log, setTimer: (fn, ms) => { const t = {fn, ms}; timers.push(t); return t; }, clearTimer: t => { t.dead = true; }});
  wp.start(); assert.equal(wp.info().running, true); assert.equal(procs.length, 1);
  wp.start(); assert.equal(procs.length, 1, 'không chạy hai lần');
  procs[0].stdout.emit('data', Buffer.from('Realtime: đã kết nối\n'));
  assert.ok(log.since(0).some(l => /Realtime: đã kết nối/.test(l.text)));
  procs[0].emit('exit', 1, null);   // chết bất ngờ
  assert.equal(wp.info().running, false); assert.equal(timers.length, 1); assert.equal(timers[0].ms, 3000);
  timers[0].fn(); assert.equal(procs.length, 2, 'đã tự bật lại');
  wp.stop(); await new Promise(r => setImmediate(r));
  assert.equal(wp.info().running, false); assert.equal(wp.info().desired, false);
  assert.equal(timers.filter(t => !t.dead).length, 1, 'tắt chủ ý thì không lên lịch bật lại thêm'); 
});

async function setup(extra = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'ocrmgr-'));
  await writeFile(join(dir, 'local-settings.json'), JSON.stringify(BASE, null, 2));
  await writeFile(join(dir, 'config.yaml'), "api-keys:\n  - 'abc123'\n");
  const patches = [], calls = [], {procs, spawnImpl} = fakeSpawn(), log = M.createLogBuffer();
  const fetchImpl = async (url, init) => {
    calls.push(String(url));
    if (String(url).endsWith('/v1/models')) return {ok: true, status: 200, json: async () => ({data: [{id: 'claude-x'}, {id: 'gemini-3-flash'}, {id: 'gemini-3-pro-high'}, {id: 'bad id!'}]})};
    if (String(url).endsWith('/v1/chat/completions')) return {ok: true, status: 200, json: async () => ({choices: [{message: {content: 'OK'}}]})};
    throw new Error('unexpected ' + url);
  };
  const firebaseFactory = () => ({readSettings: async () => ({enabled: true, autoRead: true, model: 'gemini-3-flash'}), readStatus: async () => ({at: Date.now(), realtime: true, model: 'gemini-3-flash', totalUpdated: 4}), patchSettings: async p => { patches.push(p); }});
  const wp = M.createWorkerProcess({spawnImpl, log}), startup = {file: join(dir, 'Startup', 'OCR.cmd'), script: 'SCRIPT'};
  const mgr = M.createManager({dir, fetchImpl, workerProc: wp, log, firebaseFactory, startup, token: 'tok', ...extra});
  await new Promise(resolve => mgr.server.listen(0, '127.0.0.1', resolve));
  const port = mgr.server.address().port;
  const call = (path, {method = 'GET', body, token = 'tok', host} = {}) => fetch('http://127.0.0.1:' + port + path, {method, headers: {'X-Manager-Token': token, 'Content-Type': 'application/json', ...(host ? {Host: host} : {})}, body: body === undefined ? undefined : JSON.stringify(body)}).then(async r => ({status: r.status, body: await r.json().catch(() => null)}));
  return {dir, mgr, call, patches, calls, procs, wp, log, port, close: () => new Promise(r => { wp.stop(); mgr.server.close(r); mgr.server.closeAllConnections?.(); })};
}

test('bảo mật: host lạ bị chặn; thiếu/sai mã bị từ chối; trang chính không lộ mật khẩu', async () => {
  const env = await setup();
  try {
    const hostile = await new Promise((resolve, reject) => { const req = http.request({host: '127.0.0.1', port: env.port, path: '/', headers: {Host: 'evil.example.com'}}, res => { res.resume(); resolve(res.statusCode); }); req.on('error', reject); req.end(); });
    assert.equal(hostile, 403, 'Host lạ (DNS-rebinding) bị chặn');
    assert.equal((await fetch('http://localhost:' + env.port + '/')).status, 200, 'localhost vẫn dùng được');
    assert.equal((await env.call('/api/state', {token: 'sai'})).status, 403);
    assert.equal((await env.call('/api/config', {method: 'POST', body: {model: 'x'}, token: ''})).status, 403);
    const state = await env.call('/api/state'); assert.equal(state.status, 200);
    assert.equal(JSON.stringify(state.body).includes('secret-pw'), false, 'mật khẩu không bao giờ gửi ra trình duyệt');
  } finally { await env.close(); }
});

test('trang chính: có mã xác thực, các nút điều khiển và CSP', async () => {
  const html = M.renderPage('TOK123');
  assert.match(html, /var TOKEN="TOK123"/); for (const id of ['bStart', 'bStop', 'bRestart', 'bScan', 'bSave', 'bTest', 'cModelSel', 'autostart']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.doesNotMatch(M.renderPage('"</script><script>alert(1)'), /<\/script><script>alert/, 'mã được thoát an toàn trong script');
  assert.match(M.renderPage('x'), /<script>\nvar TOKEN=/);
});

test('state / models / test-model / điều khiển worker / quét ngay / log', async () => {
  const env = await setup();
  try {
    const state = (await env.call('/api/state')).body;
    assert.equal(state.proxy.ok, true); assert.equal(state.remote.ok, true); assert.equal(state.config.model, 'gemini-3-flash'); assert.equal(state.worker.running, false); assert.equal(state.autostart, false);
    const models = (await env.call('/api/models')).body.models; assert.deepEqual(models, ['gemini-3-flash', 'gemini-3-pro-high', 'claude-x'], 'ưu tiên gemini, bỏ tên không hợp lệ');
    const tested = (await env.call('/api/test-model', {method: 'POST', body: {model: 'gemini-3-flash'}})).body; assert.equal(tested.reply, 'OK');
    assert.equal((await env.call('/api/test-model', {method: 'POST', body: {model: 'a b'}})).status, 500);
    await env.call('/api/worker', {method: 'POST', body: {action: 'start'}}); assert.equal(env.procs.length, 1);
    assert.equal((await env.call('/api/worker', {method: 'POST', body: {action: 'bậy'}})).status, 400);
    await env.call('/api/scan', {method: 'POST', body: {}}); assert.ok(env.patches.at(-1).scanRequestedAt > 0);
    env.procs[0].stdout.emit('data', Buffer.from('dòng nhật ký\n'));
    const logs = (await env.call('/api/logs?since=0')).body; assert.ok(logs.lines.some(l => l.text === 'dòng nhật ký'));
    await env.call('/api/logs/clear', {method: 'POST', body: {}}); assert.equal((await env.call('/api/logs?since=0')).body.lines.length, 0);
  } finally { await env.close(); }
});

test('lưu cấu hình: ghi file an toàn + sao lưu, đồng bộ lên web, chỉ khởi động lại khi cần', async () => {
  const env = await setup();
  try {
    await env.call('/api/worker', {method: 'POST', body: {action: 'start'}});
    const r1 = (await env.call('/api/config', {method: 'POST', body: {model: 'gemini-3-pro-high', intervalSeconds: 120, enabled: false}})).body;
    assert.equal(r1.ok, true); assert.equal(r1.restarted, false, 'đổi mô hình/chu kỳ không cần khởi động lại');
    const saved = JSON.parse(await readFile(join(env.dir, 'local-settings.json'), 'utf8'));
    assert.equal(saved.ocrWorker.model, 'gemini-3-pro-high'); assert.equal(saved.ocrWorker.intervalSeconds, 120); assert.equal(saved.ocrWorker.password, 'secret-pw'); assert.equal(saved.email, 'bridge@x.com');
    await access(join(env.dir, 'local-settings.json.bak'));
    assert.deepEqual(j(env.patches.at(-1)), {model: 'gemini-3-pro-high', intervalSeconds: 120, updatedAt: env.patches.at(-1).updatedAt, updatedBy: 'Máy trung gian', enabled: false, autoRead: false});
    const procsBefore = env.procs.length;
    const r2 = (await env.call('/api/config', {method: 'POST', body: {realtime: false}})).body;
    assert.equal(r2.restarted, true); await new Promise(r => setTimeout(r, 900)); assert.ok(env.procs.length > procsBefore, 'worker được bật lại với cấu hình mới');
    assert.equal((await env.call('/api/config', {method: 'POST', body: {model: 'bậy;bạ'}})).status, 400);
    assert.equal(JSON.parse(await readFile(join(env.dir, 'local-settings.json'), 'utf8')).ocrWorker.model, 'gemini-3-pro-high', 'dữ liệu sai không ghi đè file');
  } finally { await env.close(); }
});

test('tự khởi động cùng Windows: tạo/xóa file Startup', async () => {
  const env = await setup();
  try {
    await env.call('/api/autostart', {method: 'POST', body: {enable: true}});
    assert.equal(await readFile(join(env.dir, 'Startup', 'OCR.cmd'), 'utf8'), 'SCRIPT'); assert.equal((await env.call('/api/state')).body.autostart, true);
    await env.call('/api/autostart', {method: 'POST', body: {enable: false}}); assert.equal((await env.call('/api/state')).body.autostart, false);
    assert.match(M.startupScript('C:\\node\\node.exe', 'C:\\app'), /cd \/d "C:\\app"[^]*start "OCR Worker Manager" \/min "C:\\node\\node\.exe" scripts\\ocr-worker-manager\.mjs --no-open/);
  } finally { await env.close(); }
});

test('file cấu hình hỏng: báo lỗi rõ, không ghi đè', async () => {
  const env = await setup(); await writeFile(join(env.dir, 'local-settings.json'), '{ hỏng');
  try {
    const state = (await env.call('/api/state')).body; assert.match(state.fileError, /Không đọc được/);
    assert.equal((await env.call('/api/config', {method: 'POST', body: {model: 'gemini-3-flash'}})).status, 500);
    assert.equal(await readFile(join(env.dir, 'local-settings.json'), 'utf8'), '{ hỏng');
  } finally { await env.close(); }
});
