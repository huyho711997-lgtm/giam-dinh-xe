import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/features/workshop/app-flow.js', import.meta.url), 'utf8');
function setup(items, nav = {}, fetchImpl) {
  const toasts = [], downloads = [], els = {}, appended = [];
  const el = id => (els[id] = els[id] || { textContent: '', classList: { toggle() {} } });
  const context = {
    localActiveCaseNode: { idCa: 'CASE_1', bienSo: '48H-029.36' },
    localActiveRequestedItems: items,
    normalizeEvidenceImageUrls: item => item.urls || [],
    GA_ICONS: { download: '' }, gaIcon: () => '<svg></svg>',
    triggerToast: (m, t) => toasts.push([m, t]),
    navigator: nav, File, Blob, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    fetch: fetchImpl || (async url => ({ ok: true, blob: async () => new Blob(['img'], { type: 'image/jpeg' }) })),
    setTimeout: fn => { fn(); return 0; },
    escapeHtmlOutput: x => x,
    document: { getElementById: id => (id === 'gaGalleryModal' ? appended.find(a => a.id === id) || null : el(id)), querySelector: () => null, createElement: () => ({ style: {}, click() { downloads.push(this.download); }, remove() { const i = appended.indexOf(this); if (i >= 0) appended.splice(i, 1); }, setAttribute() {} }), body: { appendChild: e => appended.push(e) } },
    console
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('const GA_SHARE_CHUNK'), source.indexOf('function gaRenderDocuments')) + '\nthis.__state = gaGalleryState;', context);
  return { context, toasts, downloads, els, appended };
}
const urls = n => Array.from({ length: n }, (_, i) => `https://cdn.test/a${i}.jpg?x=1`);

test('nút hiện số ảnh; chưa có ảnh thì khóa', () => {
  const full = setup([{ urls: ['a', 'b'] }, { urls: ['c'] }, {}]).context.gaRenderDownloadAll();
  assert.match(full, /Tải xuống toàn bộ hình ảnh \(3\)/);
  assert.match(full, /Thư viện ảnh của máy/);
  assert.doesNotMatch(full, /disabled/);
  const empty = setup([{}, { urls: [] }]).context.gaRenderDownloadAll();
  assert.match(empty, /disabled/);
  assert.match(empty, /Chưa có ảnh nào để tải/);
});

test('điện thoại: bấm 1 tải ảnh, bấm 2 mở hộp chia sẻ để Lưu vào Thư viện (không ZIP), tên file rõ ràng', async () => {
  const shared = [];
  const { context, toasts, appended } = setup([{ tenHangMuc: 'Ảnh 4 góc chéo', urls: urls(3) }, { tenHangMuc: 'Cà vẹt', urls: urls(1) }],
    { canShare: () => true, share: async d => { shared.push(d); } });
  await context.gaDownloadAllImages({});
  assert.equal(shared.length, 0);                              // bước 1 chưa chia sẻ
  assert.match(context.gaRenderDownloadAll(), /Lưu 4 ảnh vào Thư viện/);
  assert.match(appended[0].innerHTML, /Đã tải xong 4 ảnh/);       // hiện bảng hướng dẫn bước 2
  assert.match(appended[0].innerHTML, /onclick="gaGalleryModalSave\(\)"/);
  await context.gaGalleryModalSave();                          // bấm nút trong bảng
  assert.equal(shared.length, 1);
  assert.equal(shared[0].files.length, 4);
  assert.equal(shared[0].files[0].name, 'TASCO_48H_029_36_Anh_4_goc_cheo_01.jpg');
  assert.equal(shared[0].files[3].name, 'TASCO_48H_029_36_Ca_vet_01.jpg');
  assert.match(context.gaRenderDownloadAll(), /Tải xuống toàn bộ hình ảnh \(4\)/);   // đã lưu hết: trở về trạng thái đầu
  assert.ok(toasts.some(t => /Đã lưu toàn bộ ảnh vào Thư viện/.test(t[0])));
});

test('nhiều ảnh: chia lượt 20 ảnh/lần; đóng hộp chia sẻ thì giữ nguyên để bấm lại', async () => {
  let cancel = true; const shared = [];
  const { context } = setup([{ tenHangMuc: 'Tổng thể', urls: urls(25) }],
    { canShare: () => true, share: async d => { if (cancel) { cancel = false; const e = new Error('x'); e.name = 'AbortError'; throw e; } shared.push(d.files.length); } });
  await context.gaDownloadAllImages({});
  await context.gaDownloadAllImages({});                       // người dùng đóng hộp chia sẻ
  assert.match(context.gaRenderDownloadAll(), /Lưu 25 ảnh vào Thư viện/);
  await context.gaDownloadAllImages({});
  await context.gaDownloadAllImages({});
  assert.equal(shared.join(','), '20,5');
});

