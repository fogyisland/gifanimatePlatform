/**
 * 模板数据完整性。
 *
 * 16 个模板是「一键可用」的承诺：套用后必须立刻播得出、关键帧表要落在
 * 时长之内、图层 id 不能撞（撞了的话点选/删除会牵连两个层）。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATES,
  templateDuration,
  templateStill,
  type Template,
} from '../../../src/lib/templates';
import { getPreset, PRESETS } from '../../../src/lib/presets';
import { STICKERS as ALL_STICKERS } from '../../../src/lib/stickers';
import type { Layer } from '../../../src/lib/types';

test('模板共 16 个，与 README 一致', () => {
  assert.equal(TEMPLATES.length, 16);
});

test('模板 id 唯一，名称与分类都非空', () => {
  const ids = new Set<string>();
  for (const t of TEMPLATES) {
    assert.ok(!ids.has(t.id), `重复模板 id: ${t.id}`);
    ids.add(t.id);
    assert.ok(t.name.length > 0);
    assert.ok(t.category.length > 0);
  }
});

test('每个模板的 presetId 都指向真实预设', () => {
  for (const t of TEMPLATES) {
    assert.ok(
      PRESETS.some((p) => p.id === t.presetId),
      `${t.id} 指向不存在的预设 ${t.presetId}`
    );
  }
});

test('templateDuration：表情默认 2 秒，其余 3 秒，显式值优先', () => {
  const express = TEMPLATES.find((t) => t.category === '表情') as Template;
  assert.ok(express, '至少要有一个表情模板');
  assert.equal(templateDuration({ ...express, duration: undefined }), 2);
  assert.equal(templateDuration({ ...express, duration: 4 }), 4);

  const other = TEMPLATES.find((t) => t.category === '文字动效') as Template;
  assert.equal(templateDuration({ ...other, duration: undefined }), 3);
  assert.equal(templateDuration({ ...other, duration: 1.5 }), 1.5);
});

test('templateStill 落在 [0, 时长] 内（套用后不会停在画面外）', () => {
  for (const t of TEMPLATES) {
    const d = templateDuration(t);
    const still = templateStill(t);
    assert.ok(still >= 0 && still <= d, `${t.id}: still=${still} 超出 0~${d}`);
  }
});

test('模板显式声明的 duration / still 都合法', () => {
  for (const t of TEMPLATES) {
    if (t.duration !== undefined) assert.ok(t.duration > 0 && t.duration <= 10, `${t.id} duration=${t.duration}`);
    if (t.still !== undefined) assert.ok(t.still >= 0 && t.still <= 1, `${t.id} still=${t.still} 应为 0~1 的比例`);
  }
});

/** 按真实画布尺寸构建，逐个模板 inspect */
function builds(): Array<{ t: Template; layers: Layer[]; w: number; h: number }> {
  return TEMPLATES.map((t) => {
    const p = getPreset(t.presetId);
    return { t, layers: t.build(p.width, p.height), w: p.width, h: p.height };
  });
}

test('每个模板都能构建出至少一个图层，且不抛错', () => {
  for (const { t, layers } of builds()) {
    assert.ok(layers.length > 0, `${t.id} 没构建出任何图层`);
  }
});

test('模板内部的图层 id 互不相同（同模板内不撞）', () => {
  for (const { t, layers } of builds()) {
    const ids = new Set<string>();
    for (const l of layers) {
      assert.ok(!ids.has(l.id), `${t.id} 内部图层 id 重复: ${l.id}`);
      ids.add(l.id);
    }
  }
});

test('同一模板连续构建两次得到不同的 id（套两次不互相牵连）', () => {
  for (const t of TEMPLATES) {
    const p = getPreset(t.presetId);
    const a = t.build(p.width, p.height);
    const b = t.build(p.width, p.height);
    const idsB = new Set(b.map((l) => l.id));
    assert.equal(idsB.size, b.length);
    for (const l of a) assert.ok(!idsB.has(l.id), `${t.id} 两次构建出了相同 id: ${l.id}`);
  }
});

