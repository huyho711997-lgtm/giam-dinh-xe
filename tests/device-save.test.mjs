import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(storage = {}) {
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
    localActiveCaseNode: { idCa: 'CASE_1', bienSoXe: '48H02936' },
    localActiveRequestedItems: [{ tenHangMuc: 'Ảnh 4 góc chéo, tem đăng kiểm' }]
  });
  vm.runInContext(fs.readFileSync(new URL('../js/features/evidence/device-save.js', import.meta.url), 'utf8'), context);
  return { api: context.DevicePhotoSave, downloads, toasts, storage };
}
const photo = () => new File([new Uint8Array([1, 2, 3])], 'capture_1.jpg', { type: 'image/jpeg', lastModified: new Date(2026, 11, 9, 9, 53, 7).getTime() });

test('mặc định TẮT: chụp không tải ảnh về máy', () => {
  const { api, downloads } = load();
  assert.equal(api.enabled(), false);
  assert.equal(api.save(photo(), {}), false);
  assert.equal(downloads.length, 0);
});

test('bật: lưu mỗi ảnh một lần, tên có biển số + hạng mục + ngày giờ, không trùng tên khi chụp liên tiếp', () => {
  const { api, downloads, storage } = load();
  api.setEnabled(true);
  assert.equal(storage['tasco-save-photo-to-device'], '1');
  const a = photo(), b = photo();
  const ctx = api.currentContext(0);
  assert.equal(api.save(a, ctx), true);
  assert.equal(api.save(a, ctx), false);          // cùng 1 file đi qua nhánh khác: không lưu lại
  assert.equal(api.save(b, ctx), true);
  assert.equal(downloads.length, 2);
  assert.match(downloads[0], /^TASCO_48H02936_Anh_4_goc_cheo_tem_dang_kiem_20261209-095307_\d\d\.jpg$/);
  assert.notEqual(downloads[0], downloads[1]);
});

test('nhớ lựa chọn theo thiết bị, tắt lại thì ngừng lưu; bỏ qua giá trị không phải ảnh', () => {
  const { api, downloads } = load({ 'tasco-save-photo-to-device': '1' });
  assert.equal(api.enabled(), true);
  assert.equal(api.saveMany([photo(), photo(), null, 'abc'], api.currentContext(0)), 2);
  api.toggle();
  assert.equal(api.enabled(), false);
  assert.equal(api.save(photo(), {}), false);
  assert.equal(downloads.length, 2);
});
