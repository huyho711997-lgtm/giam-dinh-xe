import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function load(extra = {}) {
  const src = source('js/features/workshop/app-flow.js');
  const start = src.indexOf('function gaRenderInfo'), end = src.indexOf('/* ---------- Điều phối');
  assert.ok(start > 0 && end > start, 'không cắt được hàm gaRenderInfo');
  const ctx = {
    window: {}, document: {querySelector: () => null, querySelectorAll: () => []},
    escapeAttributeData: (v) => String(v).replace(/"/g, '&quot;'),
    escapeHtmlOutput: (v) => String(v),
    gaIcon: () => '<svg></svg>', GA_ICONS: {info: 'info', check: 'check', user: 'user'},
    gaRequesterInfo: () => ({caseId: 'CASE_1796113929906_GNBVI', plate: '77A18848', garage: 'Test', name: 'Hồ Quang Huy', when: '01/12/2026 15:32'}),
    gaAppbar: () => '', gaFooter: () => '', gaRenderOcrCards: () => '', gaStateOf: () => ({cls: 'is-todo', text: ''}),
    ...extra
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(start, end), ctx);
  return ctx;
}

test('thẻ thông tin hồ sơ dùng cùng bố cục thẻ với Đăng kiểm / GPLX', () => {
  const html = load().gaRenderInfo({idCa: 'CASE_1796113929906_GNBVI'});
  assert.match(html, /class="ga-card ga-info-card"/);
  assert.match(html, /class="ga-ocr-head"/, 'dùng chung phần đầu thẻ với thẻ OCR');
  assert.match(html, /ga-task-icon ga-tone-violet/);
  assert.match(html, /Thông tin hồ sơ/);
  assert.match(html, /class="ga-info-grid"/);
  assert.equal((html.match(/class="ga-field ga-info-field/g) || []).length, 5);
  assert.doesNotMatch(html, /<dl class="ga-card ga-info"/, 'không còn danh sách dl kiểu cũ');
});

test('nhãn và giá trị đọc được từng dòng, số hồ sơ chiếm cả hàng', () => {
  const html = load().gaRenderInfo({});
  const labels = ['Số hồ sơ', 'Biển số / Xe', 'Garage', 'Người yêu cầu', 'Thời gian yêu cầu'];
  labels.forEach((label) => assert.match(html, new RegExp(`<span class="ga-label">${label}</span>`)));
  assert.match(html, /is-full"><span class="ga-label">Số hồ sơ<\/span><span class="ga-info-value">CASE_1796113929906_GNBVI<\/span>/);
  assert.match(html, /<span class="ga-info-value">77A18848<\/span>/);
  assert.match(html, /<span class="ga-info-value">Hồ Quang Huy<\/span>/);
});

test('ô trống hiển thị "Chưa có" và ghi chú chiếm cả hàng', () => {
  const html = load({gaRequesterInfo: () => ({caseId: '', plate: '—', garage: 'Test', name: '', when: ''})}).gaRenderInfo({ghiChu: 'Xe vào xưởng lúc 15h'});
  assert.match(html, /ga-info-value is-empty">Chưa có</);
  assert.match(html, /is-full"><span class="ga-label">Ghi chú<\/span>/);
  assert.match(html, /Xe vào xưởng lúc 15h/);
});
