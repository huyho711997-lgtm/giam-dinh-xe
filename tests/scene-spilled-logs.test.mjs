import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Ký hiệu "Gỗ đổ ra đường" trên sơ đồ hiện trường.
const read = file => fs.readFileSync(new URL('../js/features/scene/' + file, import.meta.url), 'utf8');
const context = vm.createContext({ Math, Number, Array, JSON, String, Object, console });
for (const file of ['terrain-assets.js', 'debris-assets.js', 'rendering.js', 'traffic-signs.js']) {
  vm.runInContext(read(file), context, { filename: file });
}
const run = code => vm.runInContext(code, context);

function draw(w, h, extra = {}) {
  const calls = [];
  context.ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push([String(name), ...args]); }, set: () => true });
  context.data = { id: 'logs-1', type: 'spilled_logs', ...extra };
  run(`drawSceneSpilledLogs(ctx, ${w / 2}, ${h / 2}, '#000', 1.5, ${w}, ${h}, data)`);
  return calls;
}
const centers = calls => calls.filter(c => c[0] === 'translate');

test('Gỗ đổ được đăng ký như vật cảnh quan và hiển thị đúng tên', () => {
  assert.equal(run("isSceneLogsType('spilled_logs')"), true);
  assert.equal(run("isSceneryAssetType('spilled_logs')"), true);
  assert.equal(run("getShapeDisplayName({ type: 'spilled_logs' })"), 'Gỗ đổ ra đường');
  assert.ok(run("getSceneryMinimumLength('spilled_logs')") >= 60);
  assert.match(read('runtime.js'), /id: 'spilled_logs', name: 'Gỗ đổ ra đường'/);
  assert.match(read('runtime.js'), /\n  spilled_logs: '<svg/);
  assert.match(read('interaction-export.js'), /drawSceneSpilledLogs\(ctx/);
});

test('Vẽ cố định theo id, kéo rộng thì thêm khúc gỗ, mọi khúc nằm trong vùng', () => {
  const small = draw(120, 66);
  assert.deepEqual(small, draw(120, 66));
  const big = draw(300, 165);
  assert.ok(centers(small).length >= 4);
  assert.ok(centers(big).length > centers(small).length);
  assert.ok(centers(big).every(([, x, y]) => x >= 0 && x <= 300 && y >= 0 && y <= 165));
});
