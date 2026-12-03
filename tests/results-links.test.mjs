import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function setup({node, user = {uid:'u1', email:'a@x.vn'}, role = 'user', confirm = true}) {
  const calls = {copy:[], open:[], toast:[], update:[], log:[]};
  const c = {
    window:{open:(...a)=>calls.open.push(a), location:{href:'https://app.test/index.html?idCa=x'}}, document:{},
    STATUS_PENDING:'Chờ điền', STATUS_COMPLETED:'Đã điền', localActiveCaseNode:node, activeUserProfile:{role},
    firebase:{auth:()=>({currentUser:user}), database:{ServerValue:{TIMESTAMP:'TS'}}},
    dbNodeInstance:{ref:path=>({update:async v=>{calls.update.push([path, v]);}})},
    getCleanOriginBaseUrl:()=>'https://app.test/',
    executeTextCopyToClipboardRawString:(t,m)=>calls.copy.push([t,m]),
    triggerToast:(m,t)=>calls.toast.push([m,t||'ok']), showConfirmModal:async()=>confirm,
    logUserActivity:(...a)=>calls.log.push(a), console
  };
  vm.createContext(c);
  vm.runInContext(source('js/core/open-in-chrome.js'), c);
  const src = source('js/features/workshop/results.js');
  const start = src.indexOf('function caseShareLinks');
  const end = src.indexOf('window.reopenCaseForGarage');
  vm.runInContext(src.slice(start, end) + '\nthis.fns={caseShareLinks,canManageCaseNode,copyCaseShareLink,openCaseShareLink,reopenCaseForGarage};', c);
  return {c, calls, f:c.fns};
}

test('lấy lại liên kết Garage và liên kết kết quả đúng định dạng', () => {
  const {calls, f} = setup({node:{idCa:'CASE_1 A', bienSo:'49A-490.13', trangThai:'Đã điền'}});
  f.copyCaseShareLink('garage'); f.copyCaseShareLink('result'); f.openCaseShareLink('result');
  assert.equal(calls.copy[0][0], 'Link giám định tổn thất 49A49013:\nhttps://app.test/?idCa=CASE_1%20A');
  assert.equal(calls.copy[1][0], 'Link kết quả giám định tổn thất 49A49013:\nhttps://app.test/?idCa=CASE_1%20A&view=result');
  assert.equal(calls.open[0][0], 'https://app.test/?idCa=CASE_1%20A&view=result');
});

test('trả lại trạng thái: người tạo hồ sơ mở khóa, giữ ảnh, xóa dấu thời gian nộp', async () => {
  const {calls, f} = setup({node:{idCa:'c1', bienSo:'48H02485', trangThai:'Đã điền', nguoiTao:{uid:'u1'}}});
  await f.reopenCaseForGarage();
  assert.equal(calls.update.length, 1);
  const [path, v] = calls.update[0];
  assert.equal(path, 'cases/c1');
  assert.equal(v.trangThai, 'Chờ điền'); assert.equal(v.garageSubmittedAt, null);
  assert.ok(!('hinhAnh' in v) && !('hangMucYeuCauAnh' in v));
  assert.equal(calls.log[0][0], 'CASE_REOPEN');
});

test('trả lại trạng thái bị chặn với người không phải chủ hồ sơ / hồ sơ chưa nộp / hủy xác nhận', async () => {
  let t = setup({node:{idCa:'c1', trangThai:'Đã điền', nguoiTao:{uid:'other'}}}); await t.f.reopenCaseForGarage(); assert.equal(t.calls.update.length, 0);
  t = setup({node:{idCa:'c1', trangThai:'Đã điền', nguoiTao:{uid:'other'}}, role:'Admin'}); await t.f.reopenCaseForGarage(); assert.equal(t.calls.update.length, 1);
  t = setup({node:{idCa:'c1', trangThai:'Chờ điền', nguoiTao:{uid:'u1'}}}); await t.f.reopenCaseForGarage(); assert.equal(t.calls.update.length, 0);
  t = setup({node:{idCa:'c1', trangThai:'Đã điền', nguoiTao:{uid:'u1'}}, confirm:false}); await t.f.reopenCaseForGarage(); assert.equal(t.calls.update.length, 0);
});

test('sidebar chỉ hiện nút trả lại khi hồ sơ đã giám định', () => {
  const s = source('js/features/workshop/results.js');
  assert.match(s, /statusDone && canManageCaseNode\(node\) \? `<button[^`]*reopenCaseForGarage/);
  assert.match(s, /copyCaseShareLink\('garage'\)/);
  assert.doesNotMatch(s, /<b>Liên kết kết quả<\/b>/);
});

test('hộp thoại xác nhận rich hiển thị thông tin hồ sơ và được dọn sau khi đóng', async () => {
  const mk = tag => { const n = {tag, cls:new Set(), children:[], removed:false, style:{}, textContent:'', innerHTML:'', listeners:{},
    classList:{add:c=>n.cls.add(c), remove:c=>n.cls.delete(c)}, setAttribute(){}, before(x){n.pre=x}, after(x){(n.post=n.post||[]).push(x)}, remove(){n.removed=true},
    addEventListener(e,f){n.listeners[e]=f}, removeEventListener(){}, focus(){}, querySelector:()=>box}; return n; };
  const box = mk('box'), overlay = mk('overlay'), title = mk('t'), msg = mk('m'), cancel = mk('c'), ok = mk('o');
  overlay.querySelector = () => box;
  const els = {modalOverlay:overlay, modalTitle:title, modalMsg:msg, modalCancel:cancel, modalConfirm:ok};
  const created = [];
  const c = {document:{getElementById:id=>els[id], createElement:t=>{const n=mk(t); created.push(n); return n;}, addEventListener(){}, removeEventListener(){}, body:{style:{}}},
    window:{confirm:()=>true, setTimeout}, escapeHtmlOutput:v=>String(v)};
  vm.createContext(c);
  const src = source('js/core/ui.js');
  const a = src.indexOf('function showConfirmModal'), b = src.lastIndexOf('/***', src.indexOf('GENERIC INFRASTRUCTURE'));
  vm.runInContext(src.slice(a, b) + '\nthis.show=showConfirmModal;', c);
  const p = c.show('T', 'M', 'Trả lại', 'Hủy', {iconSvg:'<svg/>', details:[['Biển số','48H']], note:'Lưu ý'});
  assert.ok(box.cls.has('p-modal--rich'));
  assert.equal(created.length, 3);
  assert.match(created[1].innerHTML, /Biển số.*48H/);
  ok.listeners.click();
  assert.equal(await p, true);
  assert.ok(!box.cls.has('p-modal--rich')); assert.ok(created.every(n => n.removed));
});

test('tên hạng mục được viết hoa chữ cái đầu', () => {
  const src = source('js/features/workshop/results.js');
  const a = src.indexOf('function capitalizeFirstLetter'), b = src.indexOf('window.capitalizeFirstLetter');
  const c = {}; vm.createContext(c); vm.runInContext(src.slice(a, b) + '\nthis.f=capitalizeFirstLetter;', c);
  assert.equal(c.f('cản trước phía dưới'), 'Cản trước phía dưới');
  assert.equal(c.f('  ưu tiên '), 'Ưu tiên');
  assert.equal(c.f('Vè trước phải'), 'Vè trước phải');
  assert.equal(c.f(undefined), '');
  assert.match(src, /capitalizeFirstLetter\(item\.tenHangMuc\)/);
});
