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
const DB = {
  users: {admin1: profile('Admin'), admin2: profile('Giám định viên', {permissions: {users: {admin: true}}}), gdv1: profile(), gdv2: profile()},
  pending_claims: {c1: {bienSo: '47A1'}},
  cases: {k1: {trangThai: 'Chờ'}}
};
const asUser = uid => ({uid, token: {email: uid + '@x.vn'}});

test('biên bản hiện trường độc lập chỉ thuộc tài khoản đã đăng nhập', () => {
  const path='standalone_scene_reports/gdv1/report1';
  const report={updatedAt:1, data:{plate:'47A12345'}, map:{latitude:12.7,longitude:108.0}};
  assert.equal(canWrite(asUser('gdv1'),path,report,DB),true);
  assert.equal(canRead(asUser('gdv1'),path,DB),true);
  assert.equal(canRead(asUser('gdv2'),path,DB),false);
  assert.equal(canWrite(asUser('gdv2'),path,report,DB),false);
  assert.equal(canRead(null,path,DB),false);
  assert.equal(canWrite(asUser('stranger'),'standalone_scene_reports/stranger/report1',report,DB),false);
  assert.equal(canRead(asUser('gdv1'),'standalone_scene_reports',DB),false);
});

test('người dùng thường KHÔNG tự nâng mình thành quản trị viên', () => {
  const gdv = asUser('gdv1');
  assert.equal(canWrite(gdv, 'users/gdv1/profile', {...DB.users.gdv1.profile, role: 'Admin'}, DB), false, 'ghi cả hồ sơ với role Admin');
  assert.equal(canWrite(gdv, 'users/gdv1/profile', {...DB.users.gdv1.profile, role: 'admin'}, DB), false);
  assert.equal(canWrite(gdv, 'users/gdv1/profile', {...DB.users.gdv1.profile, role: ' ADMIN '}, DB), false, 'biến thể hoa/khoảng trắng');
  assert.equal(canWrite(gdv, 'users/gdv1/profile/role', 'Admin', DB), false, 'chỉ ghi trường role');
  assert.equal(canWrite(gdv, 'users/gdv1/profile/permissions/users/admin', true, DB), false, 'cấp quyền users.admin');
  assert.equal(canWrite(gdv, 'users/gdv1/profile', {...DB.users.gdv1.profile, permissions: {users: {admin: true}}}, DB), false);
  assert.equal(canWrite(gdv, 'users/gdv1/profile/isAdmin', true, DB), false);
  assert.equal(canWrite(gdv, 'users/gdv1', {profile: {...DB.users.gdv1.profile, role: 'Admin'}}, DB), false, 'ghi cả nút users/uid');
  assert.equal(canWrite(gdv, 'users', {gdv1: {profile: {role: 'Admin'}}}, DB), false, 'ghi cả nút users');
});

test('người dùng thường vẫn sửa được hồ sơ cá nhân, cài đặt và bộ lọc yêu thích của chính mình', () => {
  const gdv = asUser('gdv1');
  assert.equal(canWrite(gdv, 'users/gdv1/profile', {...DB.users.gdv1.profile, displayName: 'Tên mới', role: 'Trưởng nhóm', phone: '090'}, DB), true);
  assert.equal(canWrite(gdv, 'users/gdv1/profile/email', 'a@b.c', DB), true);
  assert.equal(canWrite(gdv, 'users/gdv1/settings/weeklyReportCols', ['a'], DB), true);
  assert.equal(canWrite(gdv, 'users/gdv1/favorite_filters/f1', {name: 'x'}, DB), true);
  assert.equal(canWrite(gdv, 'users/gdv2/profile/displayName', 'Hack', DB), false, 'không sửa hồ sơ người khác');
  assert.equal(canWrite(gdv, 'users/gdv2/settings/x', 1, DB), false);
});

test('quản trị viên quản lý người dùng; quản trị viên giữ nguyên quyền khi tự lưu hồ sơ', () => {
  const admin = asUser('admin1');
  assert.equal(canWrite(admin, 'users/gdv1/profile', {...DB.users.gdv1.profile, role: 'Admin'}, DB), true);
  assert.equal(canWrite(admin, 'users/newuid/profile', {displayName: 'Mới', role: 'Giám định viên'}, DB), true, 'tạo hồ sơ cho tài khoản mới');
  assert.equal(canWrite(admin, 'users/gdv2', null, DB), true, 'xoá người dùng');
  assert.equal(canWrite(admin, 'users/admin1/profile', {...DB.users.admin1.profile, displayName: 'Đổi tên'}, DB), true);
  assert.equal(canWrite(asUser('admin2'), 'users/gdv1/profile/role', 'Admin', DB), true, 'quản trị qua permissions.users.admin');
});

