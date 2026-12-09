/**
 * 工程序列化 / 反序列化。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  serializeProject,
  parseProject,
  isSerializable,
  saveLocal,
  loadLocal,
  clearLocal,
} from '../../../src/lib/project';
import { PRESETS } from '../../../src/lib/presets';
import { sampleKeyframes } from '../../../src/lib/anim';
import { planFrameCount } from '../../../src/lib/encoder';
import type { Layer, Scene } from '../../../src/lib/types';

const scene = (layers: Layer[] = []): Scene => ({
  width: 540,
  height: 720,
  fps: 20,
  duration: 3,
  background: { type: 'solid', color: '#ffffff', color2: '#000000', angle: 0 },
  layers,
});

const textLayer = {
  id: 'l1',
  name: '标题',
  type: 'text',
  visible: true,
  keyframes: [{ t: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' }],
  base: { x: 10, y: 20, scale: 1, rotation: 0, opacity: 1 },
  text: '你好',
  fontFamily: 'sans-serif',
  fontSize: 48,
  fontWeight: 700,
  color: '#000000',
  align: 'center',
  lineHeight: 1.3,
  letterSpacing: 0,
  typewriter: 0,
  stroke: null,
  shadow: null,
  background: null,
} as unknown as Layer;

const seqLayer = {
  id: 's1',
  name: '序列',
  type: 'sequence',
  visible: true,
  keyframes: [],
  base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
  source: 'frames',
  srcWidth: 100,
  srcHeight: 100,
  width: 300,
  frames: [{ width: 100, height: 100, data: new Uint8ClampedArray(40000) }],
  delays: [100],
  totalMs: 100,
  radius: 0,
  offsetMs: 0,
} as unknown as Layer;

test('isSerializable：只有序列图层不可序列化', () => {
  assert.equal(isSerializable(scene()), true);
  assert.equal(isSerializable(scene([textLayer])), true);
  assert.equal(isSerializable(scene([textLayer, seqLayer])), false);
});

test('serializeProject 剔除序列图层，并把名字记进 droppedLayers', () => {
  const json = serializeProject('我的工程', 'xhs-3x4', scene([textLayer, seqLayer]));
  const data = JSON.parse(json);
  assert.equal(data.format, 'colortrue-gif');
  assert.equal(data.version, 2);
  assert.equal(data.name, '我的工程');
  assert.equal(data.presetId, 'xhs-3x4');
  assert.equal(data.scene.layers.length, 1);
  assert.equal(data.scene.layers[0].id, 'l1');
  assert.deepEqual(data.droppedLayers, ['序列']);
  // frames 不能进 JSON：哪怕只留空对象也是污染。
  // 注意不能搜裸的 'frames' —— 'keyframes' 里也含这个词。
  assert.ok(!json.includes('"frames":'), '序列图层的 frames 不该出现在 JSON 里');
  assert.ok(!json.includes('"delays":'), '序列图层的 delays 不该出现在 JSON 里');
});

test('serializeProject 不修改传入的场景', () => {
  const s = scene([textLayer, seqLayer]);
  serializeProject('x', 'xhs-3x4', s);
  assert.equal(s.layers.length, 2, '序列化不能就地删图层，否则画布上的序列会消失');
});

test('往返：序列化 → 解析得到等价场景', () => {
  const origin = scene([textLayer]);
  const parsed = parseProject(serializeProject('p', 'xhs-3x4', origin));
  assert.equal(parsed.scene.width, 540);
  assert.equal(parsed.scene.duration, 3);
  assert.equal(parsed.scene.layers.length, 1);
  const l = parsed.scene.layers[0] as unknown as Record<string, unknown>;
  assert.equal(l.text, '你好');
  assert.equal(l.fontSize, 48);
  assert.deepEqual(l.keyframes, textLayer.keyframes);
});

test('parseProject：format 不对要抛错', () => {
  assert.throws(() => parseProject(JSON.stringify({ format: 'other', scene: scene() })), /工程文件/);
  assert.throws(() => parseProject('not json'), /JSON|Unexpected/);
  assert.throws(() => parseProject('null'), /工程文件|结构/);
});

test('parseProject：场景结构缺失要抛错', () => {
  assert.throws(() => parseProject(JSON.stringify({ format: 'colortrue-gif' })), /结构异常/);
  assert.throws(
    () => parseProject(JSON.stringify({ format: 'colortrue-gif', scene: { layers: 'x' } })),
    /结构异常/
  );
});

test('parseProject：兼容 v1 缺省字段（宽高/帧率/时长/背景/visible/base/keyframes）', () => {
  const v1 = {
    format: 'colortrue-gif',
    version: 1,
    name: '老工程',
    presetId: 'xhs-3x4',
    scene: {
      width: 0,
      height: 0,
      fps: 0,
      duration: 0,
      layers: [{ id: 'a', name: '旧层', type: 'text', visible: undefined }],
    },
  };
  const parsed = parseProject(JSON.stringify(v1));
  const s = parsed.scene;
  assert.equal(s.width, 540, '缺失宽度回落 540');
  assert.equal(s.height, 720);
  assert.equal(s.fps, 20);
  assert.equal(s.duration, 3);
  assert.ok(s.background && s.background.type !== undefined, '缺背景要补默认背景');
  const l = s.layers[0] as unknown as Record<string, unknown>;
  assert.equal(l.visible, true, 'undefined 的 visible 视为可见');
  assert.deepEqual(l.keyframes, [], '缺 keyframes 补空数组');
  assert.deepEqual(l.base, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
});

test('parseProject：v1 残留的 sequence 图层被丢弃（frames 已丢）', () => {
  const v1 = {
    format: 'colortrue-gif',
    version: 1,
    name: '老工程',
    presetId: 'xhs-3x4',
    scene: {
      ...scene([textLayer, seqLayer]),
    },
  };
  const parsed = parseProject(JSON.stringify(v1));
  assert.equal(parsed.scene.layers.length, 1);
  assert.equal(parsed.scene.layers[0].id, 'l1');
});

test('parseProject：未知 presetId 回落到第一个预设', () => {
  const data = { format: 'colortrue-gif', version: 2, name: 'x', presetId: 'gone', scene: scene() };
  const parsed = parseProject(JSON.stringify(data));
  assert.equal(parsed.presetId, PRESETS[0].id);
});

test('parseProject：乱序 / 重复 / 越界的关键帧被规整（否则动画整体错位）', () => {
  // sampleKeyframes 假定数组已升序（直接相邻配对插值）。工程文件是外部输入：
  // 手工改过或旧版导出的常见乱序，载入后动画会错位且不报错。
  const kf = (t: number, x: number) => ({ t, x, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' });
  const messy = {
    format: 'colortrue-gif',
    version: 2,
    name: '乱序',
    presetId: 'xhs-3x4',
    scene: {
      ...scene(),
      duration: 2.5,
      layers: [
        {
          ...textLayer,
          keyframes: [
            kf(2.5, 100),
            kf(0, 0),
            kf(1, 40),
            kf(1, 41), // 与上一条同一时刻 → 只留先到的
            kf(9, 200), // 超出时长 → 钳到 2.5
            { t: 'nope' }, // 非数值 → 丢弃
          ],
        },
      ],
    },
  };
  const parsed = parseProject(JSON.stringify(messy));
  const frames = (parsed.scene.layers[0] as unknown as { keyframes: Array<{ t: number; x?: number }> }).keyframes;
  assert.deepEqual(frames.map((k) => k.t), [0, 1, 2.5]);
  assert.equal(frames[1].x, 40, '同一时刻保留先到的那个');
  assert.ok(frames.every((k) => k.t >= 0 && k.t <= 2.5));

  // 规整后插值必须正确：t=1.75 落在 1(x=40) 与 2.5(x=100) 之间 → 70
  const x = sampleKeyframes(frames as never, 1.75).x;
  assert.ok(Math.abs(x - 70) < 1e-6, `插值应为 70，实际 ${x}`);
});

test('parseProject：没有关键帧的图层补空数组（不能被 JSON 里的 null 带过去）', () => {
  const parsed = parseProject(
    JSON.stringify({
      format: 'colortrue-gif',
      version: 2,
      name: 'x',
      presetId: 'xhs-3x4',
      scene: { ...scene(), layers: [{ ...textLayer, keyframes: null }] },
    })
  );
  assert.deepEqual((parsed.scene.layers[0] as unknown as { keyframes: unknown[] }).keyframes, []);
});

test('parseProject：layers 里的 null / 字符串被丢弃，不会让整个工程载入失败', () => {
  // 早先 `.filter(l => l.type !== 'sequence')` 直接读 l.type：
  // layers 数组里只要有一个 null，整个工程就抛 TypeError，
  // 用户看到的不是「有一层坏了」，而是「工程打不开」。
  const parsed = parseProject(
    JSON.stringify({
      format: 'colortrue-gif',
      version: 2,
      name: 'x',
      presetId: 'xhs-3x4',
      scene: { ...scene(), layers: [textLayer, null, 'oops', 42, { noType: true }] },
    })
  );
  assert.equal(parsed.scene.layers.length, 1);
  assert.equal((parsed.scene.layers[0] as unknown as { id: string }).id, 'l1');
});

test('parseProject：非法 fps / duration 被夹回可用范围（NaN 帧数会卡死标签页）', () => {
  // 这些值直接进 planFrameCount(duration, fps)。
  // 早先 fps=1e9 会让帧数变成 30 亿，runner 直接卡死；duration='abc' 会变 NaN。
  const cases: Array<[unknown, unknown, number, number]> = [
    [-20, 3, 20, 3],
    [0.5, 3, 1, 3],
    [1e9, 3, 60, 3],
    [20, -5, 20, 3],
    [20, 'abc', 20, 3],
    [20, 1e9, 20, 60],
  ];
  for (const [fps, duration, wantFps, wantDur] of cases) {
    const parsed = parseProject(
      JSON.stringify({
        format: 'colortrue-gif',
        version: 2,
        name: 'x',
        presetId: 'xhs-3x4',
        scene: { ...scene(), fps, duration },
      })
    );
    assert.equal(parsed.scene.fps, wantFps, `fps=${String(fps)} 应夹到 ${wantFps}`);
    assert.equal(parsed.scene.duration, wantDur, `duration=${String(duration)} 应夹到 ${wantDur}`);
    const frames = planFrameCount(parsed.scene.duration, parsed.scene.fps);
    assert.ok(Number.isFinite(frames) && frames >= 2 && frames <= 60 * 60, `帧数 ${frames} 不可用`);
  }
});

test('parseProject：尺寸被夹到 8~4096（0 或超大值都会让渲染尺寸异常）', () => {
  const parsed = parseProject(
    JSON.stringify({
      format: 'colortrue-gif',
      version: 2,
      name: 'x',
      presetId: 'xhs-3x4',
      scene: { ...scene(), width: 1e9, height: -3 },
    })
  );
  assert.equal(parsed.scene.width, 4096);
  assert.equal(parsed.scene.height, 720, '负数高度回落默认值，而不是夹到 8');
});

test('parseProject：未知背景类型回落透明，颜色与角度保留可用值', () => {
  const parsed = parseProject(
    JSON.stringify({
      format: 'colortrue-gif',
      version: 2,
      name: 'x',
      presetId: 'xhs-3x4',
      scene: { ...scene(), background: { type: 'weird', color: '#123456', color2: '', angle: 'NaN' } },
    })
  );
  const bg = parsed.scene.background;
  assert.equal(bg.type, 'transparent', '不认识的类型按透明，避免铺出一片黑');
  assert.equal(bg.color, '#123456');
  assert.equal(bg.color2, '#000', '空字符串颜色回落默认值');
  assert.equal(bg.angle, 0);
});

test('parseProject：图层 base 的脏值被规整，opacity 夹在 0~1', () => {
  const parsed = parseProject(
    JSON.stringify({
      format: 'colortrue-gif',
      version: 2,
      name: 'x',
      presetId: 'xhs-3x4',
      scene: {
        ...scene(),
        layers: [
          { ...textLayer, base: { x: 'NaN', y: 5, scale: 0, rotation: 0, opacity: 99 } },
        ],
      },
    })
  );
  const base = (parsed.scene.layers[0] as unknown as { base: Record<string, number> }).base;
  assert.equal(base.x, 0);
  assert.equal(base.y, 5);
  assert.equal(base.opacity, 1, 'opacity 必须夹到 1，否则整层不可见');
});

test('saveLocal / loadLocal / clearLocal 走 localStorage 存档', () => {
  clearLocal();
  assert.equal(loadLocal(), null);

  const ok = saveLocal(JSON.parse(serializeProject('存档', 'xhs-1x1', scene([textLayer]))));
  assert.equal(ok, true);
  const back = loadLocal();
  assert.ok(back);
  assert.equal(back.name, '存档');
  assert.equal(back.presetId, 'xhs-1x1');
  assert.equal(back.scene.layers.length, 1);

  clearLocal();
  assert.equal(loadLocal(), null, '清档后应恢复 null');
});

test('loadLocal 遇到损坏内容返回 null 而不是抛错', () => {
  clearLocal();
  localStorage.setItem('colortrue.project.v1', '{不是 json');
  assert.equal(loadLocal(), null);
  clearLocal();
});
