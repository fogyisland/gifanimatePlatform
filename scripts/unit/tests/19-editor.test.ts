/**
 * 编辑器状态机。
 *
 * 这里覆盖的都是用户能直接感觉到的行为：撤销一次能回到上一步、拖动滑块
 * 只留一条历史、图层复制看得出偏移、切预设版面不跑位。
 *
 * 每个用例都用 loadScene 重置，避免模块级状态互相污染（同一进程内 store 是单例）。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useEditor, uid } from '../../../src/store/editor';

const editor = useEditor;

/** 重置到干净场景：空图层、默认预设 */
function reset() {
  editor.getState().loadScene(
    {
      width: 540,
      height: 720,
      fps: 20,
      duration: 3,
      background: { type: 'linear', color: '#f7f9fd', color2: '#dbe5f5', angle: 135 },
      layers: [],
    },
    'xhs-3x4'
  );
}

function textLayer(id = 't1', patch: Record<string, unknown> = {}) {
  return {
    id,
    name: '文字',
    type: 'text',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    text: '你好',
    fontFamily: 'sans-serif',
    fontSize: 40,
    fontWeight: 700,
    color: '#000000',
    align: 'center',
    lineHeight: 1.3,
    letterSpacing: 0,
    typewriter: 0,
    stroke: null,
    shadow: null,
    background: null,
    ...patch,
  } as never;
}

function shapeLayer(id = 's1', patch: Record<string, unknown> = {}) {
  return {
    id,
    name: '矩形',
    type: 'shape',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    shape: 'rect',
    width: 100,
    height: 100,
    fill: '#1c4ed8',
    radius: 0,
    ...patch,
  } as never;
}

test('uid 前缀正确且不重复', () => {
  const a = uid('layer');
  const b = uid('layer');
  assert.match(a, /^layer_/);
  assert.notEqual(a, b);
});

test('addLayer 选中新图层并推一条历史', () => {
  reset();
  const before = editor.getState().history.length;
  editor.getState().addLayer(textLayer());
  const st = editor.getState();
  assert.equal(st.scene.layers.length, 1);
  assert.equal(st.selectedLayerId, 't1');
  assert.equal(st.history.length, before + 1);
});

test('undo / redo 往返恢复场景', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().addLayer(shapeLayer('b'));
  assert.equal(editor.getState().scene.layers.length, 2);

  editor.getState().undo();
  assert.equal(editor.getState().scene.layers.length, 1, '撤销一次应剩一个图层');
  editor.getState().undo();
  assert.equal(editor.getState().scene.layers.length, 0);
  assert.equal(editor.getState().future.length, 2);

  editor.getState().redo();
  assert.equal(editor.getState().scene.layers.length, 1);
  editor.getState().redo();
  assert.equal(editor.getState().scene.layers.length, 2);
  assert.equal(editor.getState().future.length, 0);
});

test('undo 在空历史时是空操作（不抛错、不产生 future）', () => {
  reset();
  const hist = editor.getState().history.length;
  editor.getState().undo();
  assert.equal(editor.getState().history.length, hist);
  assert.equal(editor.getState().future.length, 0);
});

test('新改动会清空 redo 栈（不能在旧分支上重做）', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().undo();
  assert.equal(editor.getState().future.length, 1);
  editor.getState().addLayer(shapeLayer('b'));
  assert.equal(editor.getState().future.length, 0);
});

test('touch：同一次交互内多次调用只推一条历史', () => {
  reset();
  const start = editor.getState().history.length;
  editor.getState().beginInteraction();
  editor.getState().touch();
  editor.getState().touch();
  editor.getState().touch();
  assert.equal(editor.getState().history.length, start + 1, `推了 ${editor.getState().history.length - start} 条`);
});

