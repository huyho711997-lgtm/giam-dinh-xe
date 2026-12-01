import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function build(extra = {}) {
  const context = {
    transferRegisterIcon: (name) => `<svg data-icon="${name}"></svg>`,
    hasUserPermission: () => true,
    escapeAttributeData: (value) => String(value).replace(/"/g, '&quot;'),
    escapeHtmlOutput: (value) => String(value),
    firebase: {auth: () => ({currentUser: {uid: 'u1'}})},
    activeUserProfile: {role: 'admin'},
    STATUS_COMPLETED: 'completed',
    normalizeEvidenceImageUrls: (row) => (row && row.anh) || [],
    formatCaseTimestamp: () => ({date: '01/12/2026', time: '10:34'}),
    activeCasePerPage: 10,
    activeCaseFilter: 'all',
    adminSelectWidgets: new Map(),
    refreshAdminSelect: () => {},
    ...extra
  };
  vm.createContext(context);
  vm.runInContext(source('js/features/claims/inspection-register.js'), context);
  return context;
}

const caseEntry = (over = {}) => ['case-1', {
  bienSo: '48H02485',
  tenGara: 'VF Linh Lục BMT',
  nguoiTao: {uid: 'u1', tenHienThi: 'Hồ Quang Huy'},
  createdAt: 1764566000000,
  trangThai: 'pending',
  soLuongAnh: 0,
  hangMucYeuCauAnh: [{anh: ['a.jpg']}, {anh: []}],
  ...over
}];

test('trang hồ sơ giám định không còn khối thẻ tổng quan, chỉ còn thanh lọc', () => {
  const html = build().renderInspectionRegisterPage();
  assert.doesNotMatch(html, /inspection-metrics/);
  assert.doesNotMatch(html, /inspection-metric\b/);
  assert.match(html, /id="inspectionStatusFilter"/);
  assert.match(html, /<option value="all">Tất cả trạng thái<\/option>/);
  assert.match(html, /<option value="pending">Chờ giám định<\/option>/);
  assert.match(html, /<option value="completed">Đã giám định<\/option>/);
});

test('thứ tự cột: trạng thái, phương tiện, ngày, tiến độ ảnh, người tạo, thao tác', () => {
  const html = build().renderInspectionRegisterPage();
  const order = ['Trạng thái', 'Phương tiện &amp; Garage', 'Ngày khởi tạo', 'Tiến độ ảnh', 'Người tạo', 'Thao tác'];
  const positions = order.map((label) => html.indexOf(`>${label}<`));
  positions.forEach((position, index) => assert.ok(position >= 0, `thiếu cột ${order[index]}`));
  for (let i = 1; i < positions.length; i += 1) {
    assert.ok(positions[i - 1] < positions[i], `cột ${order[i]} phải đứng sau ${order[i - 1]}`);
  }
});

test('trang giữ nguyên các mốc điều khiển bảng mà runtime đang dùng', () => {
  const html = build().renderInspectionRegisterPage();
  for (const id of ['caseSearchInput', 'inspectionStatusFilter', 'inspectionPerPage', 'casePaginationRange', 'casePaginationTotal', 'casePaginationControls', 'tblCasesBodyContainer']) {
    assert.match(html, new RegExp(`id="${id}"`), `thiếu mốc ${id}`);
  }
});

test('dòng hồ sơ hiển thị trạng thái, tiến độ ảnh và thao tác', () => {
  const html = build().renderInspectionRows([caseEntry()]);
  assert.match(html, /inspection-status--pending/);
  assert.match(html, /1\/2 hạng mục/);
  assert.match(html, /is-partial/);
  assert.match(html, /aria-label="Kết quả · 48H02485"/);
  assert.match(html, /aria-label="Garage · 48H02485"/);
  assert.match(html, /role="progressbar"/);
});

test('hồ sơ đủ ảnh được đánh dấu hoàn tất', () => {
  const html = build().renderInspectionRows([caseEntry({
    trangThai: 'completed',
    hangMucYeuCauAnh: [{anh: ['a.jpg']}, {anh: ['b.jpg']}]
  })]);
  assert.match(html, /is-complete/);
  assert.match(html, /2\/2 hạng mục/);
  assert.match(html, /inspection-evidence-complete/);
  assert.match(html, /inspection-status--done/);
});

test('hồ sơ chưa yêu cầu hạng mục ảnh hiển thị rõ ràng', () => {
  const html = build().renderInspectionRows([caseEntry({hangMucYeuCauAnh: []})]);
  assert.match(html, /Chưa yêu cầu hạng mục/);
  assert.match(html, /is-empty/);
  assert.match(html, /Chưa có ảnh/);
});

test('nút xóa hồ sơ chỉ hiện với người có quyền quản lý', () => {
  assert.match(build().renderInspectionRows([caseEntry()]), /Xóa hồ sơ/);
  const outsider = build({
    firebase: {auth: () => ({currentUser: {uid: 'u2'}})},
    activeUserProfile: {role: 'staff'}
  }).renderInspectionRows([caseEntry()]);
  assert.doesNotMatch(outsider, /Xóa hồ sơ/);
  assert.doesNotMatch(outsider, /Sửa hồ sơ/);
});

test('không có quyền thêm thì trang không hiện nút tạo hồ sơ', () => {
  const html = build({hasUserPermission: () => false}).renderInspectionRegisterPage();
  assert.doesNotMatch(html, /Tạo hồ sơ giám định/);
});
