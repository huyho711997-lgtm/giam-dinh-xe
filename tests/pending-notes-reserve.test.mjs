import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../js/features/claims/notes.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/pending-notes.css', import.meta.url), 'utf8');
const editor = readFileSync(new URL('../js/features/claims/pending-editor.js', import.meta.url), 'utf8');
function load(withParser) {
  const ctx = {};vm.createContext(ctx);
  if (withParser) vm.runInContext(editor.slice(editor.indexOf('function parseClaimMoneyValue'), editor.indexOf('function formatCurrencyInputNumber')), ctx);
  vm.runInContext(src.slice(src.indexOf('function reserveOf'), src.indexOf('function buildRows')), ctx);
  return ctx;
}

test('reserveOf đọc số tiền dự phòng ở nhiều dạng nhập; trống hoặc 0 → null', () => {
  for (const withParser of [true, false]) {
    const c = load(withParser);
    assert.equal(c.reserveOf({duPhongBoiThuong: '12.500.000'}), 12500000);
    assert.equal(c.reserveOf({duPhongBoiThuong: 7000000}), 7000000);
    assert.equal(c.reserveOf({soTienDuPhong: '3,000,000'}), 3000000);
    assert.equal(c.reserveOf({duPhongBoiThuong: '0'}), null);
    assert.equal(c.reserveOf({duPhongBoiThuong: ''}), null);
    assert.equal(c.reserveOf({}), null);
  }
  const c = load(true);
  assert.equal(vm.runInContext('reserveText(12500000)', c), (12500000).toLocaleString('vi-VN'));
  assert.equal(vm.runInContext('reserveText(null)', c), '');
});

test('bảng có cột Dự phòng: tiêu đề, ô dữ liệu, colspan, sắp xếp và Excel', () => {
  assert.match(src, /<th class="pn-c-reserve">Dự phòng<\/th>/);
  assert.match(src, /<td class="pn-c-reserve">/);
  assert.match(src, /<td colspan="11">/);
  assert.match(src, /key: 'reserve', label: 'Dự phòng cao nhất'/);
  assert.match(src, /reserve: \(a, b\) => \(b\.reserve \?\? -1\) - \(a\.reserve \?\? -1\)/);
  assert.match(src, /'Dự phòng bồi thường \(đ\)'/);
  assert.match(src, /cell\.z = '#,##0'/);
  const head = src.match(/const head = \[([^\]]+)\]/)[1].split("', '").length, widths = src.match(/ws\['!cols'\] = \[([^\]]+)\]/)[1].split(',').length;
  assert.equal(head, widths, 'số cột tiêu đề Excel khớp số độ rộng cột');
});

test('CSS: tổng độ rộng các cột theo % bằng 100 và có kiểu cho cột Dự phòng', () => {
  const block = css.match(/th\.pn-c-stt \{ width:3%; \}[\s\S]*?th\.pn-c-act \{ width:\d+%; \}/)[0];
  const total = [...block.matchAll(/width:(\d+)%/g)].reduce((s, m) => s + Number(m[1]), 0);
  assert.equal(total, 100);
  assert.match(css, /\.pn-c-reserve \{ text-align:right/);
});
