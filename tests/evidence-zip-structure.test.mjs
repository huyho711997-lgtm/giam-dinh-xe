import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../js/features/evidence/downloads.js', import.meta.url), 'utf8');
function load() {
  const ctx = {console};
  vm.createContext(ctx);
  vm.runInContext(src.slice(src.indexOf('function removeVietnameseTones'), src.indexOf('async function downloadSingleCategoryZip') > 0 ? src.indexOf('async function downloadSingleCategoryZip') : src.indexOf('const ZIP_GROUP_FOLDERS')), ctx);
  vm.runInContext(src.slice(src.indexOf('const ZIP_GROUP_FOLDERS'), src.indexOf('async function downloadAllCategoriesZip')), ctx);
  return ctx;
}
const urlsOf = item => item.urls || [];
const items = [
  {tenHangMuc: 'Cà vẹt xe (2 mặt)', g: 'documents', urls: ['a.jpg', 'b.png?x=1']},
  {tenHangMuc: 'Ảnh 4 góc chéo', g: 'overall', urls: ['c.jpg']},
  {tenHangMuc: 'Cản trước', g: 'damages', urls: ['d.jpg', 'e.jpg']},
  {tenHangMuc: 'Cản trước', g: 'damages', urls: ['f.jpg']},          // trùng tên trong cùng nhóm
  {tenHangMuc: 'Cà vẹt xe (2 mặt)', g: 'overall', urls: ['g.jpg']},   // trùng tên nhưng khác nhóm → không cần đổi tên
  {tenHangMuc: 'Chưa có ảnh', g: 'damages', urls: []},
  {tenHangMuc: 'Nhóm lạ', g: 'khac', urls: ['h.jpg']}
];
const j = v => JSON.parse(JSON.stringify(v));

test('ZIP gom thành 3 thư mục lớn theo thứ tự, mỗi hạng mục một thư mục con', () => {
  const c = load(), plan = j(c.buildEvidenceZipPlan(items, item => item.g, urlsOf, c.removeVietnameseTones));
  const paths = plan.map(p => p.path);
  assert.deepEqual(paths.filter(p => p.startsWith('01_tong_the/')), ['01_tong_the/anh_4_goc_cheo/anh_4_goc_cheo_01', '01_tong_the/ca_vet_xe_2_mat/ca_vet_xe_2_mat_01']);
  assert.deepEqual(paths.filter(p => p.startsWith('02_giay_to/')), ['02_giay_to/ca_vet_xe_2_mat/ca_vet_xe_2_mat_01', '02_giay_to/ca_vet_xe_2_mat/ca_vet_xe_2_mat_02']);
  assert.ok(paths.includes('03_anh_ton_that/can_truoc/can_truoc_01') && paths.includes('03_anh_ton_that/can_truoc/can_truoc_02'));
  assert.ok(paths.includes('03_anh_ton_that/can_truoc_2/can_truoc_01'), 'hạng mục trùng tên trong cùng nhóm được tách thư mục, không đè ảnh');
  assert.ok(paths.includes('03_anh_ton_that/nhom_la/nhom_la_01'), 'nhóm không nhận diện được → Ảnh tổn thất');
  assert.equal(new Set(paths).size, paths.length, 'không có đường dẫn trùng');
});

test('bỏ hạng mục chưa có ảnh; không tạo thư mục nhóm rỗng', () => {
  const c = load(), plan = j(c.buildEvidenceZipPlan([{tenHangMuc: 'A', urls: []}, {tenHangMuc: 'Giấy phép lái xe', g: 'documents', urls: ['x.jpg']}], item => item.g, urlsOf, c.removeVietnameseTones));
  assert.deepEqual(plan.map(p => p.path), ['02_giay_to/giay_phep_lai_xe/giay_phep_lai_xe_01']); assert.deepEqual(j(c.buildEvidenceZipPlan([], () => '', urlsOf, c.removeVietnameseTones)), []);
});

test('downloadAllCategoriesZip dùng kế hoạch mới và vẫn giữ đuôi ảnh', () => {
  const body = src.slice(src.indexOf('async function downloadAllCategoriesZip'));
  assert.match(body, /buildEvidenceZipPlan\(/); assert.match(body, /getCategoryGroupInfo\(item\.tenHangMuc, !!item\.taoBoiGara, item\)\.key/);
  assert.match(body, /zip\.file\(`\$\{entry\.path\}\.\$\{match \? match\[1\]\.toLowerCase\(\) : 'jpg'\}`, blob\)/);
});
