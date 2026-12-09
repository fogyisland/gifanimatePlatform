/**
 * 关键帧求值：边界、缓动、步进、帧网格。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EASINGS, sampleKeyframes, resolveTransform, typewriterCount, frameTimes } from '../../../src/lib/anim';
import type { EasingName, Keyframe, Layer } from '../../../src/lib/types';

const kf = (t: number, patch: Partial<Keyframe> = {}, easing: EasingName = 'linear'): Keyframe => ({
  t,
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  easing,
  ...patch,
});

test('空关键帧轨返回中性变换', () => {
  const r = sampleKeyframes([], 1.23);
  assert.deepEqual(r, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
});

test('时间落在首帧之前 / 末帧之后都夹到端点', () => {
  const frames = [kf(1, { x: 10 }), kf(2, { x: 50 })];
  assert.equal(sampleKeyframes(frames, 0).x, 10);
  assert.equal(sampleKeyframes(frames, -5).x, 10);
  assert.equal(sampleKeyframes(frames, 2).x, 50);
  assert.equal(sampleKeyframes(frames, 99).x, 50);
});

test('时长边界：正好等于首末端点取端点原值', () => {
  const frames = [kf(0, { opacity: 0 }), kf(1, { opacity: 1, x: 100 })];
  assert.equal(sampleKeyframes(frames, 0).opacity, 0);
  assert.equal(sampleKeyframes(frames, 1).x, 100);
  assert.equal(sampleKeyframes(frames, 1).opacity, 1);
});

test('线性补间在区间中点取几何平均位置', () => {
  const frames = [kf(0, { x: 0 }), kf(2, { x: 200 })];
  assert.equal(sampleKeyframes(frames, 1).x, 100);
  assert.equal(sampleKeyframes(frames, 0.5).x, 50);
  assert.equal(sampleKeyframes(frames, 1.5).x, 150);
});

test('缓动曲线端点都为 0 / 1，且中间单调', () => {
  for (const name of Object.keys(EASINGS) as EasingName[]) {
    const e = EASINGS[name];
    // 回弹用三次多项式展开，端点会留 1e-16 级浮点尾数，不能用严格相等
    assert.ok(Math.abs(e(0)) < 1e-9, `${name}(0) = ${e(0)}`);
    assert.ok(Math.abs(e(1) - 1) < 1e-9, `${name}(1) = ${e(1)}`);
  }
  // 逐点检查线性、三次缓入缓出都在 [0,1] 内且递增
  // （backOut 会先冲过头再回来，不在这一组里）
  for (const name of ['linear', 'easeIn', 'easeOut', 'easeInOut'] as EasingName[]) {
    let prev = -Infinity;
    for (let i = 0; i <= 20; i++) {
      const v = EASINGS[name](i / 20);
      assert.ok(v >= 0 && v <= 1, `${name} 越界 ${v}`);
      assert.ok(v >= prev, `${name} 非单调 @${i / 20}`);
      prev = v;
    }
  }
});

test('step 缓动在关键帧时刻完成切换（不再晚一帧）', () => {
  // 三帧：0s x=0、1s x=100、2s x=200，全部阶跃
  const frames = [kf(0, { x: 0 }, 'step'), kf(1, { x: 100 }, 'step'), kf(2, { x: 200 }, 'step')];
  // 正好到 1s 时必须已经是第二帧的值。早先 EASINGS.step 恒为 0，
  // 这里会返回 x=0，导出时阶跃动画整体晚一帧。
  assert.equal(sampleKeyframes(frames, 1).x, 100);
  assert.equal(sampleKeyframes(frames, 0.999).x, 0);
  assert.equal(sampleKeyframes(frames, 1.5).x, 100);
  assert.equal(sampleKeyframes(frames, 2).x, 200);
});

test('乱序关键帧也能正确插值（外部工程文件不能依赖调用方先排序）', () => {
  // sampleKeyframes 是相邻配对插值，乱序不报错只错位。
  // 工程文件是外部输入，手工改过 / 旧版导出的乱序很常见。
  const ordered = [kf(0, { x: 0 }), kf(1, { x: 40 }), kf(2.5, { x: 100 })];
  const messy = [ordered[2], ordered[0], ordered[1]];
  assert.equal(sampleKeyframes(messy, 1.75).x, 70);
  assert.equal(sampleKeyframes(messy, 0).x, 0);
  assert.equal(sampleKeyframes(messy, 99).x, 100);
  // 不能改调用方的数组（历史快照共享 frames 引用）
  assert.deepEqual(messy.map((f) => f.t), [2.5, 0, 1]);
});

test('easing 取的是「区间起点关键帧」的缓动，未知值回落线性', () => {
  const frames = [kf(0, { x: 0 }, 'easeOut'), kf(1, { x: 100 }, 'step')];
  // easeOut 在 t=0.5 → 1-(0.5)^3 = 0.875
  assert.equal(sampleKeyframes(frames, 0.5).x, 87.5);
  const bad = [kf(0, { x: 0 }, 'nope' as EasingName), kf(1, { x: 100 })];
  assert.equal(sampleKeyframes(bad, 0.5).x, 50);
});

test('不透明度被夹在 0~1（回弹缓动会越过端点）', () => {
  const frames = [kf(0, { opacity: 0 }, 'backOut'), kf(1, { opacity: 1 })];
  for (let i = 0; i <= 20; i++) {
    const v = sampleKeyframes(frames, i / 20).opacity;
    assert.ok(v >= 0 && v <= 1, `opacity 越界 ${v} @${i / 20}`);
  }
});

test('相同时间的关键帧不会除零', () => {
  const frames = [kf(1, { x: 0 }), kf(1, { x: 100 })];
  const v = sampleKeyframes(frames, 1);
  assert.ok(Number.isFinite(v.x));
});

test('resolveTransform：无关键帧用 base，有关键帧忽略 base', () => {
  const base = { x: 7, y: 8, scale: 2, rotation: 9, opacity: 0.5 };
  const plain = { keyframes: [], base } as Layer;
  assert.deepEqual(resolveTransform(plain, 3), base);

  const animated = { keyframes: [kf(0, { x: 0 }), kf(1, { x: 10 })], base } as Layer;
  assert.equal(resolveTransform(animated, 0.5).x, 5);
  assert.equal(resolveTransform(animated, 0.5).y, 0); // 来自关键帧，不是 base 的 8
});

test('打字机：进度 0 与 1 是精确边界，中间向下取整', () => {
  assert.equal(typewriterCount('abc', 0), 0);
  assert.equal(typewriterCount('abc', 1), 3);
  assert.equal(typewriterCount('abc', 1.5), 3);
  assert.equal(typewriterCount('abc', -1), 0);
  assert.equal(typewriterCount('abcd', 0.5), 2);
  assert.equal(typewriterCount('abcde', 0.5), 2); // floor(2.5)
  assert.equal(typewriterCount('', 0.5), 0);
});

test('frameTimes：帧数 = round(duration*fps)，且至少 2 帧', () => {
  assert.equal(frameTimes(3, 20).length, 60);
  assert.equal(frameTimes(1, 1).length, 2, '1 秒 1fps 也要有 2 帧才不会静止');
  assert.equal(frameTimes(2, 12).length, 24);
  // 帧间隔 1/fps，最后一帧按 duration 回绕
  const t = frameTimes(1, 4);
  assert.deepEqual(t, [0, 0.25, 0.5, 0.75]);
  // 取模避免末帧越过 duration，导致刚好落在空白的下一循环首帧
  for (const v of frameTimes(1.1, 10)) assert.ok(v >= 0 && v < 1.1);
});
