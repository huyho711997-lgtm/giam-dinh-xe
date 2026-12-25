import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as W from '../scripts/ocr-worker.mjs';

const j = v => JSON.parse(JSON.stringify(v));
const src = fs.readFileSync(new URL('../js/features/documents/accident-notice.js', import.meta.url), 'utf8');
const CAVET = {tenHangMuc: 'Đăng ký xe', hinhAnhGarage: ['https://a/cavet.jpg']}, BAOGIA = {tenHangMuc: 'Báo giá', hinhAnhGarage: ['https://a/bg1.jpg', 'https://a/bg2.jpg']};

async function env(reply) {
  const AN = await W.loadAccidentNotice(), calls = [], writes = [], logs = [];
  const fetchImpl = async (url, init) => {
    if (String(url).includes(':18317')) { calls.push(JSON.parse(init.body).messages[0].content.filter(c => c.type === 'image_url').length); return {ok: true, status: 200, json: async () => ({choices: [{message: {content: reply}}], usage: {prompt_tokens: 2000, completion_tokens: 100, total_tokens: 2500}})}; }
    return {ok: true, status: 200, headers: {get: () => 'image/jpeg'}, arrayBuffer: async () => new Uint8Array([1]).buffer};
  };
  const firebase = {fail: 0, writeReading: async (key, value, clear) => { if (firebase.fail-- > 0) throw new Error('Firebase lỗi'); writes.push(j([value, clear])); }};
  return {AN, calls, writes, logs, firebase, deps: {AN, model: 'gemini-3-flash', upstreamKey: 'k', fetchImpl, firebase, log: t => logs.push(t), meter: W.createTokenMeter(), answers: new Map()}, state: {failures: new Map()}};
}
const OK = '{"giay_to":[{"anh":1,"loai":"ca_vet","bien_so":"50H71348"}]}';

test('báo giá, biên bản, tường trình không gửi cho AI; web và worker cùng quy tắc', async () => {
  const e = await env(OK);
  await W.processCase('K', {hangMucYeuCauAnh: [CAVET, BAOGIA]}, e.deps);
  assert.deepEqual(e.calls, [1]);
  for (const name of ['Báo giá', 'Biên bản giám định', 'Biên bản', 'Thông báo tai nạn', 'Bản tường trình', 'Dự toán sửa chữa', 'Đăng ký xe', 'Bằng lái xe', 'Đăng kiểm xe', 'Giấy chứng nhận bảo hiểm', 'CCCD'])
    assert.equal(W.needsOcr(name), e.AN.needsOcr(name), name);
  assert.equal(W.needsOcr('Báo giá'), false); assert.equal(W.needsOcr('Bằng lái xe'), true);
});

test('hồ sơ cũ từng đọc cả báo giá: chỉ cập nhật danh sách, không gọi AI, không xoá phần sửa tay', async () => {
  const e = await env(OK), all = ['https://a/cavet.jpg', 'https://a/bg1.jpg', 'https://a/bg2.jpg'], K = e.AN.urlKey;
  const docs = [{anh: 1, loai: 'ca_vet', bien_so: 'X'}, {anh: 2, loai: 'ca_vet', so_khung: 'VIN'}];
  for (const read of [{sig: e.AN.signature(all), docs}, {sig: e.AN.signature(all), srcs: all.map(K), docs: docs.map((d, i) => ({...d, src: K(all[i])}))}]) {
    assert.equal((await W.processCase('K', {hangMucYeuCauAnh: [CAVET, BAOGIA], thongTinGiayTo: read, thongTinTaiNan: {vin: 'tay'}}, e.deps)).status, 'updated');
  }
  assert.deepEqual(e.calls, []);
  assert.deepEqual(e.writes[1][1], []); assert.equal(e.writes[1][0].docs.length, 1);
  const only = {hangMucYeuCauAnh: [BAOGIA], thongTinGiayTo: {sig: 'x', docs: []}};
  assert.equal((await W.processCase('K', only, e.deps)).status, 'skip'); assert.equal(W.needsWork(e.AN, only), false);
});

test('AI trả danh sách rỗng hợp lệ → đánh dấu đã đọc; trả lời hỏng chỉ thử lại một lần', async () => {
  const empty = await env('{"giay_to":[]}'), node = {hangMucYeuCauAnh: [CAVET]};
  assert.equal(await W.handleCase('K', node, empty.deps, empty.state), 'updated');
  node.thongTinGiayTo = empty.writes[0][0];
  assert.equal(await W.handleCase('K', node, empty.deps, empty.state), 'skip'); assert.equal(empty.calls.length, 1);
  const bad = await env('xin lỗi'), out = [];
  for (let i = 0; i < 5; i++) out.push(await W.handleCase('K', {hangMucYeuCauAnh: [CAVET]}, bad.deps, bad.state));
  assert.deepEqual(out, ['error', 'error', 'skipped', 'skipped', 'skipped']); assert.equal(bad.calls.length, 2);
});