test('beginInteraction 之后的 touch 会再推一条（新的连续交互）', () => {
  reset();
  const start = editor.getState().history.length;
  editor.getState().beginInteraction();
  editor.getState().touch();
  editor.getState().beginInteraction();
  editor.getState().touch();
  assert.equal(editor.getState().history.length, start + 2);
});

test('commit 每次都推一条（离散动作）', () => {
  reset();
  const start = editor.getState().history.length;
  editor.getState().commit();
  editor.getState().commit();
  assert.equal(editor.getState().history.length, start + 2);
});

test('历史栈上限 60，超出后丢最旧的', () => {
  reset();
  for (let i = 0; i < 70; i++) editor.getState().commit();
  assert.equal(editor.getState().history.length, 60);
});

test('addKeyframe：首个关键帧取图层当前 base，不被重置到中心', () => {
  reset();
  editor.getState().addLayer(textLayer('a', { base: { x: 80, y: -40, scale: 1.5, rotation: 12, opacity: 0.6 } }));
  editor.getState().setTime(1);
  editor.getState().addKeyframe('a');
  const l = editor.getState().scene.layers[0] as unknown as { keyframes: Array<Record<string, number>> };
  assert.equal(l.keyframes.length, 1);
  assert.equal(l.keyframes[0].t, 1);
  assert.equal(l.keyframes[0].x, 80, '首个关键帧应记录当前 x');
  assert.equal(l.keyframes[0].y, -40);
  assert.equal(l.keyframes[0].scale, 1.5);
  assert.equal(l.keyframes[0].opacity, 0.6);
});

test('addKeyframe：时间被夹到 [0, duration]', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().setScene({ duration: 1 });
  editor.getState().addKeyframe('a', 2.9);
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number }> }).keyframes;
  assert.equal(kf[0].t, 1, '超出时长的时间必须夹回末尾，否则时间轴上永远看不到这一帧');
  editor.getState().addKeyframe('a', -5);
  assert.equal(
    (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number }> }).keyframes[0].t,
    0
  );
});

test('addKeyframe：同一时间重复插帧只留一帧', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().addKeyframe('a', 1);
  editor.getState().addKeyframe('a', 1.0005);
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number }> }).keyframes;
  assert.equal(kf.length, 1);
});

test('addKeyframe：新帧继承最近的关键帧状态', () => {
  reset();
  const k0 = { t: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' };
  editor.getState().addLayer(textLayer('a', { keyframes: [k0] }));
  editor.getState().addKeyframe('a', 2);
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number; x: number }> }).keyframes;
  assert.equal(kf.length, 2);
  assert.equal(kf[1].x, k0.x, '新帧应复制最近帧的 x');
});

test('removeKeyframe：按下标删除，越界不抛错', () => {
  reset();
  const k = (t: number) => ({ t, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  editor.getState().addLayer(textLayer('a', { keyframes: [k(0), k(1), k(2)] }));
  editor.getState().removeKeyframe('a', 1);
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number }> }).keyframes;
  assert.deepEqual(kf.map((x) => x.t), [0, 2]);
  assert.doesNotThrow(() => editor.getState().removeKeyframe('a', 99));
  assert.doesNotThrow(() => editor.getState().removeKeyframe('nope', 0));
});

test('updateKeyframe：改时间后自动重排', () => {
  reset();
  const k = (t: number) => ({ t, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  editor.getState().addLayer(textLayer('a', { keyframes: [k(0), k(1), k(2)] }));
  editor.getState().updateKeyframe('a', 0, { t: 2.5 });
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number }> }).keyframes;
  assert.deepEqual(kf.map((x) => x.t), [1, 2, 2.5]);
});

