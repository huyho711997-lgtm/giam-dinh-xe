import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as W from '../scripts/ocr-worker.mjs';

// Lấy nguyên văn một hàm trong file trình duyệt (khớp ngoặc nhọn) để so sánh với bản của worker.
function extractFunction(file, name) {
  const src = fs.readFileSync(file, 'utf8'), start = src.indexOf('function ' + name);
  let depth = 0, i = src.indexOf('{', start);
  for (let j = i; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) return src.slice(start, j + 1); }
  throw new Error('không tìm thấy ' + name);
}
test('quy tắc chọn ảnh giấy tờ của worker khớp getCategoryGroupInfo trên trình duyệt', () => {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('js/features/workshop/portal.js', 'utf8').match(/const DOCUMENT_WORDS = \[[^\]]*\];/)[0] + '\n' + extractFunction('js/features/claims/ocr.js', 'normalizeVietnameseText') + '\n' + extractFunction('js/features/workshop/portal.js', 'isDocumentName') + '\n' + extractFunction('js/features/workshop/portal.js', 'isOverallName') + '\n' + extractFunction('js/features/workshop/portal.js', 'getCategoryGroupInfo') + '\nthis.cat = getCategoryGroupInfo;', ctx);
  const items = [
    {tenHangMuc: 'Cà vẹt xe'}, {tenHangMuc: 'Giấy phép lái xe (GPLX)'}, {tenHangMuc: 'CCCD chủ xe'}, {tenHangMuc: 'Căn cước công dân'}, {tenHangMuc: 'Sổ đăng kiểm xe'},
    {tenHangMuc: 'Cản trước'}, {tenHangMuc: 'Tem đăng kiểm'}, {tenHangMuc: 'Số khung'}, {tenHangMuc: 'Cà vẹt', phanLoai: 'damages'}, {tenHangMuc: 'Ảnh bất kỳ', phanLoai: 'documents'},
    {tenHangMuc: 'Cà vẹt', taoBoiGara: true}, {tenHangMuc: 'Ảnh tổng thể', phanLoai: 'overall'}
  ];
  for (const item of items) assert.equal(W.isDocumentItem(item), ctx.cat(item.tenHangMuc, !!item.taoBoiGara, item).key === 'documents', item.tenHangMuc);
});

test('documentUrlsFromCase: gom ảnh giấy tờ, bỏ link không https, tối đa 8', () => {
  const node = {hangMucYeuCauAnh: [{tenHangMuc: 'Cà vẹt xe', hinhAnhGarage: ['https://a/1.jpg', 'http://x/2.jpg']}, {tenHangMuc: 'Cản trước', hinhAnhGarage: ['https://a/3.jpg']}, {tenHangMuc: 'GPLX', hinhAnhGarage: {k1: 'https://a/4.jpg', k2: 'https://a/5.jpg'}}]};
  assert.deepEqual([...W.documentUrlsFromCase(node)], ['https://a/1.jpg', 'https://a/4.jpg', 'https://a/5.jpg']);
  const many = {hangMucYeuCauAnh: [{tenHangMuc: 'CCCD', hinhAnhGarage: Array.from({length: 12}, (_, i) => 'https://a/' + i + '.jpg')}]};
  assert.equal(W.documentUrlsFromCase(many).length, 8);
  assert.deepEqual(W.documentUrlsFromCase({}), []);
});

test('resizedUrl chỉ áp cho Cloudinary; buildChatBody đúng định dạng Antigravity', () => {
  assert.equal(W.resizedUrl('https://res.cloudinary.com/ug4spdjp/image/upload/v1/a.jpg'), 'https://res.cloudinary.com/ug4spdjp/image/upload/c_limit,w_1600,q_85,f_jpg/v1/a.jpg');
  assert.equal(W.resizedUrl('https://other.test/a.jpg'), 'https://other.test/a.jpg');
  const body = W.buildChatBody([{text: 'P'}, {text: 'Ảnh 1'}, {inlineData: {mimeType: 'image/jpeg', data: 'QQ=='}}], 'gemini-3-flash');
  assert.equal(body.stream, false); assert.equal(body.temperature, 0); assert.deepEqual(body.response_format, {type: 'json_object'});
  assert.deepEqual(body.messages[0].content.map(c => c.type), ['text', 'image_url']);
  assert.equal(body.messages[0].content[0].text, 'P\n\nẢnh 1');
  assert.equal(W.buildChatBody([{text: 'P'}], 'm', false).response_format, undefined);
});

