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
