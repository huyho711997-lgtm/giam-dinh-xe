import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Rãnh thoát nước cong, vết chà mặt đường và xe tải bị lật trên sơ đồ hiện trường.
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const context = vm.createContext({ Math, Number, Array, JSON, String, Object, console, genShapeId: (() => { let n = 0; return () => 'id' + (++n); })() });
for (const file of ['geometry.js', 'objects.js', 'rendering.js', 'vehicle-assets.js', 'traffic-signs.js'].map(f => 'js/features/scene/' + f)) {
  vm.runInContext(read(file), context, { filename: file });
}
const run = code => vm.runInContext(code, context);
const plain = value => JSON.parse(JSON.stringify(value));

function recordingCtx() {
  const calls = [];
  return new Proxy({}, {
    get: (_, name) => name === 'calls' ? calls : (...args) => { calls.push([String(name), ...args]); },
    set: (_, name, value) => { calls.push(['set:' + String(name), value]); return true; }
  });
}

test('Công cụ rãnh cong và vết chà dùng chung cơ chế nhấp đầu–nhấp cuối', () => {
  for (const tool of ['ditch_curve', 'scuff_mark', 'guardrail', 'tire_track']) assert.equal(run(`isTireTrackTool('${tool}')`), true, tool);
  for (const other of ['ditch', 'pen', 'curve', 'select']) assert.equal(run(`isTireTrackTool('${other}')`), false, other);
  assert.equal(run("getSceneRailStyleForTool('ditch_curve')"), 'ditch');
  assert.equal(run("getSceneRailStyleForTool('scuff_mark')"), 'scuff');
  assert.equal(run("getSceneRailStyleForTool('tire_track')"), undefined);
});

test('Rãnh mới vẽ thẳng và có tay nắm uốn cong; vết chà cong sẵn và có hạt giống ổn định', () => {
  const ditch = plain(run("makeCurvedTireTrackShape(100, 100, 300, 100, '#111', 2, 'ditch')"));
  assert.equal(ditch.railStyle, 'ditch');
  assert.deepEqual([ditch.curveSource.cx, ditch.curveSource.cy], [200, 100]);
  assert.equal(run('isCurvedTireTrack(' + JSON.stringify(ditch) + ')'), true);
  const a = plain(run("makeCurvedTireTrackShape(100, 100, 300, 160, '#111', 2, 'scuff')"));
  const b = plain(run("makeCurvedTireTrackShape(100, 100, 420, 90, '#111', 2, 'scuff')"));
  assert.equal(a.railStyle, 'scuff');
  assert.notEqual(a.curveSource.cy, (100 + 160) / 2);
  assert.equal(a.scuffSeed, b.scuffSeed); // cùng điểm đầu → cùng hạt giống (xem trước không nhấp nháy)
  assert.equal(plain(run("makeCurvedTireTrackShape(100, 100, 300, 100, '#111', 2, 'bogus')")).railStyle, undefined);
});

test('Tên hiển thị và nhãn chú giải của các ký hiệu mới', () => {
  assert.equal(run("getShapeDisplayName({type:'tire_track',railStyle:'ditch'})"), 'Rãnh thoát nước cong');
  assert.equal(run("getShapeDisplayName({type:'tire_track',railStyle:'scuff'})"), 'Vết chà mặt đường');
  assert.equal(run("getShapeDisplayName({type:'truck_overturned'})"), 'Xe tải bị lật');
});

test('Vẽ rãnh cong: hai bờ + đường nước lượn sóng, không có nền tô và bóng đổ của vệt bánh xe', () => {
  const shape = run("makeCurvedTireTrackShape(100, 100, 400, 120, '#111', 2, 'ditch')");
  const ctx = recordingCtx(); context.__ctx = ctx; context.__shape = shape;
  run('drawTireTrackShape(__ctx, __shape)');
  assert.equal(ctx.calls.filter(c => c[0] === 'stroke').length, 3); // bờ trái, bờ phải, đường nước
  assert(!ctx.calls.some(c => c[0] === 'set:shadowBlur'));
});