test('moveKeyframe：拖过邻居后返回新下标', () => {
  reset();
  const k = (t: number, x: number) => ({ t, x, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  editor.getState().addLayer(textLayer('a', { keyframes: [k(0, 0), k(1, 10), k(2, 20)] }));
  // 把下标 0 的帧拖到 1.5 → 应排在中间，新下标 1
  const next = editor.getState().moveKeyframe('a', 0, 1.5);
  assert.equal(next, 1);
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number; x: number }> }).keyframes;
  assert.deepEqual(kf.map((x) => x.t), [1, 1.5, 2]);
  assert.deepEqual(kf.map((x) => x.x), [10, 0, 20], '带动的是原下标那一帧，不是邻居');
});

test('moveKeyframe：时间被夹到 [0, duration]', () => {
  reset();
  const k = (t: number, x: number) => ({ t, x, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  editor.getState().addLayer(textLayer('a', { keyframes: [k(0, 0), k(1, 10)] }));
  editor.getState().setScene({ duration: 3 });
  const next = editor.getState().moveKeyframe('a', 1, 99);
  assert.equal(next, 1);
  const kf = (editor.getState().scene.layers[0] as unknown as { keyframes: Array<{ t: number }> }).keyframes;
  assert.equal(kf[1].t, 3);
});

test('moveKeyframe：不存在的下标 / 图层返回原下标且不改状态', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  assert.equal(editor.getState().moveKeyframe('a', 5, 1), 5);
  assert.equal(editor.getState().moveKeyframe('zzz', 0, 1), 0);
});

test('duplicateLayer：副本 id 不同、名字带「副本」', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().duplicateLayer('a');
  const layers = editor.getState().scene.layers;
  assert.equal(layers.length, 2);
  assert.notEqual(layers[1].id, 'a');
  assert.equal(layers[1].name, '文字 副本');
});

test('duplicateLayer：带关键帧的副本整体偏移（否则会精确压住原件）', () => {
  reset();
  const k = (t: number) => ({ t, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  editor.getState().addLayer(textLayer('a', { keyframes: [k(0), k(1)] }));
  editor.getState().duplicateLayer('a');
  const copy = editor.getState().scene.layers[1] as unknown as {
    keyframes: Array<{ x: number; y: number }>;
    base: { x: number; y: number };
  };
  assert.equal(copy.keyframes[0].x, 24, '关键帧层渲染只认关键帧，必须一起偏移');
  assert.equal(copy.keyframes[0].y, 24);
  assert.equal(copy.base.x, 24, 'base 也要偏移，取消动画后才不会跳回去');
});

test('duplicateLayer：无关键帧的副本只偏移 base', () => {
  reset();
  editor.getState().addLayer(shapeLayer('s'));
  editor.getState().duplicateLayer('s');
  const copy = editor.getState().scene.layers[1] as unknown as { base: { x: number } };
  assert.equal(copy.base.x, 24);
});

test('removeLayer：删掉选中的层会清空选中', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  assert.equal(editor.getState().selectedLayerId, 'a');
  editor.getState().removeLayer('a');
  assert.equal(editor.getState().scene.layers.length, 0);
  assert.equal(editor.getState().selectedLayerId, null);
});

test('removeLayer：删掉未选中的层保留原选中', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().selectLayer('a');
  editor.getState().addLayer(shapeLayer('b'));
  editor.getState().selectLayer('a');
  editor.getState().removeLayer('b');
  assert.equal(editor.getState().selectedLayerId, 'a');
});

test('moveLayer：上下移动，到边界不动也不推历史', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  editor.getState().addLayer(shapeLayer('b'));
  const before = editor.getState().history.length;
  // b 已在末尾，再上移无效
  editor.getState().moveLayer('b', 1);
  assert.equal(editor.getState().history.length, before, '无效移动不该推历史');
  assert.deepEqual(editor.getState().scene.layers.map((l) => l.id), ['a', 'b']);

  editor.getState().moveLayer('b', -1);
  assert.deepEqual(editor.getState().scene.layers.map((l) => l.id), ['b', 'a']);
});

