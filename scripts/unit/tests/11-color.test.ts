/**
 * 色彩科学：hex 往返、Oklab 距离、对比度、混合。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hexToRgb,
  rgbToHex,
  rgbToOklab,
  oklabToRgb,
  deltaEOk,
  deltaE2000,
  rgbToLab,
  contrastRatio,
  mixRgb,
} from '../../../src/lib/color';

test('hexToRgb 支持 3 位缩写与 # 前缀可选', () => {
  assert.deepEqual(hexToRgb('#fff'), [255, 255, 255]);
  assert.deepEqual(hexToRgb('fff'), [255, 255, 255]);
  assert.deepEqual(hexToRgb('#1c4ed8'), [28, 78, 216]);
  assert.deepEqual(hexToRgb('#000000'), [0, 0, 0]);
});

test('rgbToHex 与 hexToRgb 往返一致（含大写输入、小写输出）', () => {
  const samples = ['#000000', '#ffffff', '#1c4ed8', '#e0455e', '#f2b01e', '#112233'];
  for (const hex of samples) {
    const rgb = hexToRgb(hex.toUpperCase());
    assert.equal(rgbToHex(rgb[0], rgb[1], rgb[2]), hex);
  }
});

test('rgbToHex 对越界值先夹取再取整（不产生 7 位色号）', () => {
  assert.equal(rgbToHex(255.6, 0, 128.4), '#ff0080');
  // 256 会被 padStart 成 '100' → 7 位非法色号，必须先夹到 255
  assert.equal(rgbToHex(-0.4, 256, 0), '#00ff00');
  const h = rgbToHex(-5, 300, 127);
  assert.match(h, /^#([0-9a-f]{2}){3}$/, h);
});

test('黑白端点 L 值符合 Oklab 定义', () => {
  assert.ok(Math.abs(rgbToOklab(0, 0, 0)[0]) < 1e-6);
  assert.ok(Math.abs(rgbToOklab(255, 255, 255)[0] - 1) < 1e-4);
  // 灰阶在中性轴上 a、b 都接近 0
  for (const v of [32, 128, 200]) {
    const lab = rgbToOklab(v, v, v);
    assert.ok(Math.abs(lab[1]) < 2e-3, `a=${lab[1]}`);
    assert.ok(Math.abs(lab[2]) < 2e-3, `b=${lab[2]}`);
  }
});

test('oklabToRgb 对越界 Oklab 做裁剪而不返回 NaN', () => {
  const out = oklabToRgb(2, 3, -3);
  for (const c of out) {
    assert.ok(Number.isFinite(c) && c >= 0 && c <= 255, `${c}`);
  }
});

test('deltaEOk：同色为 0，差异与通道数一致', () => {
  assert.equal(deltaEOk([0.5, 0.1, 0.1], [0.5, 0.1, 0.1]), 0);
  assert.ok(Math.abs(deltaEOk([0.5, 0, 0], [0.8, 0, 0]) - 0.3) < 1e-9);
  // 欧氏距离：3-4-5
  assert.ok(Math.abs(deltaEOk([0, 0, 0], [0.3, 0.4, 0]) - 0.5) < 1e-9);
});

test('deltaE2000 自反为 0，且黑/白之间接近 100', () => {
  const a: [number, number, number] = [50, 10, -20];
  assert.equal(deltaE2000(a, a), 0);
  const black = rgbToLab(0, 0, 0);
  const white = rgbToLab(255, 255, 255);
  const de = deltaE2000(black, white);
  assert.ok(de > 99 && de < 101, `黑白 ΔE2000 = ${de}`);
});

test('deltaE2000 在 Sharma 全量数据集上对齐（抽样 12 组）', () => {
  // Sharma / Wu / Dalal (2005) 附表：CIELab 输入 → 期望 ΔE00
  const cases: Array<[number[], number[], number]> = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1.0],
    [[50, -0.9009, -85.5211], [50, 0, -82.7485], 1.0],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, -1, 2], [50, 0, 0], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
    [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
    [[50, 2.49, -0.001], [50, -2.49, 0.0012], 7.2195],
    [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
  ];
  for (const [a, b, want] of cases) {
    const got = deltaE2000(a as [number, number, number], b as [number, number, number]);
    assert.ok(Math.abs(got - want) < 0.02, `期望 ${want}，实际 ${got}`);
  }
});

test('rgbToLab 的 L 与 sRGB 灰阶亮度一致', () => {
  assert.ok(Math.abs(rgbToLab(0, 0, 0)[0]) < 1e-6);
  assert.ok(Math.abs(rgbToLab(255, 255, 255)[0] - 100) < 1e-3);
  // 中灰 128 的 L 约 53.6（不是 50，sRGB 的伽马所致）
  assert.ok(Math.abs(rgbToLab(128, 128, 128)[0] - 53.585) < 0.05);
});

test('contrastRatio：同色为 1，黑白为 21，且与顺序无关', () => {
  assert.equal(contrastRatio([10, 20, 30], [10, 20, 30]), 1);
  assert.ok(Math.abs(contrastRatio([0, 0, 0], [255, 255, 255]) - 21) < 1e-6);
  assert.equal(
    contrastRatio([255, 255, 255], [28, 78, 216]),
    contrastRatio([28, 78, 216], [255, 255, 255])
  );
});

test('mixRgb：端点精确，t=0.5 取中点且结果取整', () => {
  assert.deepEqual(mixRgb([0, 0, 0], [100, 200, 40], 0), [0, 0, 0]);
  assert.deepEqual(mixRgb([0, 0, 0], [100, 200, 40], 1), [100, 200, 40]);
  // 0.5 落在 .5 上时 Math.round 向上取整（50.5→51），这是既有行为，别让读数跳格
  assert.deepEqual(mixRgb([0, 0, 0], [101, 201, 41], 0.5), [51, 101, 21]);
  assert.deepEqual(mixRgb([0, 0, 0], [100, 200, 40], 0.5), [50, 100, 20]);
  for (const c of mixRgb([10, 20, 30], [200, 210, 220], 0.37)) {
    assert.ok(Number.isInteger(c), `${c} 不是整数`);
  }
});