function fakeEnv() {
  const calls = {model: [], fetch: [], writes: []};
  const fetchImpl = async (url, init) => {
    if (String(url).includes('127.0.0.1:18317')) {
      const body = JSON.parse(init.body), images = body.messages[0].content.filter(c => c.type === 'image_url').length;
      calls.model.push(images);
      const giayTo = Array.from({length: images}, (_, i) => ({anh: i + 1, loai: calls.model.length === 1 ? ['ca_vet', 'gplx'][i] : 'dang_kiem', ho_ten: 'N' + i, so_giay: 'S' + calls.model.length}));
      return {ok: true, status: 200, json: async () => ({choices: [{message: {content: JSON.stringify({giay_to: giayTo})}}]})};
    }
    calls.fetch.push(url);
    return {ok: true, status: 200, headers: {get: () => 'image/jpeg'}, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer};
  };
  const store = {};
  const firebase = {recentCases: async () => store, writeReading: async (key, value, clear = []) => {
    calls.writes.push([key, value, clear]); store[key].thongTinGiayTo = value === null ? undefined : JSON.parse(JSON.stringify(value));
    clear.forEach(name => { if (store[key].thongTinTaiNan) delete store[key].thongTinTaiNan[name]; });
  }};
  return {calls, fetchImpl, firebase, store};
}

test('processCase: lần đầu đọc tất cả; thêm 1 ảnh chỉ đọc ảnh mới; sig khớp thì bỏ qua', async () => {
  const AN = await W.loadAccidentNotice(), env = fakeEnv();
  const node = {hangMucYeuCauAnh: [{tenHangMuc: 'Cà vẹt', hinhAnhGarage: ['https://a/cavet.jpg']}, {tenHangMuc: 'GPLX', hinhAnhGarage: ['https://a/gplx.jpg']}]};
  env.store.K1 = node;
  const deps = {AN, model: 'gemini-3-flash', upstreamKey: 'k', fetchImpl: env.fetchImpl, firebase: env.firebase};
  assert.equal((await W.processCase('K1', node, deps)).status, 'updated');
  assert.deepEqual(JSON.parse(JSON.stringify(env.calls.model)), [2]);
  assert.equal(env.calls.writes[0][1].by, 'worker'); assert.equal(env.calls.writes[0][1].srcs.length, 2);
  assert.equal((await W.processCase('K1', env.store.K1, deps)).status, 'skip', 'không đọc lại khi không đổi');
  env.store.K1.hangMucYeuCauAnh.push({tenHangMuc: 'Sổ đăng kiểm', hinhAnhGarage: ['https://a/dk.jpg']});
  assert.equal((await W.processCase('K1', env.store.K1, deps)).status, 'updated');
  assert.deepEqual(JSON.parse(JSON.stringify(env.calls.model)), [2, 1], 'chỉ gửi 1 ảnh mới');
  const docs = env.calls.writes[1][1].docs;
  assert.deepEqual(JSON.parse(JSON.stringify(docs.map(d => d.loai))), ['ca_vet', 'gplx', 'dang_kiem']);
  assert.equal(docs.length, 3); assert.deepEqual(JSON.parse(JSON.stringify(docs.map(d => d.anh))), [1, 2, 3]);
});

test('scanOnce: hồ sơ lỗi liên tiếp 3 lần cùng bộ ảnh thì tạm bỏ qua', async () => {
  const AN = await W.loadAccidentNotice(), env = fakeEnv();
  env.store.K2 = {hangMucYeuCauAnh: [{tenHangMuc: 'Cà vẹt', hinhAnhGarage: ['https://a/x.jpg']}]};
  const bad = async () => { throw new Error('mạng lỗi'); };
  const deps = {AN, model: 'm', upstreamKey: 'k', fetchImpl: bad, firebase: env.firebase, scanLast: 10, log: () => {}}, state = {failures: new Map()};
  for (let i = 0; i < 3; i++) assert.equal((await W.scanOnce(deps, state)).errors, 1);
  const last = await W.scanOnce(deps, state);
  assert.equal(last.errors, 0); assert.equal(last.skipped, 1);
});