test('tài khoản chưa có hồ sơ (tự đăng ký) không tự tạo hồ sơ và không đọc/ghi dữ liệu nghiệp vụ', () => {
  const stranger = asUser('stranger');
  assert.equal(canWrite(stranger, 'users/stranger/profile', {displayName: 'x', role: 'Giám định viên'}, DB), false, 'không tự tạo hồ sơ');
  assert.equal(canWrite(stranger, 'users/stranger/profile', {displayName: 'x', role: 'Admin'}, DB), false);
  assert.equal(canRead(stranger, 'pending_claims', DB), false);
  assert.equal(canWrite(stranger, 'pending_claims/c1/bienSo', 'HACK', DB), false);
  assert.equal(canWrite(stranger, 'accounting_transfers/t1', {a: 1}, DB), false);
  assert.equal(canRead(stranger, 'users/gdv1/profile', DB), true, 'tài khoản đăng nhập đọc được hồ sơ của chính mình để tải thông tin');
});

test('người dùng có hồ sơ vẫn dùng dữ liệu nghiệp vụ bình thường', () => {
  const gdv = asUser('gdv1');
  assert.equal(canRead(gdv, 'pending_claims', DB), true);
  assert.equal(canWrite(gdv, 'pending_claims/c1/status', 'x', DB), true);
  assert.equal(canWrite(gdv, 'field_reimbursements/b1', {a: 1}, DB), true);
  assert.equal(canWrite(gdv, 'user_chats/gdv1', {updatedAt: 1, messages: []}, DB), true);
  assert.equal(canWrite(gdv, 'user_chats/gdv2', {updatedAt: 1, messages: []}, DB), false);
});

test('các nhánh chỉ dành cho quản trị viên không còn bị vượt quyền', () => {
  assert.equal(canWrite(asUser('gdv1'), 'doc_library/d1', {meta: {ten: 'x', trangThai: 'dang_hieu_luc'}, chunks: [{t: 't', x: 'x'}], createdAt: 1}, DB), false);
  assert.equal(canWrite(asUser('admin1'), 'doc_library/d1', {meta: {ten: 'x', trangThai: 'dang_hieu_luc'}, chunks: [{t: 't', x: 'x'}], createdAt: 1}, DB), true);
  assert.equal(canRead(asUser('gdv1'), 'claim_import_history', DB), false);
  assert.equal(canRead(asUser('admin1'), 'claim_import_history', DB), true);
});

test('cổng gara (chưa đăng nhập) giữ nguyên hành vi hiện có', () => {
  assert.equal(canRead(null, 'cases/k1', DB), true);
  assert.equal(canWrite(null, 'cases/k1/hinhAnh', ['a'], DB), true);
  assert.equal(canWrite(null, 'cases/k1/bienSo', 'HACK', DB), false);
  assert.equal(canWrite(null, 'pending_claims/c1/bienSo', 'HACK', DB), false);
  assert.equal(canWrite(null, 'users/gdv1/profile/role', 'Admin', DB), false);
});

test('garage chỉ sửa các trường giấy tờ cho hồ sơ đang mở', () => {
  const fields = ['dkSo', 'dkFrom', 'dkTo', 'driver', 'gplxSo', 'gplxHang', 'gplxFrom', 'gplxTo'];
  for (const key of fields) {
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/${key}`, 'Giá trị', DB), true, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/${key}`, null, DB), true, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/_xoa/${key}`, true, DB), true, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/_xoa/${key}`, null, DB), true, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/${key}`, 'x'.repeat(201), DB), false, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/${key}`, {bad: true}, DB), false, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/_xoa/${key}`, 'true', DB), false, key);
    const locked = {...DB, cases: {k1: {trangThai: 'Đã điền'}}};
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/${key}`, 'x', locked), false, key);
    assert.equal(canWrite(null, `cases/k1/thongTinTaiNan/_xoa/${key}`, true, locked), false, key);
    assert.equal(canWrite(null, `cases/missing/thongTinTaiNan/${key}`, 'x', DB), false, key);
  }
  assert.equal(canWrite(null, 'cases/k1/thongTinTaiNan', {dkSo: 'x', driver: 'x'}, DB), false);
  assert.equal(canWrite(null, 'cases/k1/thongTinTaiNan/_xoa', {dkSo: true}, DB), false);
  assert.equal(canWrite(null, 'cases/k1/thongTinTaiNan/bienSo', 'x', DB), false);
  assert.equal(canWrite(null, 'cases/k1/thongTinTaiNan/_xoa/bienSo', true, DB), false);
});

