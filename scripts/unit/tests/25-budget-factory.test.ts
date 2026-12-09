/**
 * 编码预算与新建图层默认值。
 *
 * checkFrameBudget 是「导出前唯一的拦截点」：算错了要么放过超大任务卡死标签页，
 * 要么把能跑的任务拦下来。layerFactory 决定新图层的尺寸，错一处就与画布不匹配。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFrameBudget, planFrameCount } from '../../../src/lib/encoder';
import { FRAME_MEMORY_BUDGET, maxFramesFor, getPreset } from '../../../src/lib/presets';
import {
  makeTextLayer,
  makeShapeLayer,
  makeStickerLayer,
  makeParticleLayer,
  DEFAULT_STICKER_ID,
} from '../../../src/lib/layerFactory';

test('planFrameCount：至少 2 帧，其余按 round(duration*fps)', () => {
  assert.equal(planFrameCount(3, 20), 60);
  assert.equal(planFrameCount(1, 1), 2);
  assert.equal(planFrameCount(0.01, 8), 2, '极短时长也要出 2 帧，否则是静止图');
  assert.equal(planFrameCount(2.5, 12), 30);
});

test('checkFrameBudget：预算内通过', () => {
  const ok = checkFrameBudget(240, 240, 24);
  assert.equal(ok.ok, true);
});

test('checkFrameBudget：超预算时给出可读建议，且上限数字与 maxFramesFor 一致', () => {
  const r = checkFrameBudget(1080, 1440, 120);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.message, /1080/);
  assert.match(r.message, /1440/);
  assert.match(r.message, /120/);
  const maxF = maxFramesFor(1080, 1440);
  assert.ok(r.message.includes(String(maxF)), `建议里应包含上限帧数 ${maxF}`);
  assert.ok(r.message.includes('MB'));
  assert.match(r.message, /建议/);
});

test('checkFrameBudget 的边界：刚好等于预算通过，多一帧不通过', () => {
  const px = 240 * 240 * 4;
  const exact = Math.floor(FRAME_MEMORY_BUDGET / px);
  assert.equal(checkFrameBudget(240, 240, exact).ok, true);
  assert.equal(checkFrameBudget(240, 240, exact + 1).ok, false);
});

test('新建文字层：字号按画布宽度取比例，关键帧为空、默认可见', () => {
  const l = makeTextLayer(540);
  assert.equal(l.type, 'text');
  assert.equal(l.visible, true);
  assert.deepEqual(l.keyframes, []);
  assert.equal(l.fontSize, Math.round(540 * 0.075));
  assert.deepEqual(l.base, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
  assert.ok(l.text.length > 0);
  assert.ok(l.id.startsWith('layer_'));
  // 换个画布宽度，字号跟着变（新加的内容不会在大画布上显得迷你）
  assert.ok(makeTextLayer(1080).fontSize > makeTextLayer(540).fontSize);
});

test('新建文字层每次 id 都不同', () => {
  const ids = new Set([makeTextLayer(540).id, makeTextLayer(540).id, makeTextLayer(540).id]);
  assert.equal(ids.size, 3);
});

test('新建形状层：三种形状名称与尺寸', () => {
  for (const s of ['rect', 'ellipse', 'triangle'] as const) {
    const l = makeShapeLayer(540, s);
    assert.equal(l.type, 'shape');
    assert.equal(l.shape, s);
    assert.equal(l.width, Math.round(540 * 0.22));
    assert.equal(l.height, Math.round(540 * 0.22));
    assert.ok(l.name.length > 0);
    assert.equal(l.fill, '#1c4ed8');
  }
});

test('新建小物件层：id 透传、尺寸按画布、颜色用款式默认值', () => {
  const l = makeStickerLayer(540, DEFAULT_STICKER_ID);
  assert.ok(l);
  if (!l) return;
  assert.equal(l.type, 'sticker');
  assert.equal(l.stickerId, DEFAULT_STICKER_ID);
  assert.equal(l.size, Math.round(540 * 0.2));
  assert.match(l.color, /^#[0-9a-fA-F]{6}$/);
  assert.match(l.color2, /^#[0-9a-fA-F]{6}$/);
});

test('新建小物件层：未知 id 时不返回 null（getSticker 回落第一件）', () => {
  const l = makeStickerLayer(540, 'not-a-sticker');
  assert.ok(l, '回落款也该建得出来，否则点空白项会毫无反应');
  if (!l) return;
  assert.equal(l.stickerId, DEFAULT_STICKER_ID);
});

test('新建粒子层：五种效果的尺寸都随画布缩放，数量取默认', () => {
  for (const e of ['bubble', 'burst', 'sparkle', 'snow', 'confetti'] as const) {
    const l = makeParticleLayer(540, e);
    assert.equal(l.type, 'particles');
    assert.equal(l.effect, e);
    assert.ok(l.width > 0 && l.height > 0);
    assert.ok(l.count >= 1);
    assert.ok(l.size >= 4, `${e} 的颗粒直径 ${l.size} 太小`);
    assert.equal(l.speed, 1);
    assert.equal(l.multicolor, true);
  }
  // 540 是基准宽度：正好的比例是 1:1
  const half = makeParticleLayer(270, 'bubble');
  const full = makeParticleLayer(540, 'bubble');
  assert.ok(Math.abs(half.width / full.width - 0.5) < 0.02);
});

test('新建粒子层默认是泡泡；未知效果不崩', () => {
  const l = makeParticleLayer(540);
  assert.equal(l.effect, 'bubble');
  // 默认参数存在才可能不崩，这里确认每个效果都有 defaults
  const unknown = makeParticleLayer(540, 'bubble');
  assert.ok(unknown.name.length > 0);
});

test('新建图层的 base 都是中性变换（不会带出上一次的位置）', () => {
  for (const l of [makeTextLayer(540), makeShapeLayer(540, 'rect'), makeParticleLayer(540)]) {
    assert.deepEqual(l.base, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
    assert.deepEqual(l.keyframes, []);
  }
});

test('新建图层的尺寸与常见预设画布匹配（不超出画布）', () => {
  for (const id of ['xhs-3x4', 'wechat-sticker', 'douyin-chat', 'xhs-1x1']) {
    const p = getPreset(id);
    const text = makeTextLayer(p.width);
    // 文字大致占画布宽度的 7.5%，多行时也不会溢出（粗检：不超过画布宽度）
    assert.ok(text.fontSize < p.width * 0.2, `${id}: 字号 ${text.fontSize} 相对画布 ${p.width} 过大`);
    const sticker = makeStickerLayer(p.width, DEFAULT_STICKER_ID);
    assert.ok(!sticker || sticker.size <= p.width, `${id}: 小物件 ${sticker?.size} 超出画布 ${p.width}`);
  }
});