test('createFirebase: đăng nhập một lần, dùng lại token, làm mới khi gần hết hạn', async () => {
  let t = 0, signins = 0, refreshes = 0;
  const fetchImpl = async (url) => {
    if (String(url).includes('signInWithPassword')) { signins++; return {ok: true, json: async () => ({idToken: 'T1', refreshToken: 'R', expiresIn: '3600'})}; }
    if (String(url).includes('securetoken')) { refreshes++; return {ok: true, json: async () => ({id_token: 'T2', refresh_token: 'R', expires_in: '3600'})}; }
    return {ok: true, json: async () => ({})};
  };
  const fb = W.createFirebase({email: 'a@x', password: 'p', fetchImpl, now: () => t});
  assert.equal(await fb.auth(), 'T1'); assert.equal(await fb.auth(), 'T1'); assert.equal(signins, 1);
  t = 3600 * 1000 - 30000;
  assert.equal(await fb.auth(), 'T2'); assert.equal(refreshes, 1);
});

test('mã nguồn phía trình duyệt xuất đủ hàm cho worker', async () => {
  const AN = await W.loadAccidentNotice();
  for (const name of ['PROMPT', 'signature', 'planOcr', 'mergeOcrDocs', 'urlKey', 'parseOcr', 'mapDocs', 'slimDocs']) assert.ok(AN[name], name);
});

test('effectiveConfig: cấu hình web đè cấu hình máy; model không hợp lệ bị bỏ; tắt được', async () => {
  const AN = await W.loadAccidentNotice(), local = {model: 'gemini-3-flash', intervalSeconds: 60, scanLast: 80};
  assert.deepEqual({...W.effectiveConfig(local, null, AN)}, {enabled: false, model: 'gemini-3-flash', intervalSeconds: 60, scanLast: 80});
  assert.deepEqual({...W.effectiveConfig(local, {autoRead: true, model: 'gemini-3-pro-high', intervalSeconds: 120}, AN)}, {enabled: true, model: 'gemini-3-pro-high', intervalSeconds: 120, scanLast: 80});
  assert.equal(W.effectiveConfig(local, {model: 'rm -rf /; x'}, AN).model, 'gemini-3-flash');
  assert.equal(W.effectiveConfig(local, {enabled: true}, AN).enabled, false);
  assert.equal(W.effectiveConfig(local, {intervalSeconds: 1}, AN).intervalSeconds, 60);
});

test('dueForScan: hết chu kỳ hoặc có yêu cầu "Quét ngay" mới', () => {
  const base = {now: 100000, lastScanAt: 90000, intervalSeconds: 60, scanRequestedAt: 0, handledRequest: 0};
  assert.equal(W.dueForScan(base), false);
  assert.equal(W.dueForScan({...base, now: 151000}), true);
  assert.equal(W.dueForScan({...base, scanRequestedAt: 99000}), true);
  assert.equal(W.dueForScan({...base, scanRequestedAt: 99000, handledRequest: 99000}), false);
});