test('garage chưa đăng nhập không thể sửa ảnh hoặc trạng thái sau khi hoàn thành', () => {
  const db = {...DB, cases:{k1:{trangThai:'Đã điền',hinhAnh:['old'],hangMucYeuCauAnh:[{tenHangMuc:'A'}]}}};
  assert.equal(canWrite(null, 'cases/k1/hinhAnh', ['new'], db), false);
  assert.equal(canWrite(null, 'cases/k1/hangMucYeuCauAnh', [], db), false);
  assert.equal(canWrite(null, 'cases/k1/trangThai', 'Chờ điền', db), false);
});

test('contact_directory: ghi theo quyền Thêm / Sửa / Xóa của từng người dùng', () => {
  const rec = {hoTen: 'Võ Hoàng Việt', maNv: 'TIC2125', sdt: '0981236966', email: 'viet.vh@baohiemtasco.vn', updatedAt: 1};
  const perm = contacts => profile('Giám định viên', {permissions: {contacts}});
  const db = {...DB, contact_directory: {TIC2125: rec}, users: {...DB.users, adder: perm({view: true, add: true}), editor: perm({view: true, edit: true}), remover: perm({view: true, delete: true}), viewer: perm({view: true})}};
  const newRec = {...rec, hoTen: 'Người Mới', maNv: 'TIC9999'};
  // Chỉ có quyền Thêm
  assert.equal(canWrite(asUser('adder'), 'contact_directory/TIC9999', newRec, db), true, 'thêm liên hệ mới');
  assert.equal(canWrite(asUser('adder'), 'contact_directory/TIC2125', {...rec, sdt: '0900000000'}, db), false, 'không sửa liên hệ đã có');
  assert.equal(canWrite(asUser('adder'), 'contact_directory/TIC2125', null, db), false, 'không xóa');
  // Chỉ có quyền Sửa
  assert.equal(canWrite(asUser('editor'), 'contact_directory/TIC2125', {...rec, sdt: '0900000000'}, db), true, 'sửa liên hệ đã có');
  assert.equal(canWrite(asUser('editor'), 'contact_directory/TIC9999', newRec, db), false, 'không thêm mới');
  assert.equal(canWrite(asUser('editor'), 'contact_directory/TIC2125', null, db), false, 'không xóa');
  // Chỉ có quyền Xóa
  assert.equal(canWrite(asUser('remover'), 'contact_directory/TIC2125', null, db), true, 'xóa liên hệ');
  assert.equal(canWrite(asUser('remover'), 'contact_directory/TIC2125', {...rec, sdt: '0900000000'}, db), false, 'không sửa');
  assert.equal(canWrite(asUser('remover'), 'contact_directory/TIC9999', newRec, db), false, 'không thêm');
  // Chỉ xem / không có quyền riêng: không ghi được gì; không xóa hàng loạt cả nút cha
  assert.equal(canWrite(asUser('viewer'), 'contact_directory/TIC9999', newRec, db), false);
  assert.equal(canWrite(asUser('gdv1'), 'contact_directory/TIC9999', newRec, db), false);
  assert.equal(canWrite(asUser('adder'), 'contact_directory', null, db), false, 'xóa cả danh bạ');
  assert.equal(canWrite(asUser('adder'), 'contact_directory', {TIC9999: newRec}, db), false, 'ghi đè cả danh bạ');
  // Dữ liệu vẫn phải hợp lệ dù có quyền
  assert.equal(canWrite(asUser('adder'), 'contact_directory/TIC9999', {...newRec, extra: 'x'}, db), false);
  assert.equal(canWrite(asUser('adder'), 'contact_directory/TIC9999', {maNv: 'x'}, db), false);
  // Admin vẫn ghi mọi thứ
  assert.equal(canWrite(asUser('admin1'), 'contact_directory/TIC2125', null, db), true);
  assert.equal(canWrite(asUser('admin2'), 'contact_directory/TIC9999', newRec, db), true);
});

