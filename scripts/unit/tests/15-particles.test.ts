/**
 * 粒子引擎：确定性、周期下限、默认参数。
 *
 * 粒子的核心契约是「同一 seed 永远同一结果」。它不是模拟，而是时间的纯函数，
 * 所以时间轴来回拖动、跳帧、导出与预览必须逐帧一致。这条一旦破了，
 * 用户拖动时间轴就会看到颗粒乱跳。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  particlesOf,
  particleCycle,
  PARTICLE_DEFAULTS,
  PARTICLE_EFFECTS,
} from '../../../src/lib/particles';
import type { ParticleLayer } from '../../../src/lib/types';

function layer(patch: Partial<ParticleLayer> = {}): ParticleLayer {
  return {
    id: 'p1',
    name: '泡泡',
    type: 'particles',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    effect: 'bubble',
    width: 260,
    height: 380,
    count: 18,
    size: 26,
    speed: 1,
    color: '#7fc4f5',
    color2: '#c3e6ff',
    multicolor: true,
    stroke: 0.1,
    ...patch,
  };
}

test('同参数同 id 两次取到的颗粒表完全相同（确定性）', () => {
  const a = particlesOf(layer());
  const b = particlesOf(layer());
  assert.deepEqual(a, b);
  assert.equal(a.length, 18);
});

test('缓存：同一图层对象重复调用返回同一数组（拖动时不重算）', () => {
  const l = layer();
  const one = particlesOf(l);
  assert.equal(particlesOf(l), one, '应命中 WeakMap 缓存');
});

test('改 count 后重新生成，长度跟随', () => {
  const l = layer();
  const one = particlesOf(l);
  assert.equal(one.length, 18);
  const withMore = { ...l, count: 40 } as ParticleLayer;
  assert.equal(particlesOf(withMore).length, 40);
});

test('不同图层 id 的颗粒分布不重叠（同画布两个粒子层不撞脸）', () => {
  const a = particlesOf(layer({ id: 'layerA' }));
  const b = particlesOf(layer({ id: 'layerB' }));
  // 逐粒比较：至少 90% 的颗粒位置不同，否则哈希没把 id 混进去
  let same = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (Math.abs(a[i].ux - b[i].ux) < 1e-6 && Math.abs(a[i].uy - b[i].uy) < 1e-6) same++;
  }
  assert.ok(same <= a.length * 0.1, `${same}/${a.length} 颗粒完全重合`);
});

test('颗粒各字段落在声明的范围内', () => {
  const list = particlesOf(layer({ count: 200 }));
  for (const p of list) {
    assert.ok(p.ux >= -0.5 && p.ux <= 0.5, `ux=${p.ux}`);
    assert.ok(p.uy >= -0.5 && p.uy <= 0.5, `uy=${p.uy}`);
    assert.ok(p.sizeScale >= 0.5 && p.sizeScale <= 1.5, `sizeScale=${p.sizeScale}`);
    assert.ok(p.phase >= 0 && p.phase <= 1, `phase=${p.phase}`);
    assert.ok(p.lifeScale >= 0.8 && p.lifeScale <= 1.2, `lifeScale=${p.lifeScale}`);
    assert.ok(p.speedScale >= 0.7 && p.speedScale <= 1.3, `speedScale=${p.speedScale}`);
    assert.ok(p.angle >= 0 && p.angle <= Math.PI * 2, `angle=${p.angle}`);
    assert.ok(p.distScale >= 0.45 && p.distScale <= 1, `distScale=${p.distScale}`);
    assert.equal(typeof p.alt, 'boolean');
    assert.ok(p.spin >= -3 && p.spin <= 3, `spin=${p.spin}`);
  }
});

test('particleCycle：爆开类更短，且永不为 0', () => {
  const bubble = particleCycle(layer({ effect: 'bubble', speed: 1 }));
  const burst = particleCycle(layer({ effect: 'burst', speed: 1 }));
  const confetti = particleCycle(layer({ effect: 'confetti', speed: 1 }));
  assert.ok(Math.abs(bubble - 2.4) < 1e-9, `bubble=${bubble}`);
  assert.ok(Math.abs(burst - 1.6) < 1e-9, `burst=${burst}`);
  assert.ok(Math.abs(confetti - 1.6) < 1e-9, `confetti=${confetti}`);

  // 速度快 → 周期短
  assert.ok(particleCycle(layer({ speed: 2 })) < particleCycle(layer({ speed: 1 })));
  // speed 为 0 / 负数时兜底到 0.15，周期仍有下限 0.6
  for (const speed of [0, -1, 0.001]) {
    const c = particleCycle(layer({ speed }));
    assert.ok(c >= 0.6 && Number.isFinite(c), `speed=${speed} → cycle=${c}`);
  }
});

test('五种效果都有默认参数，且默认值本身合规', () => {
  assert.deepEqual(PARTICLE_EFFECTS, ['bubble', 'burst', 'sparkle', 'snow', 'confetti']);
  for (const e of PARTICLE_EFFECTS) {
    const d = PARTICLE_DEFAULTS[e];
    assert.ok(d, `缺 ${e} 的默认参数`);
    assert.ok(d.name.length > 0);
    assert.ok(d.width > 0 && d.height > 0);
    assert.ok(d.count >= 1 && d.count <= 200, `${e} count=${d.count}`);
    assert.ok(d.size > 0);
    assert.ok(d.speed > 0);
    assert.ok(d.stroke >= 0);
    assert.match(d.color, /^#[0-9a-fA-F]{6}$/, `${e} 主色`);
    assert.match(d.color2, /^#[0-9a-fA-F]{6}$/, `${e} 辅色`);
  }
});
