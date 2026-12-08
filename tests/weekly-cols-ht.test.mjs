import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('cột "Hồ sơ có hiện trường": có trong mặc định, được bật cho cấu hình cũ (localStorage + tài khoản) và danh sách cột đếm theo mặc định', () => {
  const runtime = read('js/core/runtime.js'), monthly = read('js/features/reports/monthly-view.js'), weekly = read('js/features/reports/weekly-annual.js');
  assert.match(/const DEFAULT_WEEKLY_REPORT_COLS = \[([^\]]*)\]/.exec(runtime)[1], /'HIEN_TRUONG'/);
  assert.match(runtime, /claimvision-weekly-cols-ht-v1/);
  assert.match(monthly, /claimvision-weekly-cols-ht-cloud/);
  assert.match(weekly, /id: 'HIEN_TRUONG'/);
  assert.match(weekly, /\/\$\{DEFAULT_WEEKLY_REPORT_COLS\.length\} cột/);   // không còn "/10" cố định
});

test('bảng chọn cột không bung sang trái chui dưới thanh menu', () => {
  const dd = read('js/features/reports/dropdowns.js');
  assert.match(dd, /querySelector\('main'\)\?\.getBoundingClientRect\(\)\.left/);
  assert.match(dd, /Math\.max\(minLeft, Math\.min\(preferredLeft/);
});
