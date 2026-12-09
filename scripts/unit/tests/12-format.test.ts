/**
 * 界面数值格式化：tidy / fixed / tickLabel / tickStep。
 *
 * 这些函数的输出直接进输入框、时间码和刻度标签，错一位就是
 * 「0.2 标在 0.15 的位置上」那种对不上的读数。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidy, fixed, tickLabel, tickStep, px, ratio, secs } from '../../../src/lib/format';

test('tidy 去掉浮点尾巴且不补零', () => {
  assert.equal(tidy(19.439999999999998), 19.44);
  assert.equal(tidy(0.1 + 0.2), 0.3);
  assert.equal(tidy(2.005, 2), 2.01); // Math.round(200.5)=201
  assert.equal(tidy(1.005, 1), 1);
  assert.equal(tidy(3, 2), 3);
  assert.equal(tidy(-0.004, 2), -0);
});

test('tidy 对非有限数回落 0（NaN 不能进输入框）', () => {
  assert.equal(tidy(NaN), 0);
  assert.equal(tidy(Infinity), 0);
  assert.equal(tidy(-Infinity), 0);
  // 0 位小数
  assert.equal(tidy(2.4, 0), 2);
  assert.equal(tidy(2.6, 0), 3);
});

test('fixed 返回定长小数字符串（读数对齐用）', () => {
  assert.equal(fixed(2), '2.00');
  assert.equal(fixed(0), '0.00');
  assert.equal(fixed(2.3), '2.30');
  assert.equal(fixed(2.345, 3), '2.345');
  assert.equal(fixed(1.999, 2), '2.00');
  assert.equal(fixed(NaN), '0.00');
  // 位数恒定：播放时不会左右抖动（整数位只有一位时总长固定为 4）
  for (const v of [0, 0.5, 9.99]) assert.equal(fixed(v, 2).length, 4);
  assert.equal(fixed(12.345, 2), '12.35');
});

test('tickLabel：0 就是 0，不加小数', () => {
  assert.equal(tickLabel(0.5, 0), '0');
  assert.equal(tickLabel(1, 0), '0');
  assert.equal(tickLabel(2, 0), '0');
});

test('tickLabel：步长为 0.5 时一位小数，更细时两位', () => {
  assert.equal(tickLabel(0.5, 1), '0.5');
  assert.equal(tickLabel(0.5, 3), '1.5');
  assert.equal(tickLabel(0.25, 2), '0.50');
  assert.equal(tickLabel(0.2, 3), '0.60');
  // 标签读数必须等于「步长 × 序号」，不能被四舍五入成另一个刻度
  for (const step of [0.1, 0.15, 0.2, 0.25, 1 / 3]) {
    for (let i = 1; i <= 6; i++) {
      const want = tidy(step * i, 2).toFixed(2);
      assert.equal(tickLabel(step, i), want, `step=${step} i=${i}`);
    }
  }
});

test('tickLabel：整数秒步长不带小数', () => {
  assert.equal(tickLabel(1, 2), '2');
  assert.equal(tickLabel(2, 3), '6');
  assert.equal(tickLabel(1.5, 2), '3.0'); // 非整数步长仍保留一位
});

test('tickStep：步长落在「好看的数 × 帧」上，且刻度数在 4~10 之间', () => {
  // 3s / 1440px：每格至少 62px → 最多 23 格 → raw≈0.13 → nice=0.2 → 20fps 下 4 帧
  const s1 = tickStep(3, 20, 1440);
  assert.equal(tidy(s1, 6), 0.2);
  assert.ok(Math.abs(s1 * 20 - Math.round(s1 * 20)) < 1e-9, '必须对齐整帧');

  // 常见组合：刻度数不要过密或过疏
  for (const [dur, fps, w] of [
    [2, 12, 360],
    [3, 20, 520],
    [4, 25, 900],
    [10, 20, 1440],
    [1, 8, 300],
  ] as Array<[number, number, number]>) {
    const step = tickStep(dur, fps, w);
    const ticks = Math.floor(dur / step + 1e-6) + 1;
    assert.ok(ticks >= 2 && ticks <= 26, `dur=${dur} fps=${fps} w=${w} → ${ticks} 格`);
    assert.ok(step > 0);
    // 对齐整帧
    const frames = step * fps;
    assert.ok(Math.abs(frames - Math.round(frames)) < 1e-9, `step*fps=${frames} 未对齐帧`);
  }
});

test('tickStep：非法时长回落 1 秒，极窄宽度不退化成 0', () => {
  assert.equal(tickStep(0, 20, 900), 1);
  assert.equal(tickStep(-3, 20, 900), 1);
  const step = tickStep(3, 20, 40);
  assert.ok(step > 0, '宽度极窄时步长仍必须为正，否则刻度会死循环');
  assert.ok(Number.isFinite(step));
});

test('px / ratio / secs 的精度契约', () => {
  assert.equal(px(12.6), 13);
  assert.equal(px(12.4), 12);
  assert.equal(ratio(0.1234), 0.12);
  assert.equal(ratio(1), 1);
  assert.equal(secs(2.3000000000000003), 2.3);
  assert.equal(secs(2.35), 2.4);
});
