import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rgbToOklab, oklabToRgb, deltaE2000 } from '../../../src/lib/color';

test('垫片检查：ImageData 与 localStorage 可用', () => {
  assert.equal(typeof globalThis.ImageData, 'function');
  assert.equal(typeof globalThis.localStorage.setItem, 'function');
});

test('色彩往返误差小于 2/255', () => {
  const samples: Array<[number, number, number]> = [
    [0, 0, 0],
    [255, 255, 255],
    [28, 78, 216],
    [224, 69, 94],
    [242, 176, 30],
    [127, 196, 245],
    [17, 34, 51],
  ];
  for (const [r, g, b] of samples) {
    const lab = rgbToOklab(r, g, b);
    const back = oklabToRgb(lab[0], lab[1], lab[2]);
    assert.ok(Math.abs(back[0] - r) <= 2, `${r},${g},${b} → ${back}`);
    assert.ok(Math.abs(back[1] - g) <= 2, `${r},${g},${b} → ${back}`);
    assert.ok(Math.abs(back[2] - b) <= 2, `${r},${g},${b} → ${back}`);
  }
});

test('CIEDE2000 与 Sharma 公开测试数据一致', () => {
  // Sharma / Wu / Dalal (2005) 数据集里的前两组（CIELab 输入）
  const cases: Array<{ a: [number, number, number]; b: [number, number, number]; de: number }> = [
    { a: [50, 2.6772, -79.7751], b: [50, 0, -82.7485], de: 2.0425 },
    { a: [50, 3.1571, -77.2803], b: [50, 0, -82.7485], de: 2.8615 },
  ];
  for (const c of cases) {
    const got = deltaE2000(c.a, c.b);
    assert.ok(Math.abs(got - c.de) < 0.02, `期望 ${c.de}，实际 ${got}`);
  }
});