test('permissions.contacts: người dùng KHÔNG tự cấp quyền Danh bạ cho mình, quản trị viên thì được', () => {
  const perm = contacts => profile('Giám định viên', {permissions: {contacts}});
  const db = {...DB, users: {...DB.users, editor: perm({view: true, edit: true})}};
  const gdv = asUser('gdv1');
  assert.equal(canWrite(gdv, 'users/gdv1/profile/permissions/contacts/edit', true, db), false, 'tự bật quyền Sửa');
  assert.equal(canWrite(gdv, 'users/gdv1/profile/permissions/contacts/add', true, db), false);
  assert.equal(canWrite(gdv, 'users/gdv1/profile/permissions/contacts/delete', true, db), false);
  assert.equal(canWrite(gdv, 'users/gdv1/profile', {...DB.users.gdv1.profile, permissions: {contacts: {delete: true}}}, db), false, 'ghi cả hồ sơ kèm quyền');
  assert.equal(canWrite(gdv, 'users/gdv1/profile/permissions/contacts/edit', false, db), true, 'tự hạ quyền thì được');
  assert.equal(canWrite(gdv, 'users/gdv1/profile/permissions/contacts/tuy_y', true, db), false, 'khóa lạ');
  // Người đang có quyền Sửa lưu lại hồ sơ cá nhân (giữ nguyên quyền) vẫn được; nhưng không tự thêm quyền Xóa
  assert.equal(canWrite(asUser('editor'), 'users/editor/profile', {...db.users.editor.profile, displayName: 'Tên mới'}, db), true);
  assert.equal(canWrite(asUser('editor'), 'users/editor/profile', {...db.users.editor.profile, permissions: {contacts: {view: true, edit: true, delete: true}}}, db), false);
  // Quản trị viên cấp quyền cho người khác
  assert.equal(canWrite(asUser('admin1'), 'users/gdv1/profile/permissions/contacts', {view: true, add: true, edit: true, delete: false}, db), true);
  assert.equal(canWrite(asUser('admin2'), 'users/gdv1/profile/permissions/contacts/delete', true, db), true);
});

test('contact_directory: mọi tài khoản có hồ sơ được đọc, chỉ Admin được ghi, dữ liệu phải hợp lệ', () => {
  const rec = {hoTen: 'Võ Hoàng Việt', maNv: 'TIC2125', sdt: '0981236966', email: 'viet.vh@baohiemtasco.vn', namSinh: 2000, updatedAt: 1};
  assert.equal(canRead(asUser('gdv1'), 'contact_directory', DB), true);
  assert.equal(canRead({uid: 'ghost'}, 'contact_directory', DB), false);
  assert.equal(canRead(null, 'contact_directory', DB), false);
  assert.equal(canWrite(asUser('gdv1'), 'contact_directory/TIC2125', rec, DB), false);
  assert.equal(canWrite(asUser('admin1'), 'contact_directory/TIC2125', rec, DB), true);
  assert.equal(canWrite(asUser('admin2'), 'contact_directory/TIC2125', rec, DB), true);
  assert.equal(canWrite(asUser('admin1'), 'contact_directory/TIC2125', {maNv: 'x'}, DB), false);                 // thiếu họ tên
  assert.equal(canWrite(asUser('admin1'), 'contact_directory/TIC2125', {...rec, extra: 'x'}, DB), false);        // trường lạ
  assert.equal(canWrite(asUser('admin1'), 'contact_directory/TIC2125', {...rec, hoTen: 'a'.repeat(121)}, DB), false);
});

test('user_letters: lịch sử Công văn AI chỉ chính chủ đọc/ghi, đúng cấu trúc và giới hạn kích thước', () => {
  const me = asUser('gdv1'), other = asUser('gdv2');
  const index = {title: 'V/v đề nghị cung cấp hồ sơ', sub: '47A-123.45', updatedAt: 1};
  assert.equal(canWrite(me, 'user_letters/gdv1/index/abc123def', index, DB), true);
  assert.equal(canWrite(me, 'user_letters/gdv1/items/abc123def', {data: '{}', updatedAt: 1}, DB), true);
  assert.equal(canRead(me, 'user_letters/gdv1/index', DB), true);
  assert.equal(canRead(other, 'user_letters/gdv1/index', DB), false);
  assert.equal(canWrite(other, 'user_letters/gdv1/index/abc123def', index, DB), false);
  assert.equal(canWrite(me, 'user_letters/gdv1/index/ABC', index, DB), false, 'khoá sai định dạng');
  assert.equal(canWrite(me, 'user_letters/gdv1/index/abc123def', {...index, hack: 1}, DB), false);
  assert.equal(canWrite(me, 'user_letters/gdv1/items/abc123def', {data: 'x'.repeat(150001), updatedAt: 1}, DB), false);
  assert.equal(canWrite(me, 'user_letters/gdv1/other', {a: 1}, DB), false);
});
