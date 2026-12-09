/**
 * 平台预设与帧内存预算。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS,
  getPreset,
  maxFramesFor,
  maxImportFrames,
  FRAME_MEMORY_BUDGET,
  IMPORT_FRAME_BUDGET,
} from '../../../src/lib/presets';

test('预设 id 唯一，且都带合法平台与正数几何参数', () => {
  const ids = new Set<string>();
  for (const p of PRESETS) {
    assert.ok(!ids.has(p.id), `重复预设 id: ${p.id}`);
    ids.add(p.id);
    assert.ok(p.width >= 8 && p.height >= 8, `${p.id} 尺寸 ${p.width}×${p.height}`);
    assert.ok(p.fps >= 1 && p.fps <= 60, `${p.id} fps=${p.fps}`);
    assert.ok(p.duration > 0 && p.duration <= 30, `${p.id} duration=${p.duration}`);
    assert.ok(p.maxBytes >= 0, `${p.id} maxBytes=${p.maxBytes}`);
    assert.ok(['xiaohongshu', 'wechat', 'douyin', 'custom'].includes(p.platform));
    assert.ok(p.label.length > 0 && p.hint.length > 0);
  }
});

test('预设数量与首页宣传一致（9 类）', () => {
  assert.equal(PRESETS.length, 9);
});

test('getPreset：未知 id 回落到第一个预设而不是抛错', () => {
  assert.equal(getPreset('xhs-3x4').id, 'xhs-3x4');
  assert.equal(getPreset('nope').id, PRESETS[0].id);
  assert.equal(getPreset('').id, PRESETS[0].id);
  assert.equal(getPreset('__proto__').id, PRESETS[0].id, '原型键不能穿出来');
});

test('每个平台的预设尺寸都在平台宣称的上限内', () => {
  const xhs = PRESETS.filter((p) => p.platform === 'xiaohongshu');
  assert.ok(xhs.length >= 2);
  for (const p of xhs) assert.ok(p.maxBytes <= 10 * 1024 * 1024);

  const wechatSticker = getPreset('wechat-sticker');
  assert.equal(wechatSticker.width, 240);
  assert.equal(wechatSticker.height, 240);
  assert.ok(wechatSticker.transparent, '微信表情必须透明底');
  assert.ok(wechatSticker.maxBytes <= 500 * 1024, '微信表情 ≤500KB');
  assert.ok(wechatSticker.duration <= 3);

  const douyinChat = getPreset('douyin-chat');
  assert.ok(douyinChat.transparent, '抖音群聊表情要透明底');

  const v = getPreset('douyin-v');
  assert.equal(v.width * 16, v.height * 9, '抖音竖屏必须是 9:16');
});

test('maxFramesFor：预算内、且随尺寸递减、至少 2', () => {
  const budget = FRAME_MEMORY_BUDGET;
  for (const [w, h] of [
    [240, 240],
    [540, 720],
    [720, 720],
    [540, 960],
  ] as Array<[number, number]>) {
    const f = maxFramesFor(w, h);
    assert.ok(f >= 2);
    assert.ok(w * h * 4 * f <= budget, `${w}×${h} ${f} 帧超出预算`);
    // 再多一帧就该超预算（除非已经被下限 2 截住）
    if (f > 2) assert.ok(w * h * 4 * (f + 1) > budget, `${w}×${h} 还装得下 ${f + 1} 帧，算少了`);
  }
  assert.ok(maxFramesFor(540, 720) > maxFramesFor(1080, 1440), '小尺寸应能放更多帧');
});

test('maxFramesFor 对畸形尺寸不返回 NaN / Infinity', () => {
  assert.ok(Number.isFinite(maxFramesFor(0, 0)));
  assert.ok(maxFramesFor(0, 0) >= 2);
  assert.ok(Number.isFinite(maxFramesFor(-10, 5)));
  assert.ok(maxFramesFor(-10, 5) >= 2);
});

test('maxImportFrames 用更保守的预算，且不超过导出预算', () => {
  assert.ok(IMPORT_FRAME_BUDGET < FRAME_MEMORY_BUDGET);
  for (const [w, h] of [
    [240, 240],
    [540, 720],
    [720, 720],
  ] as Array<[number, number]>) {
    const imp = maxImportFrames(w, h);
    assert.ok(imp >= 2);
    assert.ok(imp <= maxFramesFor(w, h), `${w}×${h} 导入帧数 ${imp} 超过导出 ${maxFramesFor(w, h)}`);
  }
  assert.ok(maxImportFrames(0, 0) >= 2, '导入上限也不能是 0 帧');
});
