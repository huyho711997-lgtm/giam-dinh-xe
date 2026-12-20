import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function context(extra = {}) {
  const c = {window:{}, document:{querySelector:()=>null}, STATUS_PENDING:'Chờ điền', STATUS_COMPLETED:'Đã điền', ...extra};
  vm.createContext(c); return c;
}

test('liên kết garage khóa ngay khi hoàn thành, liên kết giám định viên vẫn xem kết quả', () => {
  let listener, events = [];
  const c = context({garagePortalMounted:false, localActiveCaseNode:null, localActiveImageStack:[], localActiveRequestedItems:[], activeUserProfile:null,
    firebase:{auth:()=>({currentUser:null})}, dbNodeInstance:{ref:()=>({on:(_event, cb)=>{listener=cb;}})},
    renderLoadingLayoutIndicator:()=>{}, renderErrorLayoutState:msg=>events.push(['locked',msg]),
    renderPortalResultReadOnlyView:mode=>events.push(['result',mode]), renderPortalGarageInteractiveInputView:()=>events.push(['garage'])});
  vm.runInContext(source('js/features/workshop/portal.js'), c);
  c.renderPortalGarageInteractiveInputView = () => events.push(['garage']);
  c.bindAndFetchCaseRealtimeSync('case1','garage');
  listener({val:()=>({idCa:'case1',trangThai:'Chờ điền'})});
  listener({val:()=>({idCa:'case1',trangThai:'Đã điền'})});
  assert.equal(events[0][0],'garage'); assert.equal(events[1][0],'locked'); assert.match(events[1][1],/liên kết chụp ảnh đã bị khóa/i);
  events=[]; c.bindAndFetchCaseRealtimeSync('case1','result');
  listener({val:()=>({idCa:'case1',trangThai:'Đã điền'})});
  assert.deepEqual(events,[['result','result']]);
});

test('sửa hồ sơ không tự hoàn thành và không mở lại hồ sơ đã hoàn thành', () => {
  const c=context(); vm.runInContext(source('js/features/claims/case-management.js'),c);
  assert.equal(c.caseStatusAfterEdit({trangThai:'Chờ điền'}),'Chờ điền');
  assert.equal(c.caseStatusAfterEdit({trangThai:'Đã điền'}),'Đã điền');
  assert.equal(c.caseStatusAfterEdit(null),'Chờ điền');
});

test('trạng thái chi tiết dùng nhãn như danh sách giám định', () => {
  const s=source('js/features/workshop/results.js');
  assert.match(s,/node\.trangThai === STATUS_COMPLETED \? 'Đã giám định' : 'Chờ giám định'/);
});


test('thông tin hồ sơ là tab mặc định kể cả khi có ảnh và hạng mục', () => {
  const c = context({localActiveImageStack:[], localActiveRequestedItems:[], localActiveCaseNode:{},
    normalizeEvidenceImageUrls:item=>item.urls || [], escapeHtmlOutput:x=>String(x), escapeAttributeData:x=>String(x),
    formatCaseTimestamp:()=>({date:'-',time:'-'}), getCategoryGroupInfo:()=>({key:'overall'}), getCategoryBadgeMarkup:()=>'', document:{addEventListener(){}}});
  vm.runInContext(source('js/features/workshop/results.js'), c);
  for (const items of [[], [{tenHangMuc:'Xe',urls:['photo.jpg']}]]) {
    c.localActiveRequestedItems=items;
    const html=c.buildResultDetailMarkup('close()');
    assert.match(html, /class="rs-tab is-active"[^>]*data-tab="info"[^>]*aria-selected="true"/);
    assert.match(html, /class="rs-pane is-active" data-pane="info"/);
    assert.match(html, /class="rs-search" hidden/);
    assert.doesNotMatch(html, /class="rs-pane rs-group is-active"/);
  }
});


test('chỉnh sửa hồ sơ giữ phương án, mô tả, ảnh và ghi chú của Garage', () => {
  const c=context({getCategoryGroupInfo:()=>({key:'damages'})});
  vm.runInContext(source('js/features/claims/case-management.js'),c);
  const prior={tenHangMuc:'Cửa xe',hinhAnhGarage:['anh.jpg'],mucDoHuHong:'Trầy xước',phuongAnDeXuat:'sua_chua',ghiChuGarage:'Ghi chú',taoBoiGara:true};
  const updated=c.rebuildRequestedEvidence([{tenHangMuc:'Cửa xe',phanLoai:'damages'}],[prior]);
  assert.equal(updated[0].mucDoHuHong,'Trầy xước'); assert.equal(updated[0].phuongAnDeXuat,'sua_chua');
  assert.equal(updated[0].ghiChuGarage,'Ghi chú'); assert.equal(updated[0].taoBoiGara,true); assert.equal(updated[0].hinhAnhGarage[0],'anh.jpg');
});

test('kết quả hiển thị mô tả và phương án Garage theo từng hạng mục', () => {
  const c=context({localActiveImageStack:[],localActiveRequestedItems:[{tenHangMuc:'Cửa xe',mucDoHuHong:'Trầy xước',phuongAnDeXuat:'sua_chua',ghiChuGarage:'Ghi chú'}],localActiveCaseNode:{},
    normalizeEvidenceImageUrls:()=>[], escapeHtmlOutput:x=>String(x),escapeAttributeData:x=>String(x),formatCaseTimestamp:()=>({date:'-',time:'-'}),
    getCategoryGroupInfo:()=>({key:'damages'}),getCategoryBadgeMarkup:()=>'',document:{addEventListener(){}}});
  vm.runInContext(source('js/features/workshop/results.js'),c);
  const html=c.buildResultDetailMarkup('close()');
  assert.match(html,/Hồ sơ giám định từ xa/);assert.match(html,/Mô tả tổn thất: Trầy xước/);assert.match(html,/Đề xuất: Sửa chữa/);assert.match(html,/Ghi chú/);
  assert.doesNotMatch(html,/Chưa có thông tin/);
});

test('luật mới từ chối đọc hồ sơ đã hoàn thành qua link garage: báo khoá, không báo lỗi kết nối', () => {
  let onErr, events = [], user = null;
  const c = context({garagePortalMounted:true, localActiveCaseNode:null, localActiveImageStack:[], localActiveRequestedItems:[], activeUserProfile:null,
    firebase:{auth:()=>({currentUser:user})}, dbNodeInstance:{ref:()=>({on:(_event, _cb, err)=>{onErr=err;}})},
    renderLoadingLayoutIndicator:()=>{}, renderErrorLayoutState:msg=>events.push(msg),
    renderPortalResultReadOnlyView:()=>{}, renderPortalGarageInteractiveInputView:()=>{}});
  vm.runInContext(source('js/features/workshop/portal.js'), c);
  c.bindAndFetchCaseRealtimeSync('done1','garage');
  onErr({code:'PERMISSION_DENIED', message:'permission_denied at /cases/done1: Client doesn\'t have permission to access the desired data.'});
  assert.match(events[0], /liên kết chụp ảnh đã bị khóa/i);
  assert.equal(c.garagePortalMounted, false);
  events = []; user = {uid:'stranger'};
  c.bindAndFetchCaseRealtimeSync('done1','result');
  onErr({code:'PERMISSION_DENIED', message:'permission_denied'});
  assert.match(events[0], /chưa được cấp quyền xem hồ sơ/i);
  events = []; user = null;
  c.bindAndFetchCaseRealtimeSync('open1','garage');
  onErr({code:'NETWORK_ERROR', message:'mất mạng'});
  assert.match(events[0], /Lỗi cổng kết nối truyền tải: mất mạng/);
});
