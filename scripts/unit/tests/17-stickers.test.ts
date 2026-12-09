/**
 * 小物件库数据完整性。
 *
 * 39 件小物件是用户在左栏直接点选的，任何一件 id 重复、分组缺失、
 * 默认色非法都会在界面上表现为「点了没反应」或「预览是黑块」。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STICKERS, getSticker, STICKER_GROUPS, drawSticker } from '../../../src/lib/stickers';

test('小物件共 39 件，与 README / 面板文案一致', () => {
  assert.equal(STICKERS.length, 39);
});

test('id 唯一（重复会让面板里点中的是另一件）', () => {
  const ids = new Set<string>();
  for (const s of STICKERS) {
    assert.ok(s.id.length > 0);
    assert.ok(!ids.has(s.id), `重复 id: ${s.id}`);
    ids.add(s.id);
  }
});

test('每件都有名称、合法分组、合法双色、draw 函数', () => {
  for (const s of STICKERS) {
    assert.ok(s.name.length > 0, `${s.id} 缺名称`);
    assert.ok(STICKER_GROUPS.includes(s.group), `${s.id} 分组非法: ${s.group}`);
    assert.match(s.color, /^#[0-9a-fA-F]{6}$/, `${s.id} 主色 ${s.color}`);
    assert.match(s.color2, /^#[0-9a-fA-F]{6}$/, `${s.id} 辅色 ${s.color2}`);
    assert.equal(typeof s.draw, 'function', `${s.id} 缺 draw`);
  }
});

test('五个分组都至少有一件（面板不会出现空分类）', () => {
  for (const g of STICKER_GROUPS) {
    const n = STICKERS.filter((s) => s.group === g).length;
    assert.ok(n > 0, `分组「${g}」是空的`);
  }
});

test('getSticker：未知 id 回落到第一件而不是抛错', () => {
  assert.equal(getSticker(STICKERS[0].id).id, STICKERS[0].id);
  assert.equal(getSticker('nope').id, STICKERS[0].id);
  assert.equal(getSticker('').id, STICKERS[0].id);
  assert.equal(getSticker('__proto__').id, STICKERS[0].id, '原型键不能穿出来');
});

/** 记录调用的假 ctx：用来确认 draw 真的动了笔，且不调用不存在的 API */
function recordingCtx() {
  const calls: string[] = [];
  const noop = (name: string) => (...args: unknown[]) => {
    calls.push(name);
    void args;
  };
  const ctx: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    globalAlpha: 1,
  };
  for (const name of [
    'beginPath',
    'moveTo',
    'lineTo',
    'closePath',
    'arc',
    'ellipse',
    'fill',
    'quadraticCurveTo',
    'bezierCurveTo',
    'roundRect',
    'stroke',
    'save',
    'restore',
    'translate',
    'rotate',
    'scale',
    'setLineDash',
  ]) {
    ctx[name] = noop(name);
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

test('每件都能在 100×100 坐标系里画出来（不抛错、有绘制指令）', () => {
  for (const s of STICKERS) {
    const { ctx, calls } = recordingCtx();
    assert.doesNotThrow(() => s.draw(ctx, s.color, s.color2), `${s.id} 绘制抛错`);
    assert.ok(calls.length >= 2, `${s.id} 只画了 ${calls.length} 步，可能是空实现`);
    // 每件都必须真的落笔（fill 或 stroke）
    assert.ok(calls.includes('fill') || calls.includes('stroke'), `${s.id} 没有落笔`);
  }
});

test('drawSticker 按 id 分发，未知 id 仍能画出兜底款', () => {
  const { ctx, calls } = recordingCtx();
  drawSticker(ctx, STICKERS[3].id, '#112233', '#445566');
  assert.ok(calls.includes('fill') || calls.includes('stroke'));

  const fallback = recordingCtx();
  assert.doesNotThrow(() => drawSticker(fallback.ctx, 'not-a-sticker', '#000000', '#ffffff'));
  assert.ok(fallback.calls.length >= 2);
});

test('换色生效：主色要真的写进 ctx.fillStyle / strokeStyle', () => {
  // 取一件一定会用到颜色的小物件：星星
  const def = STICKERS.find((s) => s.id.includes('star')) ?? STICKERS[0];
  const seen: string[] = [];
  const { ctx } = recordingCtx();
  const origFill = Object.getOwnPropertyDescriptor(ctx, 'fillStyle');
  void origFill;
  // 用 Proxy 拦截赋值，记录所有被写入的颜色
  const proxy = new Proxy(ctx, {
    set(target, key, value) {
      if (key === 'fillStyle' || key === 'strokeStyle') seen.push(String(value));
      return Reflect.set(target, key, value);
    },
  });
  def.draw(proxy, '#ff0000', '#00ff00');
  assert.ok(seen.length > 0, `${def.id} 没有写入任何颜色`);
  assert.ok(
    seen.some((c) => c.toLowerCase().includes('ff0000') || c === '#00ff00'),
    `${def.id} 无视了传入的颜色：${seen.slice(0, 4).join(', ')}`
  );
});
