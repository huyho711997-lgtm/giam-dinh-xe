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
  const src = source('js/features/workshop/results.js');
  const start = src.indexOf('function caseShareLinks');
  const end = src.indexOf('window.reopenCaseForGarage');
  vm.runInContext(src.slice(start, end) + '\nthis.fns={caseShareLinks,canManageCaseNode,copyCaseShareLink,openCaseShareLink,reopenCaseForGarage};', c);
  return {c, calls, f:c.fns};
}

test('lấy lại liên kết Garage và liên kết kết quả đúng định dạng', () => {
  const {calls, f} = setup({node:{idCa:'CASE_1 A', trangThai:'Đã điền'}});
  f.copyCaseShareLink('garage'); f.copyCaseShareLink('result'); f.openCaseShareLink('result');
  assert.equal(calls.copy[0][0], 'https://app.test/?idCa=CASE_1%20A');
  assert.equal(calls.copy[1][0], 'https://app.test/?idCa=CASE_1%20A&view=result');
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