test('máy tính (không có chia sẻ ảnh): tải từng ảnh về thư mục Tải xuống, không tạo ZIP', async () => {
  const { context, downloads } = setup([{ tenHangMuc: 'Tổng thể', urls: urls(2) }], {});
  await context.gaDownloadAllImages({});
  assert.equal(downloads.length, 2);
  assert.ok(downloads.every(n => /\.jpg$/.test(n)));
  assert.match(context.gaRenderDownloadAll(), /\(2\)/);
});

test('ảnh lỗi mạng: báo số ảnh lỗi, ảnh còn lại vẫn sẵn sàng; tất cả lỗi thì báo lỗi', async () => {
  let n = 0;
  const a = setup([{ tenHangMuc: 'X', urls: urls(3) }], { canShare: () => true, share: async () => {} }, async () => { if (++n === 2) throw new Error('net'); return { ok: true, blob: async () => new Blob(['i'], { type: 'image/png' }) }; });
  await a.context.gaDownloadAllImages({});
  assert.match(a.context.gaRenderDownloadAll(), /Lưu 2 ảnh vào Thư viện/);
  assert.ok(a.toasts.some(t => /1 ảnh chưa tải được/.test(t[0])));
  const b = setup([{ tenHangMuc: 'X', urls: urls(2) }], { canShare: () => true }, async () => { throw new Error('net'); });
  await b.context.gaDownloadAllImages({});
  assert.ok(b.toasts.some(t => t[1] === 'error'));
});

test('nút được chèn vào màn hình chính giữa danh sách công việc và Tài liệu hồ sơ', () => {
  assert.match(source, /\$\{taskCards\}<\/div>\$\{gaRenderDownloadAll\(\)\}\$\{gaRenderDocuments\(\)\}/);
});

test('iPhone mở trong Zalo: nếu trình duyệt vẫn chia sẻ được thì dùng bình thường (không chặn theo tên)', async () => {
  const { context, appended } = setup([{ tenHangMuc: 'Tổng thể', urls: urls(2) }],
    { userAgent: 'Mozilla/5.0 (iPhone) Mobile Zalo/1.0', canShare: () => true, share: async () => {} });
  await context.gaDownloadAllImages({});
  assert.match(appended[0].innerHTML, /Đã tải xong 2 ảnh/);
});

test('iPhone mở trong Zalo không có chia sẻ ảnh: hướng dẫn mở Safari + nút sao chép liên kết + lưu từng ảnh', async () => {
  const { context, appended, downloads } = setup([{ tenHangMuc: 'Tổng thể', urls: urls(2) }],
    { userAgent: 'Mozilla/5.0 (iPhone) Mobile Zalo/1.0' });
  await context.gaDownloadAllImages({});
  assert.match(appended[0].innerHTML, /Mở bằng trình duyệt/);
  assert.match(appended[0].innerHTML, /gaCopyPageLink\(\)/);
  assert.match(appended[0].innerHTML, /nhấn giữ ảnh/i);
  assert.equal(downloads.length, 0);
});

test('Zalo báo hỗ trợ nhưng khi chia sẻ thì lỗi: chuyển sang hướng dẫn lưu thủ công, không im lặng', async () => {
  const { context, appended } = setup([{ tenHangMuc: 'Tổng thể', urls: urls(2) }],
    { userAgent: 'Mozilla/5.0 (iPhone) Zalo', canShare: () => true, share: async () => { const e = new Error('denied'); e.name = 'NotAllowedError'; throw e; } });
  await context.gaDownloadAllImages({});
  await context.gaGalleryModalSave();
  assert.match(appended[appended.length - 1].innerHTML, /Chưa lưu hàng loạt được/);
  assert.match(appended[appended.length - 1].innerHTML, /gaCopyPageLink/);
});

test('iPhone Safari không có navigator.share cho tệp: bảng lưu thủ công, không tải ZIP', async () => {
  const { context, appended } = setup([{ tenHangMuc: 'Tổng thể', urls: urls(2) }], { userAgent: 'Mozilla/5.0 (iPhone) Safari', canShare: () => false });
  await context.gaDownloadAllImages({});
  assert.match(appended[0].innerHTML, /Chưa lưu hàng loạt được/);
  assert.match(context.gaRenderDownloadAll(), /Tải xuống toàn bộ hình ảnh \(2\)/);
});