test('web app: trạng thái worker, form Admin và chuẩn hóa cấu hình', async () => {
  const AN = await W.loadAccidentNotice(), now = 1000000;
  assert.equal(AN.workerState(null, now).online, false);
  assert.equal(AN.workerState({at: now - 20000, lastScan: {updated: 3, errors: 1}}, now).online, true);
  assert.match(AN.workerState({at: now - 20000, lastScan: {updated: 3, errors: 1}}, now).label, /Đang hoạt động · 20 giây trước · lượt quét gần nhất: 3 hồ sơ đã đọc, 1 lỗi/);
  assert.equal(AN.workerState({at: now - 300000}, now).online, false);
  assert.equal(AN.renderWorkerBox(null, []), '', 'không phải Admin thì không có khối worker');
  const html = AN.renderWorkerBox({loaded: true, status: {at: Date.now()}, settings: AN.normalizeWorkerSettings({enabled: false, model: 'gemini-3-pro-high', intervalSeconds: 120})}, [{provider: 'antigravity', model: 'gemini-3-flash'}, {provider: 'gemini', model: 'x'}]);
  assert.match(html, /id="anWkEnabled"(?![^>]*checked)/);
  assert.match(html, /value="gemini-3-pro-high"/); assert.match(html, /name="anWkInterval" value="120" checked/);
  assert.match(html, /data-ocs-model="gemini-3-flash"/); assert.match(AN.renderWorkerBox({loaded: true, status: {at: Date.now(), realtime: true, lastRealtime: {at: Date.now(), ms: 4200}}, settings: AN.normalizeWorkerSettings(null)}, []), /Tức thì \(realtime\)[^]*4 giây/); assert.doesNotMatch(html, /value="x"/);
  assert.deepEqual({...AN.normalizeWorkerSettings({model: '<script>', intervalSeconds: 99999})}, {enabled: false, model: '', intervalSeconds: 3600});
});

test('realtime: parseSse tách sự kiện, giữ phần chưa trọn', () => {
  const {events, rest} = W.parseSse('event: put\ndata: {"path":"/","data":{}}\n\nevent: keep-alive\ndata: null\n\nevent: pat');
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [{event: 'put', data: '{"path":"/","data":{}}'}, {event: 'keep-alive', data: 'null'}]);
  assert.equal(rest, 'event: pat');
});

test('realtime: changedCaseKeys nhận ảnh mới, bỏ qua dữ liệu ban đầu và kết quả OCR của chính worker', () => {
  const ev = (path, data) => JSON.stringify({path, data});
  assert.deepEqual(W.changedCaseKeys('put', ev('/', {A: {}, B: {}}), {initial: true}), []);
  assert.deepEqual(W.changedCaseKeys('put', ev('/K1/hangMucYeuCauAnh/2/hinhAnhGarage/0', 'https://x')), ['K1']);
  assert.deepEqual(W.changedCaseKeys('patch', ev('/K1', {thongTinGiayTo: {sig: 'x'}})), [], 'worker tự ghi → không kích hoạt lại');
  assert.deepEqual(W.changedCaseKeys('put', ev('/K1/thongTinGiayTo', {sig: 'x'})), []);
  assert.deepEqual(W.changedCaseKeys('patch', ev('/K1', {thongTinGiayTo: {}, hangMucYeuCauAnh: []})), ['K1']);
  assert.deepEqual(W.changedCaseKeys('patch', ev('/', {'K2/hangMucYeuCauAnh/0': {}, 'K3/thongTinGiayTo': {}})), ['K2']);
  assert.deepEqual(W.changedCaseKeys('put', ev('/K9', null)), [], 'hồ sơ bị xoá / rơi khỏi cửa sổ');
  assert.deepEqual(W.changedCaseKeys('keep-alive', 'null'), []);
  assert.deepEqual(W.changedCaseKeys('put', 'không phải json'), []);
});

test('realtime: hàng đợi gộp các lần tải liên tiếp, có hạn chờ tối đa, xử lý tuần tự', async () => {
  let t = 0; const timers = [], ran = [];
  const setTimer = (fn, ms) => { const timer = {fn, at: t + ms, dead: false}; timers.push(timer); return timer; };
  const clearTimer = timer => { timer.dead = true; };
  const advance = async ms => { t += ms; for (const timer of timers.filter(x => !x.dead && x.at <= t)) { timer.dead = true; timer.fn(); } await new Promise(r => setImmediate(r)); };
  const q = W.createCaseQueue({run: async key => { ran.push(key); }, debounceMs: 2500, maxWaitMs: 6000, now: () => t, setTimer, clearTimer});
  q.touch('K1'); await advance(1000); q.touch('K1'); await advance(2000);
  assert.deepEqual(ran, [], 'còn đang trong khoảng chờ sau thay đổi cuối');
  await advance(600); assert.deepEqual(ran, ['K1'], 'chỉ chạy một lần cho nhiều ảnh');
  q.touch('K2'); for (let i = 0; i < 4; i++) { await advance(2000); q.touch('K2'); }
  assert.deepEqual(ran, ['K1', 'K2'], 'tải liên tục vẫn được xử lý sau tối đa maxWaitMs');
});

