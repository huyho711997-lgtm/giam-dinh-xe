import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/features/workshop/app-flow.js', import.meta.url), 'utf8');
function setup(items) {
  const zipCalls = [];
  const context = {
    localActiveRequestedItems: items,
    normalizeEvidenceImageUrls: item => item.urls || [],
    GA_ICONS: { download: '' }, gaIcon: () => '<svg></svg>',
    downloadAllCategoriesZip: async () => { zipCalls.push(1); await Promise.resolve(); }, console
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function gaDownloadAllImageCount'), source.indexOf('function gaRenderDocuments')), context);
  return { context, zipCalls };
}

test('màn hình chính: nút "Tải xuống toàn bộ hình ảnh" hiện số ảnh và gọi tải ZIP', async () => {
  const { context, zipCalls } = setup([{ urls: ['a', 'b'] }, { urls: ['c'] }, {}]);
  const html = context.gaRenderDownloadAll();
  assert.match(html, /Tải xuống toàn bộ hình ảnh \(3\)/);
  assert.match(html, /onclick="gaDownloadAllImages\(this\)"/);
  assert.doesNotMatch(html, /disabled/);
  const btn = { dataset: {}, classList: { add() {}, remove() {} } };
  const first = context.gaDownloadAllImages(btn), second = context.gaDownloadAllImages(btn);   // bấm đúp
  await Promise.all([first, second]);
  assert.equal(zipCalls.length, 1);
  assert.equal(btn.dataset.busy, undefined);
});

test('chưa có ảnh: nút bị khóa và có chú thích', () => {
  const html = setup([{}, { urls: [] }]).context.gaRenderDownloadAll();
  assert.match(html, /disabled/);
  assert.match(html, /Chưa có ảnh nào để tải/);
  assert.doesNotMatch(html, /\(\d+\)</);
});

test('nút được chèn vào màn hình chính giữa danh sách công việc và Tài liệu hồ sơ', () => {
  assert.match(source, /\$\{taskCards\}<\/div>\$\{gaRenderDownloadAll\(\)\}\$\{gaRenderDocuments\(\)\}/);
});
