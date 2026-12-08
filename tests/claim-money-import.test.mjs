import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('nhập Excel làm tròn ô tiền dạng số, không làm thay đổi chuỗi được định dạng', () => {
  const context = vm.createContext({
    console, cachedPendingClaimsPayload:{}, parsedExcelBatchRows:[], excelImportFileName:'mẫu.xlsx',
    PENDING_STATUS_MAP:{}, ClaimImportUI:{renderPreview(){}}, document:{getElementById:() => ({})}
  });
  vm.runInContext(fs.readFileSync(new URL('../js/features/claims/excel-import.js', import.meta.url), 'utf8'), context);
  context.processParsedExcelData([
    ['Biển số xe','Số hồ sơ bồi thường','Dự phòng bồi thường','TTBT - Tổng số tiền bồi thường'],
    ['47A12345','HSBT-MAU-1',43049479.99999999,60191003.00000001],
    ['47A12346','HSBT-MAU-2','1.234.567','12.000.000']
  ]);
  const rows = context.parsedExcelBatchRows;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].fullRowMeta.duPhongBoiThuong, '43049480');
  assert.equal(rows[0].fullRowMeta.ttbtTongSoTienBoiThuong, '60191003');
  assert.equal(rows[1].fullRowMeta.duPhongBoiThuong, '1.234.567');
  assert.equal(rows[1].fullRowMeta.ttbtTongSoTienBoiThuong, '12.000.000');
});

test('nhập Excel: map đủ các trạng thái của phần mềm mới', () => {
  const context = vm.createContext({
    console, cachedPendingClaimsPayload:{}, parsedExcelBatchRows:[], excelImportFileName:'mẫu.xlsx',
    PENDING_STATUS_MAP:{}, ClaimImportUI:{renderPreview(){}}, document:{getElementById:() => ({})}
  });
  vm.runInContext(fs.readFileSync(new URL('../js/features/claims/excel-import.js', import.meta.url), 'utf8'), context);
  const expected = {
    'Chờ duyệt HSBT':'cho_duyet_hsbt', 'Chờ duyệt PASC':'cho_duyet_pasc', 'Chờ GĐCT':'cho_gdct', 'Chờ GĐHT':'cho_giam_dinh_ht',
    'Đã duyệt bảo lãnh':'da_duyet_bao_lanh', 'Đã duyệt HSBT':'da_duyet_hsbt', 'Đã duyệt PASC':'da_duyet_pasc', 'Đã GĐCT':'da_gdct',
    'Đã giám định HT':'da_giam_dinh_ht', 'HSBT hủy':'tu_choi', 'HSBT huỷ':'tu_choi',
    'Chờ giám định chi tiết':'cho_gdct', 'Đã giám định chi tiết':'da_gdct', 'Chờ giám định hiện trường':'cho_giam_dinh_ht', 'Đã giám định hiện trường':'da_giam_dinh_ht'
  };
  const names = Object.keys(expected);
  context.processParsedExcelData([['Biển số xe','Số hồ sơ bồi thường','Trạng thái hồ sơ'], ...names.map((name, i) => ['47A' + (10000 + i), 'HSBT-ST-' + i, name])]);
  const rows = context.parsedExcelBatchRows;
  assert.equal(rows.length, names.length);
  names.forEach((name, i) => assert.equal(rows[i].targetStatus, expected[name], name));
});

test('nhập Excel: cột "Giám định hiện trường" (Có/Không) vào trường giamDinhHienTruong, không lẫn với trạng thái/hiện trường khác', () => {
  const context = vm.createContext({
    console, cachedPendingClaimsPayload:{}, parsedExcelBatchRows:[], excelImportFileName:'mẫu.xlsx',
    PENDING_STATUS_MAP:{}, ClaimImportUI:{renderPreview(){}}, document:{getElementById:() => ({})}
  });
  vm.runInContext(fs.readFileSync(new URL('../js/features/claims/excel-import.js', import.meta.url), 'utf8'), context);
  context.processParsedExcelData([
    ['Biển số xe','Số hồ sơ bồi thường','Trạng thái hồ sơ','Giám định hiện trường'],
    ['47A11111','HSBT-HT-1','Chờ GĐCT','Có'],
    ['47A22222','HSBT-HT-2','Đã GĐCT','Không']
  ]);
  const rows = context.parsedExcelBatchRows;
  assert.equal(rows[0].fullRowMeta.giamDinhHienTruong, 'Có');
  assert.equal(rows[1].fullRowMeta.giamDinhHienTruong, 'Không');
  assert.equal(rows[0].targetStatus, 'cho_gdct');
});
