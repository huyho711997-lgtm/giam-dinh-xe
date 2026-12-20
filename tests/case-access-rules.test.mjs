// Giả lập tối giản luật Realtime Database (cascade .write/.read, .validate trên nút ghi và con của nó)
// để kiểm tra các kịch bản tấn công chính. Không thay thế Firebase Emulator, nhưng bắt được lỗi logic trong biểu thức rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const RULES = JSON.parse(fs.readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')).rules;
String.prototype.matches = function (re) { return re.test(String(this)); };

const parts = path => String(path).split('/').filter(Boolean);
const getAt = (tree, keys) => keys.reduce((node, key) => (node && typeof node === 'object') ? node[key] : undefined, tree);
function setAt(tree, keys, value) {
  const copy = JSON.parse(JSON.stringify(tree || {}));
  if (!keys.length) return value;
  let node = copy;
  keys.slice(0, -1).forEach(key => { if (!node[key] || typeof node[key] !== 'object') node[key] = {}; node = node[key]; });
  if (value === null || value === undefined) delete node[keys.at(-1)]; else node[keys.at(-1)] = value;
  return copy;
}
class Snap {
  constructor(tree, keys) { this.tree = tree; this.keys = keys; }
  get raw() { return getAt(this.tree, this.keys); }
  child(path) { return new Snap(this.tree, [...this.keys, ...parts(path)]); }
  val() { const value = this.raw; return value === undefined ? null : value; }
  exists() { return this.raw !== undefined && this.raw !== null; }
  hasChildren(names) { const value = this.raw; return !!value && typeof value === 'object' && (!names || names.every(name => value[name] !== undefined)); }
  numChildren() { const value = this.raw; return value && typeof value === 'object' ? Object.keys(value).length : 0; }
  isString() { return typeof this.raw === 'string'; }
  isNumber() { return typeof this.raw === 'number'; }
  isBoolean() { return typeof this.raw === 'boolean'; }
}
function evaluate(expression, ctx) {
  if (typeof expression === 'boolean') return expression;
  const names = ['auth', 'root', 'data', 'newData', 'now', ...Object.keys(ctx.vars)];
  try { return !!new Function(...names, 'return (' + expression + ');')(ctx.auth, new Snap(ctx.oldRoot, []), new Snap(ctx.oldRoot, ctx.keys), new Snap(ctx.newRoot, ctx.keys), Date.now(), ...Object.values(ctx.vars)); } catch (_) { return false; }
}
// Tìm nút luật cho khoá: ưu tiên khoá tường minh, không có thì dùng khoá "$biến".
function step(rule, key, vars) {
  if (rule[key] && typeof rule[key] === 'object') return {rule: rule[key], vars};
  const wild = Object.keys(rule).find(name => name.startsWith('$'));
  return wild ? {rule: rule[wild], vars: {...vars, [wild]: key}} : null;
}
function ruleAt(keys) {
  let rule = RULES, vars = {};
  for (const key of keys) { const next = step(rule, key, vars); if (!next) return null; ({rule, vars} = next); }
  return {rule, vars};
}
function allowed(kind, auth, keys, oldRoot, newRoot) {
  let rule = RULES, vars = {};
  const check = () => rule['.' + kind] !== undefined && evaluate(rule['.' + kind], {auth, keys: here, oldRoot, newRoot, vars});
  let here = [];
  if (check()) return true;
  for (const key of keys) {
    const next = step(rule, key, vars);
    if (!next) return false;
    ({rule, vars} = next); here = [...here, key];
    if (check()) return true;
  }
  return false;
}
function validates(auth, keys, oldRoot, newRoot) {
  const found = ruleAt(keys);
  if (!found) return true;
  const walk = (rule, vars, here) => {
    if (rule['.validate'] !== undefined && getAt(newRoot, here) !== undefined && !evaluate(rule['.validate'], {auth, keys: here, oldRoot, newRoot, vars})) return false;
    const value = getAt(newRoot, here);
    if (!value || typeof value !== 'object') return true;
    return Object.keys(value).every(key => { const next = step(rule, key, vars); return !next || walk(next.rule, next.vars, [...here, key]); });
  };
  return walk(found.rule, found.vars, keys);
}
const canWrite = (auth, path, value, db) => { const keys = parts(path), next = setAt(db, keys, value); return allowed('write', auth, keys, db, next) && validates(auth, keys, db, next); };
const canRead = (auth, path, db) => allowed('read', auth, parts(path), db, db);

