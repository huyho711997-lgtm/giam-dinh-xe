import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(storage = {}, nav = {}) {
  const downloads = [];
  const toasts = [];
  const context = vm.createContext({
    console, setTimeout: fn => { fn(); return 0; }, Blob, File, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    localStorage: { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); } },
    triggerToast: (m, t) => toasts.push([m, t]),
    document: {
      addEventListener() {}, getElementById: () => null,
      createElement: () => ({ style: {}, click() { downloads.push(this.download); }, remove() {} }),
      body: { appendChild() {} }
    },
    navigator: nav, JSZip: undefined,
    localActiveCaseNode: { idCa: 'CASE_1', bienSoXe: '48H02936' },
    localActiveRequestedItems: [{ tenHangMuc: 'Ảnh 4 góc chéo, tem đăng kiểm' }]
  });
  vm.runInContext(fs.readFileSync(new URL('../js/features/evidence/device-save.js', import.meta.url), 'utf8'), context);
  return { api: context.DevicePhotoSave, downloads, toasts, storage, context };
}
const photo = () => new File([new Uint8Array([1, 2, 3])], 'capture_1.jpg', { type: 'image/jpeg', lastModified: new Date(2026, 11, 9, 9, 53, 7).getTime() });

test('mặc định TẮT: chụp không gom, không lưu', async () => {
  const { api, downloads } = load();
  assert.equal(api.enabled(), false);
  assert.equal(api.collect(photo(), {}), false);
  assert.equal(await api.flush(), 'none');
  assert.equal(downloads.length, 0);
});

test('bật: gom ảnh khi chụp, bấm Xong lưu MỘT lần qua hộp chia sẻ; tên có biển số + hạng mục + ngày giờ', async () => {
  const shared = [];
  const { api, downloads, storage } = load({}, { canShare: () => true, share: async d => { shared.push(d); } });
  api.setEnabled(true);
  assert.equal(storage['tasco-save-photo-to-device'], '1');
  const a = photo(), b = photo(), ctx = api.currentContext(0);
  assert.equal(api.collect(a, ctx), true);
  assert.equal(api.collect(a, ctx), false);            // cùng 1 file: không gom lại
  assert.equal(api.collect(b, ctx), true);
  assert.equal(api.pendingCount(), 2);
  assert.equal(downloads.length, 0);                   // chưa bấm Xong thì chưa lưu gì
  assert.equal(await api.flush(), 'share');
  assert.equal(shared.length, 1);                      // 1 lần chia sẻ cho cả 2 ảnh
  assert.equal(shared[0].files.length, 2);
  assert.match(shared[0].files[0].name, /^TASCO_48H02936_Anh_4_goc_cheo_tem_dang_kiem_20261209-095307_\d\d\.jpg$/);
  assert.notEqual(shared[0].files[0].name, shared[0].files[1].name);
  assert.equal(api.pendingCount(), 0);
});

test('đóng hộp chia sẻ (AbortError) thì dừng, không tải lại; huỷ ảnh thì bỏ gom', async () => {
  const { api, downloads } = load({ 'tasco-save-photo-to-device': '1' }, { canShare: () => true, share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } });
  api.collect(photo(), {});
  assert.equal(await api.flush(), 'cancel');
  assert.equal(downloads.length, 0);
  api.collect(photo(), {});
  api.discard();
  assert.equal(api.pendingCount(), 0);
  assert.equal(await api.flush(), 'none');
});

test('không có chia sẻ ảnh: dùng 1 file ZIP cho cả đợt; không có JSZip: tải từng ảnh', async () => {
  const zipped = [];
  const a = load({ 'tasco-save-photo-to-device': '1' }, {});
  a.context.JSZip = class { constructor() { this.n = []; } file(name) { this.n.push(name); } async generateAsync() { zipped.push(this.n); return new Blob(['z']); } };
  a.api.collect(photo(), a.api.currentContext(0)); a.api.collect(photo(), a.api.currentContext(0));
  assert.equal(await a.api.flush(), 'zip');
  assert.equal(zipped[0].length, 2);
  assert.equal(a.downloads.length, 1);
  assert.match(a.downloads[0], /^TASCO_48H02936_\d{8}-\d{6}\.zip$/);
  const b = load({ 'tasco-save-photo-to-device': '1' }, {});
  b.api.collect(photo(), {}); b.api.collect(photo(), {});
  assert.equal(await b.api.flush(), 'files');
  assert.equal(b.downloads.length, 2);
});

test('camera hệ thống: saveMany lưu một lần cho cả lượt chọn; tắt thì bỏ qua', () => {
  const shared = [];
  const on = load({ 'tasco-save-photo-to-device': '1' }, { canShare: () => true, share: async d => { shared.push(d); } });
  assert.equal(on.api.saveMany([photo(), photo(), null, 'abc'], {}), 2);
  assert.equal(shared.length, 1);
  assert.equal(load().api.saveMany([photo()], {}), 0);
});