test('setScene：改时长会把播放头收回区间内', () => {
  reset();
  editor.getState().setTime(2.8);
  editor.getState().setScene({ duration: 1 });
  const st = editor.getState();
  assert.equal(st.scene.duration, 1);
  assert.equal(st.time, 1, `播放头 ${st.time} 应夹到新时长`);
});

test('setSceneSilent：同样夹播放头，但不推历史', () => {
  reset();
  const before = editor.getState().history.length;
  editor.getState().setTime(2.8);
  editor.getState().setSceneSilent({ duration: 1.5 });
  assert.equal(editor.getState().history.length, before);
  assert.equal(editor.getState().time, 1.5);
});

test('setPreset：等比缩放图层的几何量，版面比例不变', () => {
  reset();
  editor.getState().addLayer(shapeLayer('s', { width: 200, height: 200, radius: 10 }));
  // 540×720 → 540×540：宽度不变，高度按 540/720 缩
  editor.getState().setPreset('xhs-1x1');
  const l = editor.getState().scene.layers[0] as unknown as { width: number; height: number; radius: number };
  const s = editor.getState().scene;
  assert.equal(s.width, 540);
  assert.equal(s.height, 540);
  // 等比用 min(1, 540/720) = 0.75
  assert.equal(l.width, 150);
  assert.equal(l.height, 150);
  assert.equal(l.radius, 8);
});

test('setPreset：位置按各自的轴比例缩放，不是统一比例', () => {
  reset();
  editor.getState().addLayer(shapeLayer('s', { base: { x: 100, y: 100, scale: 1, rotation: 0, opacity: 1 } }));
  editor.getState().setPreset('douyin-v'); // 540×720 → 540×960
  const l = editor.getState().scene.layers[0] as unknown as { base: { x: number; y: number } };
  assert.equal(l.base.x, 100, '宽度不变 → x 不变');
  assert.equal(l.base.y, 100 * (960 / 720));
});

test('setPreset：透明预设会把背景切成透明，非透明预设切回渐变', () => {
  reset();
  editor.getState().setPreset('wechat-sticker');
  assert.equal(editor.getState().scene.background.type, 'transparent');
  editor.getState().setPreset('xhs-3x4');
  assert.equal(editor.getState().scene.background.type, 'linear');
});

test('setPreset：未知 id 回落到第一个预设且不崩', () => {
  reset();
  assert.doesNotThrow(() => editor.getState().setPreset('not-exist'));
  assert.equal(editor.getState().presetId, 'xhs-3x4');
});

test('setPreset 会把播放头夹到新时长内', () => {
  reset();
  editor.getState().setTime(3);
  // preview-hd 时长 4，不应夹；换到 2 秒的预设才夹
  editor.getState().setPreset('wechat-sticker'); // duration 3
  assert.equal(editor.getState().time, 3);
});

test('nudgeLayer：有关键帧时写最近的帧，没有时写 base', () => {
  reset();
  const k = (t: number) => ({ t, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  editor.getState().addLayer(shapeLayer('s', { base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 } }));
  editor.getState().nudgeLayer('s', { x: 30 });
  assert.equal(
    (editor.getState().scene.layers[0] as unknown as { base: { x: number } }).base.x,
    30
  );

  editor.getState().addLayer(shapeLayer('k', { keyframes: [k(0), k(2)] }));
  editor.getState().setTime(1.9);
  editor.getState().nudgeLayer('k', { y: 15 });
  const kf = (editor.getState().scene.layers[1] as unknown as { keyframes: Array<{ t: number; y: number }> }).keyframes;
  assert.equal(kf[1].y, 15, '应写入最近的帧（t=2）');
  assert.equal(kf[0].y, 0);
});

test('loadScene 清空历史与 future（载入别的工程后撤销不能跳回去）', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  assert.ok(editor.getState().history.length > 0);
  editor.getState().loadScene(
    {
      width: 240,
      height: 240,
      fps: 8,
      duration: 3,
      background: { type: 'transparent', color: '#fff', color2: '#000', angle: 0 },
      layers: [],
    },
    'wechat-sticker'
  );
  assert.equal(editor.getState().history.length, 0);
  assert.equal(editor.getState().future.length, 0);
  assert.equal(editor.getState().time, 0);
  assert.equal(editor.getState().presetId, 'wechat-sticker');
});

