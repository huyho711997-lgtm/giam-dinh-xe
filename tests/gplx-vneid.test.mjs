import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

// TASK-050: quy định mới cần GPLX tích hợp trên VNeID/VNeTraffic thể hiện điểm GPLX.
test('mẫu hồ sơ mới dùng hạng mục GPLX trên VNeID/VNeTraffic có điểm', () => {
  const s = source('js/features/claims/creation-form.js');
  assert.match(s, /'Giấy phép lái xe trên VNeID\/VNeTraffic \(có điểm\)'/);
  assert.doesNotMatch(s, /'Giấy phép lái xe \(2 mặt\)'/);
});

test('trang garage hiện hướng dẫn chụp màn hình có điểm chỉ cho hạng mục mẫu mới', () => {
  const s = source('js/features/workshop/app-flow.js');
  const c = {}; vm.createContext(c);
  vm.runInContext(s.slice(s.indexOf('function gaItemGuide'), s.indexOf('function gaStep')) + '\nthis.g = gaItemGuide;', c);
  assert.match(c.g('Giấy phép lái xe trên VNeID/VNeTraffic (có điểm)'), /VNeID hoặc VNeTraffic.*số điểm còn lại/);
  assert.equal(c.g('Giấy phép lái xe (2 mặt)'), '', 'hồ sơ cũ giữ nguyên');
  assert.equal(c.g('Cản trước'), '');
  assert.match(s, /gaItemGuide\(item\.tenHangMuc\) \? `<p class="ga-step-guide">/);
});

test('OCR giấy tờ nhận cả ảnh màn hình GPLX trên VNeID/VNeTraffic', () => {
  assert.match(source('js/features/documents/accident-notice.js'), /gplx \(thẻ GPLX hoặc ảnh chụp màn hình GPLX trên ứng dụng VNeID\/VNeTraffic\)/);
});