test('ghi Firebase lỗi sau khi AI đã đọc → lần sau dùng lại kết quả, không gọi AI lần hai', async () => {
  const e = await env(OK), node = {hangMucYeuCauAnh: [CAVET]}; e.firebase.fail = 1;
  assert.equal(await W.handleCase('K', node, e.deps, e.state), 'error');
  assert.equal(await W.handleCase('K', node, e.deps, e.state), 'updated');
  assert.equal(e.calls.length, 1); assert.equal(e.writes[0][0].truong.plate, '50H71348'); assert.equal(e.deps.answers.size, 0);
});

test('đo token: cộng dồn trong ngày, sang ngày mới về 0, nối tiếp khi khởi động lại', async () => {
  const e = await env(OK); await W.processCase('K', {hangMucYeuCauAnh: [CAVET]}, e.deps);
  const {day, ...sum} = e.deps.meter.today(); assert.deepEqual(sum, {calls: 1, input: 2000, output: 500, total: 2500, images: 1});
  assert.ok(e.logs.some(t => /^Token K: 2\.500/.test(t)));
  let now = new Date(2026, 11, 25, 10).getTime(); const m = W.createTokenMeter({day: '2026-12-25', calls: 2, total: 10}, () => now);
  m.add({prompt_tokens: 3, completion_tokens: 2}); assert.equal(m.today().total, 15); assert.equal(m.today().calls, 3);
  now += 86400000; assert.equal(m.today().total, 0);
  assert.equal(W.heavyModel('claude-opus-4-5-thinking'), true); assert.equal(W.heavyModel('gemini-3-pro-high'), true); assert.equal(W.heavyModel('gemini-3-flash'), false);
});

// Trình duyệt: chạy run() thật với Firebase giả.
function browser({online, enabled = true}) {
  const calls = [], timers = [], node = {hangMucYeuCauAnh: [CAVET]}, updates = [];
  const c = {console, Date, Promise, AbortController, clearTimeout() {}, setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, localStorage: {getItem: () => null},
    document: {getElementById: () => null, querySelectorAll: () => []}, localActiveCaseNode: node, localActiveRequestedItems: node.hangMucYeuCauAnh,
    getCategoryGroupInfo: () => ({key: 'documents'}), normalizeEvidenceImageUrls: i => i.hinhAnhGarage, triggerToast() {},
    fetch: async () => ({blob: async () => ({})}), createImageBitmap: async () => ({width: 10, height: 10}),
    OfficialLetterModels: {load: () => ({selected: 'antigravity:claude-opus-thinking'}), entries: () => ['claude-opus-thinking', 'gemini-3-flash'].map(model => ({id: 'antigravity:' + model, provider: 'antigravity', model, label: model})), profile: () => ({vision: true}), resolve: (cfg, id) => ({model: id.split(':')[1]}), getKey: async () => 'k', providerLabel: () => ''},
    OfficialLetterAI: {call: async (_, o) => { calls.push(o.model); return OK; }},
    dbNodeInstance: {ref: p => ({key: p.split('/').pop(), update: async u => updates.push(u), once: async () => ({val: () => ({at: online ? Date.now() : 0, enabled})})})}};
  c.window = c; c.activeResultsCaseKey = 'K';
  c.document.createElement = () => ({getContext: () => ({drawImage() {}}), toDataURL: () => 'data:,QQ=='});
  vm.createContext(c); vm.runInContext(src, c);
  return {c, calls, timers, updates};
}
test('web: worker đang chạy thì nhường worker đọc, quá 90 giây mới tự đọc thay', async () => {
  const b = browser({online: true});
  await b.c.accidentNoticeRun(false); await b.c.accidentNoticeRun(false);
  assert.deepEqual(b.calls, []); const wait = b.timers.filter(t => t[1] === 90000); assert.equal(wait.length, 1);
  wait[0][0](); await new Promise(r => setTimeout(r, 30)); assert.equal(b.calls.length, 1);
});
test('web: worker tắt → tự đọc như cũ bằng mô hình flash; bấm Đọc lại luôn đọc ngay', async () => {
  for (const opt of [{online: false}, {online: true, enabled: false}]) { const b = browser(opt); await b.c.accidentNoticeRun(false); assert.deepEqual(b.calls, ['gemini-3-flash']); assert.equal(b.updates.length, 1); }
  const f = browser({online: true}); await f.c.accidentNoticeRun(true); assert.equal(f.calls.length, 1);
});