test('realtime: createRealtime gọi onCase khi có thay đổi, làm mới token khi auth_revoked rồi kết nối lại', async () => {
  const enc = new TextEncoder(), seen = [], urls = [];
  let invalidated = 0, connects = 0, rt;
  const streams = [
    ['event: put\ndata: {"path":"/","data":{"A":{}}}\n\n', 'event: patch\ndata: {"path":"/A","data":{"hangMucYeuCauAnh":[]}}\n\nevent: put\ndata: {"path":"/B/thongTinGiayTo","data":{}}\n\n', 'event: auth_revoked\ndata: "x"\n\n'],
    ['event: put\ndata: {"path":"/","data":{}}\n\n', 'event: put\ndata: {"path":"/C/hangMucYeuCauAnh/0","data":{}}\n\n']
  ];
  const fetchImpl = async (url, init) => {
    urls.push(url); const chunks = streams.shift() || [];
    return {ok: true, body: new ReadableStream({start(ctrl) { chunks.forEach(c => ctrl.enqueue(enc.encode(c))); if (!streams.length && !chunks.length) return; if (urls.length > 1) init.signal.addEventListener('abort', () => ctrl.error(new Error('stop'))); else ctrl.close(); }})};
  };
  const firebase = {streamUrl: async limit => 'https://db/cases.json?limitToLast=' + limit + '&n=' + urls.length, invalidate: () => invalidated++};
  await new Promise(resolve => {
    rt = W.createRealtime({firebase, limit: 300, fetchImpl, sleep: async () => {}, onConnect: () => connects++, onCase: key => { seen.push(key); if (key === 'C') resolve(); }});
  });
  await rt.stop();
  assert.deepEqual(seen, ['A', 'C']); assert.equal(invalidated, 1); assert.equal(connects, 2);
  assert.match(urls[0], /limitToLast=300/);
});

test('scanOnce bỏ qua hồ sơ realtime vừa đọc sau khi tải danh sách; đi qua hàng đợi chung', async () => {
  const AN = await W.loadAccidentNotice(), env = fakeEnv(); let queued = 0;
  env.store.K1 = {hangMucYeuCauAnh: [{tenHangMuc: 'Cà vẹt', hinhAnhGarage: ['https://a/cavet.jpg']}]};
  const state = {failures: new Map(), touchedAt: new Map([['K1', Date.now() + 60000]])};
  const deps = {AN, model: 'm', upstreamKey: 'k', fetchImpl: env.fetchImpl, firebase: env.firebase, scanLast: 10, log: () => {}, exclusive: fn => { queued++; return fn(); }};
  const s = await W.scanOnce(deps, state);
  assert.equal(s.updated, 0); assert.equal(queued, 1); assert.equal(env.calls.writes.length, 0);
  state.touchedAt.clear(); assert.equal((await W.scanOnce(deps, state)).updated, 1);
});

test('thay giấy tờ: bỏ giá trị đã lưu của đúng giấy tờ bị thay/xóa để OCR mới hiện ra; giấy tờ giữ nguyên không bị đụng', async () => {
  const AN = await W.loadAccidentNotice(), env = fakeEnv();
  const node = {hangMucYeuCauAnh: [{tenHangMuc: 'Cà vẹt', hinhAnhGarage: ['https://a/cavet.jpg']}, {tenHangMuc: 'GPLX', hinhAnhGarage: ['https://a/gplx.jpg']}]};
  env.store.K1 = node; const deps = {AN, model: 'm', upstreamKey: 'k', fetchImpl: env.fetchImpl, firebase: env.firebase};
  await W.processCase('K1', node, deps);
  // Thông báo đã được lưu (đóng băng toàn bộ trường) trước khi garage thay ảnh
  env.store.K1.thongTinTaiNan = {owner: 'N0', driver: 'N1 sửa tay', gplxSo: 'S1', plate: '77A-1'};
  // Garage xóa GPLX cũ, tải GPLX mới (ảnh khác)
  env.store.K1.hangMucYeuCauAnh[1].hinhAnhGarage = ['https://a/gplx-moi.jpg'];
  assert.equal((await W.processCase('K1', env.store.K1, deps)).status, 'updated');
  const [, , clear] = env.calls.writes.at(-1);
  assert.ok(clear.includes('driver') && clear.includes('gplxSo'), 'trường GPLX bị bỏ giá trị cũ');
  assert.ok(!clear.includes('owner'), 'cà vẹt giữ nguyên nên không bị bỏ');
  assert.deepEqual(JSON.parse(JSON.stringify(env.store.K1.thongTinTaiNan)), {owner: 'N0', plate: '77A-1'});
  // Xóa hết ảnh giấy tờ: bỏ kết quả đọc cũ
  env.store.K1.hangMucYeuCauAnh = [];
  assert.equal((await W.processCase('K1', env.store.K1, deps)).status, 'updated');
  assert.equal(env.store.K1.thongTinGiayTo, undefined); assert.equal((await W.processCase('K1', env.store.K1, deps)).status, 'skip');
});