test('Vẽ vết chà: nhiều nét đứt gãy, và vẽ lại cho đúng cùng một hình (xác định theo hạt giống)', () => {
  const shape = run("makeCurvedTireTrackShape(100, 100, 400, 120, '#111', 2, 'scuff')");
  const draw = () => { const ctx = recordingCtx(); context.__ctx = ctx; context.__shape = shape; run('drawTireTrackShape(__ctx, __shape)'); return ctx.calls; };
  const first = draw();
  assert(first.filter(c => c[0] === 'stroke').length >= 12);
  assert.deepEqual(first, draw());
  const other = run("makeCurvedTireTrackShape(100, 100, 400, 120, '#111', 2, 'scuff')");
  other.scuffSeed = shape.scuffSeed + 12345;
  const ctx2 = recordingCtx(); context.__ctx = ctx2; context.__shape = other; run('drawTireTrackShape(__ctx, __shape)');
  assert.notDeepEqual(first, ctx2.calls);
});

test('Vùng chọn / khung bao của rãnh và vết chà rộng hơn vệt bánh xe', () => {
  const track = plain(run("makeCurvedTireTrackShape(0, 0, 200, 0, '#111', 1.5)"));
  const ditch = plain(run("makeCurvedTireTrackShape(0, 0, 200, 0, '#111', 1.5, 'ditch')"));
  assert(run('getSceneTrackBandPad(' + JSON.stringify(ditch) + ', 12)') > run('getSceneTrackBandPad(' + JSON.stringify(track) + ', 12)'));
});

test('Xe tải bị lật: vẽ theo hông xe (thùng, cabin có đường chéo, 3 bánh một cạnh), đổi được nét đứt', () => {
  assert.equal(run("isSceneVehicleType('truck_overturned')"), true);
  assert.equal(run("isSceneDashableVehicleType('truck_overturned')"), true);
  const spec = plain(run("getSceneVehicleSpec('truck_overturned')"));
  assert.equal(spec.name, 'Xe tải bị lật');
  assert(spec.resizeMin < spec.minLength);
  const ctx = recordingCtx(); context.__ctx = ctx;
  run("drawSceneVehicle(__ctx, 'truck_overturned', 0, 0, '#000', 1.5, 100, 40, {})");
  const boxes = ctx.calls.filter(c => c[0] === 'strokeRect');
  assert.equal(boxes.length, 2);
  assert(boxes[1][4] < boxes[0][4]);                               // cabin thấp hơn thùng
  const wheels = ctx.calls.filter(c => c[0] === 'arc');
  assert.equal(wheels.length, 3);
  assert(wheels.every(c => c[2] === wheels[0][2] && c[2] > 0));    // cùng nằm ở cạnh dưới
  assert(wheels.every(c => c[2] + c[3] <= 20 + 1e-9));             // không tràn khung 40px
  assert(!ctx.calls.some(c => c[0] === 'scale'));
  const dashed = recordingCtx(); context.__ctx = dashed;
  run("drawSceneVehicle(__ctx, 'truck_overturned', 0, 0, '#000', 1.5, 100, 40, {dashed:true})");
  assert(dashed.calls.some(c => c[0] === 'setLineDash' && c[1].length > 0));
});

test('Xe lật: đổi phía bánh bằng mirrored; kéo từ phải sang trái tự lật để bánh nằm dưới', () => {
  const ctx = recordingCtx(); context.__ctx = ctx;
  run("drawSceneVehicle(__ctx, 'truck_overturned', 0, 0, '#000', 1.5, 100, 40, {mirrored:true})");
  assert(ctx.calls.some(c => c[0] === 'scale' && c[1] === 1 && c[2] === -1));
  assert.equal(run("getSceneDefaultVehicleMirror('truck_overturned', Math.PI)"), true);
  assert.equal(run("getSceneDefaultVehicleMirror('truck_overturned', 0)"), false);
  assert.equal(run("getSceneDefaultVehicleMirror('truck_overturned', Math.PI / 2)"), false);
  assert.equal(run("getSceneDefaultVehicleMirror('bus', Math.PI)"), false);
  for (const page of ['index.html', 'so-do-hien-truong.html']) assert.match(read(page), /id="btnToggleVehicleMirror"/);
});

test('Ba công cụ mới có trong thanh công cụ kèm biểu tượng', () => {
  const source = read('js/features/scene/runtime.js');
  for (const id of ['ditch_curve', 'scuff_mark', 'truck_overturned']) {
    assert.match(source, new RegExp(`${id}: '<svg`), `icon ${id}`);
    assert.match(source, new RegExp(`id: '${id}', name:`), `tool ${id}`);
  }
});