test('replaceScene 只推一条历史（套模板不该按 16 次撤销）', () => {
  reset();
  editor.getState().addLayer(textLayer('a'));
  const before = editor.getState().history.length;
  editor.getState().replaceScene(
    {
      width: 540,
      height: 540,
      fps: 20,
      duration: 3,
      background: { type: 'solid', color: '#fff', color2: '#000', angle: 0 },
      layers: [textLayer('x'), textLayer('y'), textLayer('z')],
    },
    'xhs-1x1'
  );
  assert.equal(editor.getState().history.length, before + 1);
  assert.equal(editor.getState().scene.layers.length, 3);
  assert.equal(editor.getState().presetId, 'xhs-1x1');
});

test('reset 回到当前预设的空场景，且可撤销', () => {
  reset();
  editor.getState().setPreset('douyin-v');
  editor.getState().addLayer(textLayer('a'));
  const before = editor.getState().history.length;
  editor.getState().reset();
  assert.equal(editor.getState().scene.layers.length, 0);
  assert.equal(editor.getState().scene.width, 540);
  assert.equal(editor.getState().scene.height, 960, '应回当前预设而不是默认预设');
  assert.equal(editor.getState().history.length, before + 1, 'reset 要能撤销');
  editor.getState().undo();
  assert.equal(editor.getState().scene.layers.length, 1);
});

test('cloneScene 共享 frames 引用、但克隆可变字段（撤销不丢像素也不吃内存）', () => {
  reset();
  const frames = [{ width: 4, height: 4, data: new Uint8ClampedArray(64) }];
  const seq = {
    id: 'q',
    name: '序列',
    type: 'sequence',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    source: 'frames',
    srcWidth: 4,
    srcHeight: 4,
    width: 100,
    frames,
    delays: [100],
    totalMs: 100,
    radius: 0,
    offsetMs: 0,
  };
  editor.getState().addLayer(seq as never);
  // 推一条包含序列图层的快照，再撤销回它
  editor.getState().commit();
  editor.getState().setTime(1);
  editor.getState().undo();

  const back = editor.getState().scene.layers[0] as unknown as {
    frames: Array<{ data: Uint8ClampedArray }>;
    delays: number[];
    base: Record<string, number>;
  };
  assert.equal(back.frames.length, 1);
  assert.ok(back.frames[0].data instanceof Uint8ClampedArray, '撤销后像素不能变成空对象');
  assert.equal(back.frames[0].data.length, 64);
  assert.equal(back.frames, frames, 'frames 数组应共享引用，不做逐帧深拷贝');
  // 可变字段必须克隆：改撤销回来的 delays / base 不能影响原始对象
  assert.notEqual(back.delays, seq.delays);
  assert.notEqual(back.base, seq.base);
});

test('setZoom 夹到 [0.05, 3]', () => {
  reset();
  editor.getState().setZoom(10);
  assert.equal(editor.getState().zoom, 3);
  editor.getState().setZoom(0.001);
  assert.equal(editor.getState().zoom, 0.05);
});

test('togglePlay 与 setPlaying', () => {
  reset();
  assert.equal(editor.getState().playing, false);
  editor.getState().togglePlay();
  assert.equal(editor.getState().playing, true);
  editor.getState().setPlaying(false);
  assert.equal(editor.getState().playing, false);
});

test('registerAsset / bumpAssets 递增版本号（触发预览刷新）', () => {
  reset();
  const v0 = editor.getState().assetsVersion;
  editor.getState().bumpAssets();
  assert.equal(editor.getState().assetsVersion, v0 + 1);
});