test('createFirebase.writeReading gửi PATCH nhiều đường dẫn: kết quả OCR + xóa trường đã lưu', async () => {
  const sent = [];
  const fb = W.createFirebase({email: 'a', password: 'p', fetchImpl: async (url, init) => { if (String(url).includes('identitytoolkit')) return {ok: true, json: async () => ({idToken: 'T', refreshToken: 'R', expiresIn: '3600'})}; sent.push([String(url), init]); return {ok: true, json: async () => ({})}; }});
  await fb.writeReading('K9', {sig: 's'}, ['dkSo', 'driver']);
  assert.match(sent[0][0], /\/cases\/K9\.json/); assert.equal(sent[0][1].method, 'PATCH');
  assert.deepEqual(JSON.parse(sent[0][1].body), {thongTinGiayTo: {sig: 's'}, 'thongTinTaiNan/dkSo': null, 'thongTinTaiNan/driver': null});
});

test('realtime: changedCaseEntries mang theo hồ sơ đầy đủ khi có; needsWork lọc bỏ sự kiện không có gì mới', async () => {
  const AN = await W.loadAccidentNotice(), ev = (path, data) => JSON.stringify({path, data});
  const item = {tenHangMuc: 'GPLX', hinhAnhGarage: ['https://a/gplx.jpg']};
  const fresh = {hangMucYeuCauAnh: [item]}, done = {hangMucYeuCauAnh: [item], thongTinGiayTo: {sig: AN.signature(['https://a/gplx.jpg'])}};
  assert.equal(W.needsWork(AN, fresh), true, 'có ảnh chưa đọc'); assert.equal(W.needsWork(AN, done), false, 'đã đọc đúng bộ ảnh');
  assert.equal(W.needsWork(AN, {thongTinGiayTo: {sig: 'x'}}), true, 'hết ảnh mà còn kết quả cũ'); assert.equal(W.needsWork(AN, {}), false);
  // Server gửi cả hồ sơ tại /KEY (put) → có node để lọc, khỏi đọc lại
  const one = W.changedCaseEntries('put', ev('/K1', fresh)); assert.equal(one[0].key, 'K1'); assert.equal(JSON.stringify(one[0].node), JSON.stringify(fresh));
  // Server gửi lại cả cửa sổ tại "/" → mỗi hồ sơ kèm node; hồ sơ đã đọc xong bị lọc bằng needsWork (không đọc 500 hồ sơ mỗi lần)
  const all = W.changedCaseEntries('put', ev('/', {K1: fresh, K2: done}));
  assert.deepEqual(all.map(e => e.key), ['K1', 'K2']); assert.deepEqual(all.filter(e => W.needsWork(AN, e.node)).map(e => e.key), ['K1']);
  // Thay đổi con (một ảnh mới) không có node → vẫn kích hoạt đọc
  const leaf = W.changedCaseEntries('put', ev('/K1/hangMucYeuCauAnh/0/hinhAnhGarage/1', 'https://a/x.jpg')); assert.equal(leaf[0].key, 'K1'); assert.equal(leaf[0].node, undefined);
});
