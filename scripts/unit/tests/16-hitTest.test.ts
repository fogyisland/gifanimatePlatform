/**
 * 画布命中测试。
 *
 * 必须与 renderer 用同一套几何：点得到的地方 = 画出来的地方。
 * 这里在无 canvas 的 Node 环境走「保守估算」分支（中文按全角计宽）。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textLocalBox, layerLocalBox, hitsLayer, hitTest } from '../../../src/lib/hitTest';
import type { Asset, Layer, Scene, TextLayer } from '../../../src/lib/types';

function textLayer(patch: Partial<TextLayer> = {}): TextLayer {
  return {
    id: 't1',
    name: '文字',
    type: 'text',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    text: '中文',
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
  };
}

function sceneOf(layers: Layer[], w = 540, h = 720): Scene {
  return {
    width: w,
    height: h,
    fps: 20,
    duration: 3,
    background: { type: 'solid', color: '#ffffff', color2: '#000000', angle: 0 },
    layers,
  };
}

const noAssets = new Map<string, Asset>();

test('估算分支：中文按全角计宽（不是等宽 0.6 倍）', () => {
  // 2 个汉字 × 40px = 80，center 对齐 → -40 ~ 40
  const box = textLocalBox(textLayer(), 0);
  assert.equal(box.x0, -40);
  assert.equal(box.x1, 40);
  // 若仍按旧估算 0.6 倍会得到 ±24，两端各 16px 点不中
  assert.ok(box.x1 > 30, `右边界 ${box.x1} 仍偏窄`);
});

test('align 决定水平落点：left 从原点向右，right 在原点左侧', () => {
  const left = textLocalBox(textLayer({ align: 'left' }), 0);
  assert.equal(left.x0, 0);
  assert.equal(left.x1, 80);

  const right = textLocalBox(textLayer({ align: 'right' }), 0);
  assert.equal(right.x0, -80);
  assert.equal(right.x1, 0);

  const center = textLocalBox(textLayer({ align: 'center' }), 0);
  assert.equal(center.x0, -40);
  assert.equal(center.x1, 40);
});

test('多行：宽度取最长行，高度按行数×行高', () => {
  const box = textLocalBox(textLayer({ text: '一\n一二三四', lineHeight: 1.3, fontSize: 40 }), 0);
  // 4 个字 × 40 = 160，center → ±80
  assert.equal(box.x1 - box.x0, 160);
  // 2 行 × 40 × 1.3 = 104
  assert.equal(box.y1 - box.y0, 104);
});

test('打字机：只量此刻真正画出的部分', () => {
  const full = textLocalBox(textLayer({ text: '一二三四', typewriter: 2 }), 2);
  assert.equal(full.x1 - full.x0, 160);
  const half = textLocalBox(textLayer({ text: '一二三四', typewriter: 2 }), 1);
  assert.equal(half.x1 - half.x0, 80);
  const none = textLocalBox(textLayer({ text: '一二三四', typewriter: 2 }), 0);
  assert.equal(none.x1 - none.x0, 0);
});

test('描边把框向外扩半个线宽', () => {
  const plain = textLocalBox(textLayer(), 0);
  const stroked = textLocalBox(textLayer({ stroke: { color: '#000', width: 10 } }), 0);
  assert.equal(stroked.x0, plain.x0 - 5);
  assert.equal(stroked.x1, plain.x1 + 5);
  assert.equal(stroked.y0, plain.y0 - 5);
  assert.equal(stroked.y1, plain.y1 + 5);
});

test('文字底色块比文字再大一圈', () => {
  const box = textLocalBox(
    textLayer({ background: { color: '#fff', paddingX: 20, paddingY: 12, radius: 6 } }),
    0
  );
  const plain = textLocalBox(textLayer(), 0);
  // 水平方向完整外扩 padding；竖直方向按 renderer 的规则内缩 2px（圆角边框补偿）
  assert.equal(box.x0, plain.x0 - 20);
  assert.equal(box.x1, plain.x1 + 20);
  assert.equal(box.y0, plain.y0 - 10);
  assert.equal(box.y1, plain.y1 + 10);
});

test('非文字图层的局部框以原点为中心', () => {
  const shape = {
    id: 's1',
    name: '矩形',
    type: 'shape',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    shape: 'rect',
    width: 120,
    height: 80,
    fill: '#1c4ed8',
    radius: 0,
  } as unknown as Layer;
  const box = layerLocalBox(shape, 0, noAssets);
  assert.deepEqual(box, { x0: -60, y0: -40, x1: 60, y1: 40 });
});

test('图片按原始宽高比算高（比例不丢）', () => {
  const img = {
    id: 'i1',
    name: '图',
    type: 'image',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    assetId: 'a1',
    width: 200,
    fit: 'contain',
    radius: 0,
  } as unknown as Layer;
  const empty = layerLocalBox(img, 0, new Map());
  assert.deepEqual(empty, { x0: -100, y0: -100, x1: 100, y1: 100 }, '缺资源时按正方形');

  const assets = new Map<string, Asset>([
    ['a1', { id: 'a1', name: 'a', width: 400, height: 200, bitmap: null, bytes: 0, type: 'image/png' } as unknown as Asset],
  ]);
  const box = layerLocalBox(img, 0, assets);
  assert.equal(box.y0, -50, '400×200 → 显示宽 200 时高 100，半边 50');
  assert.equal(box.y1, 50);
});

test('hitsLayer：场景中心命中、框外不命中', () => {
  const s = sceneOf([textLayer()]);
  const l = s.layers[0];
  assert.equal(hitsLayer(l, s, 0, s.width / 2, s.height / 2, noAssets), true);
  assert.equal(hitsLayer(l, s, 0, s.width / 2 + 200, s.height / 2, noAssets), false);
});

test('hitsLayer：位移后命中区跟着移动', () => {
  const layer = textLayer({ base: { x: 100, y: 0, scale: 1, rotation: 0, opacity: 1 } });
  const s = sceneOf([layer]);
  const cx = s.width / 2 + 100;
  assert.equal(hitsLayer(layer, s, 0, cx, s.height / 2, noAssets), true);
  assert.equal(hitsLayer(layer, s, 0, s.width / 2, s.height / 2, noAssets), false);
});

test('hitsLayer：缩放后命中区同比放大', () => {
  const base = { x: 0, y: 0, scale: 2, rotation: 0, opacity: 1 };
  const layer = textLayer({ base });
  const s = sceneOf([layer]);
  // 原框 ±40，放大 2 倍后 ±80
  assert.equal(hitsLayer(layer, s, 0, s.width / 2 + 75, s.height / 2, noAssets), true);
  assert.equal(hitsLayer(layer, s, 0, s.width / 2 + 85, s.height / 2, noAssets), false);
});

test('hitsLayer：旋转 90° 后横竖两个方向对调', () => {
  const layer = textLayer({ base: { x: 0, y: 0, scale: 1, rotation: 90, opacity: 1 }, text: '一二三四五六' });
  const s = sceneOf([layer]);
  const cx = s.width / 2;
  const cy = s.height / 2;
  // 原框宽 240 高 52，旋转 90° 后变成高 240
  assert.equal(hitsLayer(layer, s, 0, cx, cy + 100, noAssets), true, '竖直方向应命中');
  assert.equal(hitsLayer(layer, s, 0, cx + 100, cy, noAssets), false, '水平方向应不命中');
});

test('hitsLayer：不可见 / 近乎透明的图层一律不命中', () => {
  const s = sceneOf([textLayer()]);
  const hidden = { ...s.layers[0], visible: false } as Layer;
  assert.equal(hitsLayer(hidden, s, 0, s.width / 2, s.height / 2, noAssets), false);

  const faded = textLayer({ base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 0.01 } });
  assert.equal(hitsLayer(faded, s, 0, s.width / 2, s.height / 2, noAssets), false);
});

test('hitsLayer：有关键帧时用插值后的变换判断命中', () => {
  const kf0 = { t: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' as const };
  const kf1 = { t: 2, x: 200, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' as const };
  const layer = textLayer({ keyframes: [kf0, kf1] });
  const s = sceneOf([layer]);
  // t=1 时 x=100
  assert.equal(hitsLayer(layer, s, 1, s.width / 2 + 100, s.height / 2, noAssets), true);
  assert.equal(hitsLayer(layer, s, 1, s.width / 2, s.height / 2, noAssets), false);
  // 动画开始前在原地
  assert.equal(hitsLayer(layer, s, 0, s.width / 2, s.height / 2, noAssets), true);
});

test('hitTest 从上往下取第一个命中的图层', () => {
  const lower = textLayer({ id: 'lower', text: '一二' });
  const upper = textLayer({ id: 'upper', text: '一二' });
  const s = sceneOf([lower, upper]);
  const hit = hitTest(s, 0, s.width / 2, s.height / 2, noAssets);
  assert.equal(hit?.id, 'upper', '数组末尾是最上层');
});

test('hitTest 都点不中返回 null', () => {
  const s = sceneOf([textLayer()]);
  assert.equal(hitTest(s, 0, 2, 2, noAssets), null);
  assert.equal(hitTest(sceneOf([]), 0, 100, 100, noAssets), null);
});

test('hitTest 跳过不可见图层，取下一个可命中的', () => {
  const lower = textLayer({ id: 'lower' });
  const upper = { ...textLayer({ id: 'upper' }), visible: false } as Layer;
  const s = sceneOf([lower, upper]);
  const hit = hitTest(s, 0, s.width / 2, s.height / 2, noAssets);
  assert.equal(hit?.id, 'lower');
});
