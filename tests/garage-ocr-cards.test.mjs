import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const j = value => JSON.parse(JSON.stringify(value));

// Chỉ trích các hàm thẻ OCR từ app-flow.js (tránh phải dựng toàn bộ môi trường Garage).
function load(extra = {}) {
  const src = source('js/features/workshop/app-flow.js'), start = src.indexOf('const GA_OCR_CARDS'), end = src.indexOf('function gaRenderInfo');
  assert.ok(start > 0 && end > start);
  const ctx = {console, window: {}, document: {querySelector: () => null, querySelectorAll: () => []}, escapeAttributeData: v => String(v).replace(/"/g, '&quot;'), escapeHtmlOutput: v => String(v),
    gaIcon: () => '<svg></svg>', GA_ICONS: {check: '', user: '', info: ''}, ...extra};
  vm.createContext(ctx);
  vm.runInContext(src.slice(start, end), ctx);
  const notice = {window: {}, document: {getElementById: () => null}, localStorage: {getItem: () => null}, console};
  vm.createContext(notice); vm.runInContext(source('js/features/documents/accident-notice.js'), notice);
  ctx.window.AccidentNotice = notice.window.AccidentNotice;
  return ctx;
}
const node = {thongTinGiayTo: {truong: {dkSo: 'DK-123', dkFrom: '01/02/2026', dkTo: '01/02/2027', driver: 'NGUYEN VAN A', gplxSo: '790123456', gplxHang: 'B2'}}};

test('hai thẻ riêng: Đăng kiểm và GPLX, điền sẵn từ OCR và đánh dấu AI', () => {
  const html = load().gaRenderOcrCards(node);
  assert.equal((html.match(/data-ga-ocr-card="/g) || []).length, 2);
  assert.match(html, /data-ga-ocr-card="dangkiem"[^]*data-ga-ocr="dkSo" value="DK-123"[^]*data-ga-ocr="dkFrom" value="01\/02\/2026"[^]*data-ga-ocr="dkTo" value="01\/02\/2027"/);
  assert.match(html, /data-ga-ocr-card="gplx"[^]*data-ga-ocr="driver" value="NGUYEN VAN A"[^]*data-ga-ocr="gplxSo" value="790123456"[^]*data-ga-ocr="gplxHang" value="B2"[^]*data-ga-ocr="gplxFrom"[^]*data-ga-ocr="gplxTo"/);
  assert.match(html, /AI đã đọc/); assert.match(html, /ga-ocr-ai/);
  assert.match(html, /data-ga-ocr-save[^>]*disabled/, 'nút Lưu chỉ mở khi có chỉnh sửa');
});

test('chỉnh tay đè lên OCR và hiện trạng thái "Đã chỉnh tay"; hồ sơ chưa đọc thì "Chưa có dữ liệu"', () => {
  const c = load(), cards = vm.runInContext('GA_OCR_CARDS', c), edited = {...node, thongTinTaiNan: {dkSo: 'DK-999'}};
  const values = c.gaOcrValues(edited);
  assert.equal(values.data.dkSo, 'DK-999'); assert.equal(values.data.dkTo, '01/02/2027');
  assert.equal(j(c.gaOcrCardState(cards[0], values)).text, 'Đã chỉnh tay');
  assert.equal(j(c.gaOcrCardState(cards[1], values)).text, 'AI đã đọc');
  const empty = c.gaRenderOcrCards({});
  assert.match(empty, /Chưa có dữ liệu/); assert.match(empty, /Đang chờ AI đọc/);
});

test('lưu thẻ chỉ ghi đúng các trường của thẻ đó vào thongTinTaiNan', async () => {
  const written = [], values = {dkSo: ' DK  777 ', dkFrom: '01/01/2026', dkTo: '01/01/2027'};
  const inputs = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, {value, dataset: {dirty: '1'}}]));
  const button = {disabled: false}, box = {querySelector: s => s === '[data-ga-ocr-save]' ? button : inputs[/data-ga-ocr="(\w+)"/.exec(s)?.[1]], querySelectorAll: () => Object.values(inputs)};
  const toasts = [];
  const c = load({localActiveCaseNode: {idCa: 'K1'}, dbNodeInstance: {ref: path => ({update: async value => { written.push([path, value]); }})}, triggerToast: (m, t) => toasts.push([m, t])});
  c.document.querySelector = s => /data-ga-ocr-card="dangkiem"/.test(s) ? box : null;
  await c.gaSaveOcrCard('dangkiem');
  assert.deepEqual(j(written), [['cases/K1/thongTinTaiNan', {dkSo: 'DK 777', dkFrom: '01/01/2026', dkTo: '01/01/2027', '_xoa/dkSo': null, '_xoa/dkFrom': null, '_xoa/dkTo': null}]]);
  assert.equal(inputs.dkSo.dataset.dirty, undefined); assert.match(toasts[0][0], /Đã lưu thông tin đăng kiểm/);
});

test('lỗi ghi Firebase: báo lỗi và mở lại nút Lưu', async () => {
  const button = {disabled: false}, input = {value: 'x', dataset: {}}, box = {querySelector: s => s === '[data-ga-ocr-save]' ? button : input, querySelectorAll: () => []}, toasts = [];
  const c = load({localActiveCaseNode: {idCa: 'K1'}, dbNodeInstance: {ref: () => ({update: async () => { throw new Error('PERMISSION_DENIED'); }})}, triggerToast: (m, t) => toasts.push([m, t])});
  c.document.querySelector = () => box;
  await c.gaSaveOcrCard('gplx');
  assert.equal(button.disabled, false); assert.equal(toasts[0][1], 'warning'); assert.match(toasts[0][0], /chưa được cấp quyền/);
});

test('màn Thông tin chi tiết có hai thẻ và portal cập nhật khi AI đọc xong', () => {
  const app = source('js/features/workshop/app-flow.js'), portal = source('js/features/workshop/portal.js');
  assert.match(app, /function gaRenderInfo[^]*gaRenderOcrCards\(node\)/);
  assert.match(portal, /gaSyncOcrCards/);
});


test('xóa nhanh đánh dấu ô đã sửa và bật lưu, nút chỉ hiện khi có giá trị', () => {
  const save={disabled:true}, clear={hidden:false}, input={value:'DK-123',dataset:{},focus(){this.focused=true;},parentElement:{querySelector:()=>clear},closest:()=>({querySelector:()=>save})};
  const c=load({Event:class {constructor(type,options){this.type=type;this.bubbles=options.bubbles;}}});
  input.dispatchEvent=event=>{assert.equal(event.type,'input');assert.equal(event.bubbles,true);c.gaOcrDirty(input);};
  c.gaOcrClear({closest:()=>({querySelector:()=>input})});
  assert.equal(input.value,'');assert.equal(input.focused,true);assert.equal(input.dataset.dirty,'1');assert.equal(save.disabled,false);assert.equal(clear.hidden,true);
  input.value='Mới';c.gaOcrDirty(input);assert.equal(clear.hidden,false);
});

test('mỗi ô OCR có nút xóa có nhãn và ô trống không hiện nút', () => {
  const html=load().gaRenderOcrCards(node);
  assert.equal((html.match(/class="ga-ocr-clear"/g)||[]).length,8);
  assert.match(html,/aria-label="Xóa Số đăng kiểm"/);
  assert.match(html,/aria-label="Xóa Có hiệu lực từ"[^>]* hidden/);
});

test('ô lưu rỗng cũ (lưu cả form) không che kết quả OCR; chủ ý xóa (_xoa) thì vẫn xóa được', () => {
  const c = load(), cards = vm.runInContext('GA_OCR_CARDS', c);
  const frozen = {thongTinGiayTo: {truong: {driver: 'NGUYEN VAN A', gplxSo: '123'}}, thongTinTaiNan: {driver: '', gplxSo: '', gplxHang: ''}};
  const values = c.gaOcrValues(frozen);
  assert.equal(values.data.driver, 'NGUYEN VAN A'); assert.equal(values.data.gplxSo, '123');
  assert.equal(j(c.gaOcrCardState(cards[1], values)).text, 'AI đã đọc');
  const cleared = {...frozen, thongTinTaiNan: {driver: '', _xoa: {driver: true}}}, v2 = c.gaOcrValues(cleared);
  assert.equal(v2.data.driver, ''); assert.equal(v2.data.gplxSo, '123'); assert.equal(j(c.gaOcrCardState(cards[1], v2)).text, 'Đã chỉnh tay');
});

test('lưu thẻ: ô trùng giá trị tự động thì bỏ bản lưu, xóa trắng ô có giá trị tự động thì lưu rỗng kèm _xoa', async () => {
  const written = [], inputs = {driver: {value: '', dataset: {}}, gplxSo: {value: '123', dataset: {}}, gplxHang: {value: 'B2', dataset: {}}, gplxFrom: {value: '', dataset: {}}, gplxTo: {value: '', dataset: {}}};
  const box = {querySelector: s => s === '[data-ga-ocr-save]' ? {disabled: false} : inputs[/data-ga-ocr="(\w+)"/.exec(s)?.[1]], querySelectorAll: () => []};
  const node = {idCa: 'K1', thongTinGiayTo: {truong: {driver: 'NGUYEN VAN A', gplxSo: '123'}}};
  const c = load({localActiveCaseNode: node, dbNodeInstance: {ref: () => ({update: async value => { written.push(value); }})}});
  c.document.querySelector = () => box;
  await c.gaSaveOcrCard('gplx');
  assert.deepEqual(j(written[0]), {driver: '', gplxSo: null, gplxHang: 'B2', gplxFrom: null, gplxTo: null, '_xoa/driver': true, '_xoa/gplxSo': null, '_xoa/gplxHang': null, '_xoa/gplxFrom': null, '_xoa/gplxTo': null});
});
