import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const ctx = vm.createContext({window:{}});
vm.runInContext(read('js/core/gdv-alias.js'), ctx);
const A = ctx.window.GdvAlias;
const Engine = vm.runInContext(read('js/features/reports/weekly-engine.js') + '\n;WeeklyReportEngine', vm.createContext({}));

test('canon: "Nguyễn Quang Huy" và "Nguyễn Quang Huy_DL" là một; tên khác giữ nguyên', () => {
  assert.equal(A.canon('Nguyễn Quang Huy'), 'Nguyễn Quang Huy_DL');
  assert.equal(A.canon(' nguyễn quang huy_dl '), 'Nguyễn Quang Huy_DL');
  assert.equal(A.canon('Hồ Quang Huy'), 'Hồ Quang Huy');
  assert.equal(A.canon('Nguyễn Phi Dũng'), 'Nguyễn Phi Dũng');
  assert.equal(A.canon(''), '');
});

test('normalizeClaims: sửa tại chỗ các trường GĐV, trả về số hồ sơ đổi', () => {
  const claims = {a:{gdvTiepNhan:'Nguyễn Quang Huy', canBoXuLy:'Nguyễn Quang Huy', gdvHo:'Nguyễn Quang Huy'}, b:{gdvTiepNhan:'Huỳnh Văn Phúc'}, c:null};
  assert.equal(A.normalizeClaims(claims), 1);
  assert.equal(claims.a.gdvTiepNhan, 'Nguyễn Quang Huy_DL');
  assert.equal(claims.a.gdvHo, 'Nguyễn Quang Huy_DL');
  assert.equal(claims.b.gdvTiepNhan, 'Huỳnh Văn Phúc');
});

test('engine báo cáo tuần: hồ sơ ghi "Nguyễn Quang Huy" được tính cho dòng Nguyễn Quang Huy_DL', () => {
  const claims = {
    x1:{gdvTiepNhan:'Nguyễn Quang Huy', ngayMoHs:'04/12/2026', trangThai:'da_gdct'},
    x2:{gdvTiepNhan:'Nguyễn Quang Huy_DL', ngayMoHs:'05/12/2026', trangThai:'da_duyet_hsbt'}
  };
  const period = {startDate:new Date(2026, 11, 1), endDate:new Date(2026, 11, 11, 23, 59, 59, 999)};
  const list = Engine.compute({claims, users:{}, rules:{}, period}).list;
  assert.equal(list.length, 1);
  assert.equal(list[0].gdvName, 'Nguyễn Quang Huy_DL');
  assert.equal(list[0].phatSinh, 2);
});

test('engine báo cáo: "Đã duyệt bảo lãnh" được tính vào cột Đã duyệt HSBT theo cài đặt mặc định', () => {
  const claims = {a:{gdvTiepNhan:'Hồ Quang Huy', ngayMoHs:'04/12/2026', trangThai:'da_duyet_bao_lanh'}, b:{gdvTiepNhan:'Hồ Quang Huy', ngayMoHs:'04/12/2026', trangThai:'da_gdct'}};
  const period = {startDate:new Date(2026, 11, 1), endDate:new Date(2026, 11, 11, 23, 59, 59, 999)};
  const row = Engine.compute({claims, users:{}, rules:{}, period}).list.find(item => item.gdvName === 'Hồ Quang Huy');
  assert.equal(row.daDuyetHsb, 1);
  assert.equal(row.phatSinh, 2);
});
