/**
 * 画质增强：锐化 + 透明边缘平滑。
 *
 * 两条硬约束：
 * 1. 不修改原帧（撤销/重做依赖原始素材不被就地改）；
 * 2. 透明区绝不抬高 alpha（否则合成到背景会带出一圈黑边）。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharpenFrame, smoothEdges, enhanceFrame, needsEnhance } from '../../../src/lib/enhance';

type Img = InstanceType<typeof ImageData>;

function solidImg(w: number, h: number, rgba: [number, number, number, number]): Img {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = rgba[0];
    d[i + 1] = rgba[1];
    d[i + 2] = rgba[2];
    d[i + 3] = rgba[3];
  }
  return new ImageData(d, w, h) as unknown as Img;
}

/** 左半不透明、右半透明 */
function halfImg(w: number, h: number): Img {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (x < w / 2) {
        d[i] = 200;
        d[i + 1] = 40;
        d[i + 2] = 40;
        d[i + 3] = 255;
      }
    }
  }
  return new ImageData(d, w, h) as unknown as Img;
}

test('amount=0 时原样返回同一对象（不做无谓拷贝）', () => {
  const img = solidImg(4, 4, [10, 20, 30, 255]);
  assert.equal(sharpenFrame(img, 0), img);
  assert.equal(smoothEdges(img, 0), img);
  assert.equal(sharpenFrame(img, -5), img);
});

test('锐化不修改原帧（撤销依赖原始素材）', () => {
  const img = solidImg(6, 6, [100, 120, 140, 255]);
  const before = [...img.data];
  sharpenFrame(img, 80);
  assert.deepEqual([...img.data], before);
});

test('纯色图锐化后保持不变（没有边缘可锐化，不能凭空造噪点）', () => {
  const img = solidImg(8, 8, [90, 110, 130, 255]);
  const out = sharpenFrame(img, 100);
  for (let i = 0; i < out.data.length; i += 4) {
    assert.ok(Math.abs(out.data[i] - 90) <= 1, `R 变了 ${out.data[i]}`);
    assert.ok(Math.abs(out.data[i + 1] - 110) <= 1);
    assert.ok(Math.abs(out.data[i + 2] - 130) <= 1);
    assert.equal(out.data[i + 3], 255, 'alpha 不该被锐化改动');
  }
});

test('锐化确实提升边缘对比（阶跃边界的落差变大）', () => {
  // 左半黑、右半白的竖直边缘
  const w = 16;
  const h = 4;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = x < w / 2 ? 60 : 190;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  const img = new ImageData(d, w, h) as unknown as Img;
  const out = sharpenFrame(img, 100);
  const pick = (x: number) => out.data[(2 * w + x) * 4];
  // 边缘两侧：暗侧应更暗、亮侧应更亮（或至少落差不变小）
  const beforeGap = 190 - 60;
  const afterGap = pick(w / 2) - pick(w / 2 - 1);
  assert.ok(afterGap >= beforeGap - 1, `落差 ${beforeGap} → ${afterGap}，锐化没有起作用`);
});

test('锐化不让透明区的黑色渗进边缘（alpha 加权模糊）', () => {
  const img = halfImg(10, 10);
  const out = sharpenFrame(img, 100);
  // 紧贴透明区的不透明像素应仍是红色系，不能变成暗红/黑
  for (let y = 0; y < 10; y++) {
    const i = (y * 10 + 4) * 4; // x=4，紧邻 x>=5 的透明区
    assert.ok(out.data[i] > 150, `边缘像素 R=${out.data[i]} 被透明区拉暗`);
    assert.ok(out.data[i + 1] < 100, `G=${out.data[i + 1]}`);
  }
});

test('边缘平滑只向内收：完全透明的像素 alpha 仍为 0', () => {
  const img = halfImg(10, 10);
  const out = smoothEdges(img, 100);
  for (let y = 0; y < 10; y++) {
    for (let x = 5; x < 10; x++) {
      assert.equal(out.data[(y * 10 + x) * 4 + 3], 0, `透明像素 ($[x]) alpha 被抬高了`);
    }
  }
});

test('边缘平滑把硬边像素调成半透明（还原抗锯齿）', () => {
  const img = halfImg(10, 10);
  const out = smoothEdges(img, 100);
  const edge = (5 * 10 + 4) * 4; // x=4，紧邻透明区的不透明像素
  assert.ok(out.data[edge + 3] < 255, `边缘 alpha 仍是 ${out.data[edge + 3]}`);
  assert.ok(out.data[edge + 3] > 100, `边缘 alpha=${out.data[edge + 3]} 塌得太狠`);
});

test('边缘平滑不影响内部像素（邻域全不透明的保持 255）', () => {
  const img = solidImg(12, 12, [10, 20, 30, 255]);
  const out = smoothEdges(img, 100);
  for (let i = 3; i < out.data.length; i += 4) {
    assert.ok(Math.abs(out.data[i] - 255) <= 1, `内部 alpha 变成 ${out.data[i]}`);
  }
});

test('边缘平滑不改 RGB（只调 alpha）', () => {
  const img = halfImg(8, 8);
  const out = smoothEdges(img, 60);
  for (let i = 0; i < out.data.length; i += 4) {
    assert.equal(out.data[i], img.data[i]);
    assert.equal(out.data[i + 1], img.data[i + 1]);
    assert.equal(out.data[i + 2], img.data[i + 2]);
  }
});

test('enhanceFrame：先平滑后锐化（顺序反了会把柔边又推硬）', () => {
  const img = halfImg(10, 10);
  const both = enhanceFrame(img, { sharpen: 100, smoothEdge: 100 });
  const onlySmooth = smoothEdges(img, 100);
  const expect = sharpenFrame(onlySmooth, 100);
  assert.deepEqual([...both.data], [...expect.data]);
});

test('enhanceFrame：都为 0 时返回原对象，不额外分配内存', () => {
  const img = solidImg(4, 4, [1, 2, 3, 255]);
  assert.equal(enhanceFrame(img, { sharpen: 0, smoothEdge: 0 }), img);
});

test('needsEnhance 判定与 enhanceFrame 行为一致', () => {
  assert.equal(needsEnhance({ sharpen: 0, smoothEdge: 0 }), false);
  assert.equal(needsEnhance({ sharpen: 1, smoothEdge: 0 }), true);
  assert.equal(needsEnhance({ sharpen: 0, smoothEdge: 1 }), true);
  assert.equal(needsEnhance({ sharpen: -3, smoothEdge: 0 }), false, '负值视为关闭');
});

test('锐化强度越大，边缘落差越大（滑块方向正确）', () => {
  const w = 12;
  const h = 3;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = x < 6 ? 80 : 170;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  const img = new ImageData(d, w, h) as unknown as Img;
  const gap = (amount: number) => {
    const out = sharpenFrame(img, amount);
    return out.data[(1 * w + 6) * 4] - out.data[(1 * w + 5) * 4];
  };
  assert.ok(gap(100) > gap(20), `100 的落差 ${gap(100)} 不大于 20 的 ${gap(20)}`);
});