const profile = (role = 'Giám định viên', extra = {}) => ({profile: {displayName: 'A', role, department: 'X', ...extra}});
const asUser = uid => ({uid, token: {email: uid + '@x.vn'}});
const DB = {
  users: {
    admin1: profile('Admin'),
    gdv1: profile(),                                                        // chưa có permissions → mặc định được xoá như ứng dụng
    gdv2: profile('Giám định viên', {permissions: {list: {view: true, edit: true, delete: false}}}),
    del1: profile('Giám định viên', {permissions: {list: {view: true, delete: true}}})
  },
  cases: {
    open1: {idCa: 'open1', trangThai: 'Chờ điền', bienSo: '47A12345', nguoiTao: {uid: 'gdv2'}, thongTinTaiNan: {chuXe: 'Nguyễn Văn A', sdt: '0900000000'}},
    done1: {idCa: 'done1', trangThai: 'Đã điền', bienSo: '47A99999', nguoiTao: {uid: 'gdv1'}, thongTinTaiNan: {chuXe: 'Trần Thị B'}}
  }
};

test('tài khoản tự đăng ký (không có hồ sơ người dùng) không đọc danh sách và không sửa/xoá hồ sơ giám định', () => {
  const s = asUser('stranger');
  assert.equal(canRead(s, 'cases', DB), false, 'không liệt kê toàn bộ hồ sơ');
  assert.equal(canRead(s, 'cases/done1', DB), false, 'không đọc hồ sơ đã hoàn thành');
  assert.equal(canWrite(s, 'cases/open1/bienSo', 'HACK', DB), false);
  assert.equal(canWrite(s, 'cases/open1', null, DB), false, 'không xoá');
  assert.equal(canWrite(s, 'cases/new1', {idCa: 'new1', trangThai: 'Chờ điền'}, DB), false, 'không tạo hồ sơ');
});

test('giám định viên có hồ sơ người dùng vẫn đọc, tạo, sửa hồ sơ như cũ', () => {
  const g = asUser('gdv2');
  assert.equal(canRead(g, 'cases', DB), true);
  assert.equal(canRead(g, 'cases/done1', DB), true, 'xem kết quả hồ sơ đã hoàn thành');
  assert.equal(canWrite(g, 'cases/new1', {idCa: 'new1', trangThai: 'Chờ điền', nguoiTao: {uid: 'gdv2'}}, DB), true);
  assert.equal(canWrite(g, 'cases/done1/thongTinTaiNan/chuXe', 'Tên mới', DB), true);
  assert.equal(canWrite(g, 'cases/done1/aiKiemTraHoSo', {at: 1}, DB), true, 'app điện thoại lưu kết quả AI kiểm tra');
  assert.equal(canWrite(g, 'cases/done1/trangThai', 'Chờ điền', DB), true, 'trả lại hồ sơ cho garage');
});

test('xoá hồ sơ chỉ theo quyền: quản trị viên, quyền Xóa danh sách, hoặc người tạo hồ sơ', () => {
  assert.equal(canWrite(asUser('admin1'), 'cases/open1', null, DB), true, 'quản trị viên');
  assert.equal(canWrite(asUser('del1'), 'cases/done1', null, DB), true, 'được cấp quyền Xóa');
  assert.equal(canWrite(asUser('gdv1'), 'cases/open1', null, DB), true, 'chưa phân quyền chi tiết: giữ hành vi cũ của ứng dụng');
  assert.equal(canWrite(asUser('gdv2'), 'cases/done1', null, DB), false, 'bị tắt quyền Xóa, không phải người tạo');
  assert.equal(canWrite(asUser('gdv2'), 'cases/open1', null, DB), true, 'người tạo xoá hồ sơ của mình (app điện thoại)');
});

test('link garage (chưa đăng nhập) chỉ đọc được hồ sơ còn mở; gửi xong là đóng', () => {
  assert.equal(canRead(null, 'cases/open1', DB), true, 'garage đang chụp ảnh');
  assert.equal(canRead(null, 'cases/done1', DB), false, 'hồ sơ đã hoàn thành không còn lộ qua link cũ');
  assert.equal(canRead(null, 'cases/done1/thongTinTaiNan', DB), false);
  assert.equal(canRead(null, 'cases/missing', DB), true, 'mã không tồn tại vẫn trả về rỗng để báo "không hợp lệ"');
  assert.equal(canRead(null, 'cases', DB), false, 'không liệt kê hồ sơ');
  // các thao tác ghi của garage giữ nguyên
  assert.equal(canWrite(null, 'cases/open1/hangMucYeuCauAnh/0/hinhAnhGarage', ['https://res.cloudinary.com/x/image/upload/a.jpg'], DB), true);
  assert.equal(canWrite(null, 'cases/open1/hinhAnh', ['a'], DB), true);
  assert.equal(canWrite(null, 'cases/open1/trangThai', 'Đã điền', DB), true, 'garage bấm Gửi');
  assert.equal(canWrite(null, 'cases/open1', null, DB), false, 'garage không xoá hồ sơ');
  assert.equal(canWrite(null, 'cases/open1/bienSo', 'HACK', DB), false);
  // garage trả lại (staff mở lại) → link đọc lại được
  const reopened = {...DB, cases: {...DB.cases, done1: {...DB.cases.done1, trangThai: 'Chờ điền'}}};
  assert.equal(canRead(null, 'cases/done1', reopened), true);
});