test('Rãnh cong và vết chà chỉnh được độ rộng bằng nút −/+, không đổi chiều dài và độ cong', () => {
  context.redrawSceneCanvas = () => {}; context.saveDrawingState = () => {};
  context.updateSelectionBadge = () => {}; context.getSelectedRoadIntersectionShapes = () => [];
  for (const style of ['ditch', 'scuff']) {
    const shape = run(`makeCurvedTireTrackShape(100, 100, 400, 140, '#111', 1.5, '${style}')`);
    context.sceneShapes = [shape]; context.selectedShapeId = shape.id; context.__shape = shape;
    assert.equal(run('isSizeAdjustableShape(__shape)'), true);
    const points = plain(shape.points);
    const half = run('getSceneCurvedBandHalf(__shape)');
    run('scaleSelectedInfrastructure(1.5)');
    assert.equal(shape.sizeScale, 1.5);
    assert.equal(run('getSceneCurvedBandHalf(__shape)'), half * 1.5);
    assert.deepEqual(plain(shape.points), points);
    for (let i = 0; i < 20; i++) run('scaleSelectedInfrastructure(0.8)');
    assert.equal(shape.sizeScale, 0.5);
  }
  for (const code of ["makeCurvedTireTrackShape(0,0,100,0,'#111',1.5)", "makeCurvedTireTrackShape(0,0,100,0,'#111',1.5,'guardrail')"]) {
    assert.equal(!!run(`isSizeAdjustableShape(${code})`), false);
  }
});

test('Gờ giảm tốc: thanh ngang cách đều, bám đường, dài hơn thì thêm gờ và −/+ chỉ đổi bề ngang', () => {
  assert.equal(run("isTireTrackTool('speed_bump')"), true);
  assert.equal(run("getSceneRailStyleForTool('speed_bump')"), 'rumble');
  assert.equal(run("getShapeDisplayName({type:'tire_track',railStyle:'rumble'})"), 'Gờ giảm tốc');
  const bars = len => plain(run(`getSceneRumbleBars(makeCurvedTireTrackShape(0, 0, ${len}, 0, '#111', 1.5, 'rumble'))`));
  const short = bars(80);
  assert.equal(short.length, 4);
  assert.equal(bars(240).length, 11);
  assert(short.every(b => Math.abs(b.y) < 1e-6 && Math.abs(b.angle) < 1e-6));
  assert(short.slice(1).every((b, i) => Math.abs(b.x - short[i].x - 24) <= 1));
  const shape = run("makeCurvedTireTrackShape(100, 100, 300, 100, '#111', 1.5, 'rumble')");
  context.__shape = shape;
  assert.equal(run('isSizeAdjustableShape(__shape)'), true);
  const count = run('getSceneRumbleBars(__shape)').length;
  shape.sizeScale = 2;
  assert.equal(run('getSceneRumbleBars(__shape)').length, count);
  const ctx = recordingCtx(); context.__ctx = ctx;
  run('drawTireTrackShape(__ctx, __shape)');
  const rects = ctx.calls.filter(c => c[0] === 'strokeRect');
  assert.equal(rects.length, count);
  assert.equal(rects[0][4], 120);   // bề ngang = 2 × 30 × sizeScale
  const source = read('js/features/scene/runtime.js');
  assert.match(source, /speed_bump: '<svg/);
  assert.match(source, /id: 'speed_bump', name:/);
});

test('Chấm kéo độ rộng: hai bên đầu dải, kéo vuông góc mới đổi cỡ, kẹp 50–300%', () => {
  const shape = run("makeCurvedTireTrackShape(100, 100, 300, 100, '#111', 1.5, 'rumble')");
  context.__shape = shape;
  assert.deepEqual(plain(run('getSceneBandWidthHandles(__shape)')).map(h => [Math.round(h.x), Math.round(h.y)]), [[100, 56], [100, 144]]);
  assert.equal(run('resizeSceneBandFromPointer(__shape, 100, 174)'), true);   // 74 - 14 = 60 = 2 × 30
  assert.equal(shape.sizeScale, 2);
  assert.equal(run('resizeSceneBandFromPointer(__shape, 180, 174)'), false);  // trượt dọc đường: giữ nguyên
  run('resizeSceneBandFromPointer(__shape, 100, 100)');
  assert.equal(shape.sizeScale, 0.5);
  run('resizeSceneBandFromPointer(__shape, 100, 900)');
  assert.equal(shape.sizeScale, 3);
  for (const style of ["'guardrail'", 'undefined']) {
    assert.equal(run(`getSceneBandWidthHandles(makeCurvedTireTrackShape(0,0,100,0,'#111',1.5,${style})).length`), 0);
  }
});
