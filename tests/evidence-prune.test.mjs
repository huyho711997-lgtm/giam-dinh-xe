import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const uploads = read('js/features/evidence/uploads.js');
const j = v => JSON.parse(JSON.stringify(v));

function load({allowed = true, stored} = {}) {
  const log = {paths: [], toasts: []};
  const c = {
    console: {error() {}}, window: {}, localActiveCaseNode: {idCa: 'CASE_1', bienSo: '50H'}, localActiveRequestedItems: [],
    canManageCaseNode: () => allowed, triggerToast: (m, t) => log.toasts.push([m, t]), logUserActivity() {},
    dbNodeInstance: {ref: path => ({transaction: async update => { log.paths.push(path); update(null); const val = update(stored); return {committed: true, snapshot: {val: () => val}}; }})}
  };
  vm.createContext(c);
  vm.runInContext(uploads.slice(uploads.indexOf('function normalizeEvidenceImageUrls'), uploads.indexOf('function validateGarageEvidenceFiles')), c);
  vm.runInContext(read('js/features/evidence/prune.js'), c);
  return {c, log};
}

test('pruneEvidenceItem bỏ đúng ảnh được chọn, kể cả dạng object và trường cũ linkAnhGarage', () => {
  const {c} = load();
  assert.deepEqual(j(c.pruneEvidenceItem({tenHangMuc: 'Lốp', hinhAnhGarage: ['a', 'b', 'c']}, ['b'])), {tenHangMuc: 'Lốp', hinhAnhGarage: ['a', 'c']});
  assert.deepEqual(j(c.pruneEvidenceItem({hinhAnhGarage: {x: 'a', y: 'b'}}, ['a'])), {hinhAnhGarage: ['b']});
  assert.deepEqual(j(c.pruneEvidenceItem({linkAnhGarage: 'a'}, ['a'])), {hinhAnhGarage: []});
});

test('deleteEvidenceImages xoá theo đường dẫn trên dữ liệu mới nhất, giữ ảnh Garage vừa thêm', async () => {
  const {c, log} = load({stored: {hinhAnhGarage: ['a', 'b', 'moi']}});
  assert.equal(await c.deleteEvidenceImages(2, ['b']), true);
  assert.deepEqual(log.paths, ['cases/CASE_1/hangMucYeuCauAnh/2']);
  assert.deepEqual(j(c.localActiveRequestedItems[2].hinhAnhGarage), ['a', 'moi']);
});

test('người không phải người tạo hồ sơ hoặc Admin không xoá được', async () => {
  const {c, log} = load({allowed: false});
  assert.equal(await c.deleteEvidenceImages(0, ['a']), false);
  assert.equal(log.paths.length, 0);
  assert.equal(log.toasts[0][1], 'error');
});

test('trang kết quả có nút xoá, xem ảnh lớn xoá được, hộp xác nhận nổi trên ảnh', () => {
  const results = read('js/features/workshop/results.js'), html = read('index.html');
  assert.match(results, /openEvidencePruner\(\$\{index\}\)/);
  assert.match(results, /canDelete \? `, \$\{index\}`/);
  assert.match(read('js/features/evidence/lightbox.js'), /deleteEvidenceImages\(lightboxRequestIndex, \[url\]\)/);
  assert.match(read('css/base.css'), /body:has\(\.premium-lightbox\.show\) #modalOverlay \{ z-index: 100003; \}/);
  assert.ok(html.indexOf('evidence/prune.js') > 0 && html.indexOf('evidence/prune.js') < html.indexOf('js/core/runtime.js'));
});
