import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as W from '../scripts/ocr-worker.mjs';

// TASK-052: tên mục giấy tờ theo TPAX phải được trang garage và worker OCR nhận là giấy tờ; tên cũ vẫn nhận.
function extractFunction(file, name) {
  const src = fs.readFileSync(file, 'utf8'), start = src.indexOf('function ' + name);
  let depth = 0, i = src.indexOf('{', start);
  for (let j = i; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) return src.slice(start, j + 1); }
  throw new Error('không tìm thấy ' + name);
}
const ctx = {}; vm.createContext(ctx);
const portalSrc = fs.readFileSync('js/features/workshop/portal.js', 'utf8');
const docWords = portalSrc.match(/const DOCUMENT_WORDS = \[[^\]]*\];/)[0];
vm.runInContext(docWords + '\n' + ['normalizeVietnameseText', 'isDocumentName', 'isOverallName'].map(n => extractFunction(n === 'normalizeVietnameseText' ? 'js/features/claims/ocr.js' : 'js/features/workshop/portal.js', n)).join('\n')
  + '\n' + extractFunction('js/features/workshop/portal.js', 'getCategoryGroupInfo') + '\nthis.cat = getCategoryGroupInfo;', ctx);

const CASES = [
  ['Đăng ký xe (2 mặt)', 'documents'], ['Đăng ký xe', 'documents'], ['Bằng lái xe', 'documents'], ['Đăng kiểm xe', 'documents'],
  ['Tem đăng kiểm', 'overall'], ['Số khung', 'overall'], ['Thông số lốp', 'overall'],
  // tên cũ vẫn đúng nhóm
  ['Cà vẹt xe (2 mặt)', 'documents'], ['Sổ đăng kiểm xe', 'documents'], ['Giấy phép lái xe trên VNeID/VNeTraffic (có điểm)', 'documents'],
  ['Tem đăng kiểm xe', 'overall'], ['Số khung xe (VIN)', 'overall'], ['Hình ảnh tổng thể xe (4 góc chéo)', 'overall'], ['Căn cước công dân (2 mặt)', 'documents'],
  ['Cản trước', 'damages'],
  // TASK-053: tên mục TPAX app mobile cho đổi tên thẻ (b127)
  ['Đăng ký xe - Mặt sau', 'documents'], ['Bằng lái xe - Mặt sau', 'documents'], ['Đăng kiểm xe - Mặt sau', 'documents'], ['Giấy chứng nhận bảo hiểm', 'documents'],
  ['Thông báo tai nạn và yêu cầu bồi thường', 'documents'], ['Bản tường trình của lái xe', 'documents'], ['Biên bản giám định', 'documents'], ['Báo giá/dự toán sửa chữa', 'documents'],
  ['Toàn cảnh, hiện trường', 'overall'], ['Số máy', 'overall'],
  ['Đèn pha trái', 'damages'], ['Kính chắn gió trước', 'damages'], ['Lốp trước trái', 'damages']
];

test('trang garage xếp đúng nhóm theo tên TPAX và tên cũ (không kèm phanLoai)', () => {
  for (const [name, key] of CASES) assert.equal(ctx.cat(name).key, key, name);
});
test('worker OCR chọn ảnh giấy tờ khớp trang garage', () => {
  for (const [name] of CASES) assert.equal(W.isDocumentItem({tenHangMuc: name}), ctx.cat(name).key === 'documents', name);
});
test('bộ mẫu hồ sơ mới theo tên mục TPAX', () => {
  const src = fs.readFileSync('js/features/claims/creation-form.js', 'utf8');
  for (const n of ['Đăng ký xe (2 mặt)', 'Đăng kiểm xe', 'Tem đăng kiểm', 'Số khung', 'Thông số lốp', 'Giấy phép lái xe trên VNeID/VNeTraffic (có điểm)']) assert.ok(src.includes(`'${n}'`), n);
  assert.ok(!src.includes("'Tem đăng kiểm xe'") && !src.includes("'Số khung xe (VIN)'"));
});