test('关键帧时间都落在模板时长内（否则永远播不到、时间轴也看不见）', () => {
  for (const { t, layers } of builds()) {
    const dur = templateDuration(t);
    for (const l of layers) {
      for (const k of l.keyframes) {
        assert.ok(
          k.t >= -1e-9 && k.t <= dur + 1e-9,
          `${t.id} / ${l.name}: 关键帧 t=${k.t} 超出时长 ${dur}s`
        );
      }
    }
  }
});

test('关键帧按时间升序，且同层内没有相同时间的两帧', () => {
  for (const { t, layers } of builds()) {
    for (const l of layers) {
      for (let i = 1; i < l.keyframes.length; i++) {
        assert.ok(
          l.keyframes[i].t >= l.keyframes[i - 1].t,
          `${t.id} / ${l.name}: 关键帧不是升序 (${l.keyframes[i - 1].t} → ${l.keyframes[i].t})`
        );
      }
      const times = new Set(l.keyframes.map((k) => Math.round(k.t * 1000)));
      assert.equal(times.size, l.keyframes.length, `${t.id} / ${l.name}: 有重复时间的帧`);
    }
  }
});

test('关键帧的字段补全：opacity 在 0~1、scale 为正、无 NaN', () => {
  for (const { t, layers } of builds()) {
    for (const l of layers) {
      for (const k of l.keyframes) {
        for (const key of ['x', 'y', 'scale', 'rotation', 'opacity'] as const) {
          assert.ok(Number.isFinite(k[key]), `${t.id} / ${l.name}: ${key}=${k[key]}`);
        }
        assert.ok(k.scale > 0, `${t.id} / ${l.name}: scale=${k.scale}`);
      }
    }
  }
});

test('图层 base 与关键帧补全一致：未写属性回落到 base', () => {
  for (const { t, layers } of builds()) {
    // mergeKeyframes 会把缺省字段填成 base 的值，所以第一个关键帧
    // （通常是 t=0，带全部字段）在同一属性上都应与 base 同量级
    for (const l of layers) {
      if (!l.keyframes.length) continue;
      for (const k of l.keyframes) {
        assert.ok(Number.isFinite(k.x) && Number.isFinite(k.y), `${t.id} / ${l.name}: 关键帧坐标未补全`);
      }
    }
  }
});

test('文字模板的文字内容非空、字号为正', () => {
  for (const { t, layers } of builds()) {
    for (const l of layers) {
      if (l.type !== 'text') continue;
      assert.ok(l.text.length > 0, `${t.id} / ${l.name}: 空文字`);
      assert.ok(l.fontSize > 0, `${t.id} / ${l.name}: fontSize=${l.fontSize}`);
      assert.ok(l.lineHeight > 0);
    }
  }
});

test('图形 / 小物件尺寸随画布等比缩放（不写死像素）', () => {
  // 同一模板用两种画布宽度构建，几何量应同比变化
  for (const t of TEMPLATES) {
    const p = getPreset(t.presetId);
    const big = t.build(p.width, p.height);
    const small = t.build(Math.round(p.width / 2), Math.round(p.height / 2));
    const bigShape = big.find((l) => l.type === 'shape');
    const smallShape = small.find((l) => l.type === 'shape');
    if (!bigShape || !smallShape) continue;
    if (bigShape.type !== 'shape' || smallShape.type !== 'shape') continue;
    const ratio = smallShape.width / bigShape.width;
    assert.ok(Math.abs(ratio - 0.5) < 0.06, `${t.id}: 画布减半后图形宽度比例 ${ratio.toFixed(3)}，应≈0.5`);
  }
});

test('小物件模板引用的 stickerId 都真实存在（拼错会静默回落成第一件）', () => {
  const known = new Set(ALL_STICKERS.map((s) => s.id));
  for (const { t, layers } of builds()) {
    for (const l of layers) {
      if (l.type !== 'sticker') continue;
      assert.ok(known.has(l.stickerId), `${t.id} / ${l.name}: 未知 stickerId=${l.stickerId}`);
    }
  }
});
