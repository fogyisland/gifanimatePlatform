/**
 * 渲染管线（drawScene / drawLayer / roundRectPath / drawText）。
 *
 * 这一层没法用真 canvas，但可以喂一个「记账式」ctx：把每次绘制指令记下来，
 * 断言「画了什么、什么顺序、用什么参数」。这是导出结果的唯一来源，
 * 顺序错了（上层被底层盖住）、变换顺序错了（旋转后缩放位置偏移）
 * 在界面上都表现为「内容凭空跑位」。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawScene, roundRectPath, createCanvas } from '../../../src/lib/renderer';
import type { Asset, Layer, Scene, TextLayer } from '../../../src/lib/types';

type Call = {
  op: string;
  args: unknown[];
  fill?: string;
  stroke?: string;
  alpha?: number;
  font?: string;
  align?: string;
  baseline?: string;
  letterSpacing?: string;
  shadowColor?: string;
};

const STYLE_KEYS = [
  'fillStyle',
  'strokeStyle',
  'globalAlpha',
  'font',
  'textAlign',
  'textBaseline',
  'letterSpacing',
  'lineWidth',
  'lineJoin',
  'lineCap',
  'shadowColor',
  'shadowBlur',
  'shadowOffsetX',
  'shadowOffsetY',
  'imageSmoothingEnabled',
  'imageSmoothingQuality',
];

/**
 * 记账式 2D 上下文。
 *
 * 关键点：canvas 的 fillStyle / globalAlpha / font 都是**属性赋值**，
 * 所以必须用 Proxy 把赋值拦到状态表里，否则 `ctx.fillStyle = x` 只会写到
 * 代理目标上，录制指令时读到的还是空值——测试就成了自欺。
 */
function makeCtx() {
  const calls: Call[] = [];
  const state: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    letterSpacing: '0px',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
  };
  const stack: Array<Record<string, unknown>> = [];
  let depth = 0;

  const rec = (op: string, ...args: unknown[]) => {
    calls.push({
      op,
      args,
      fill: typeof state.fillStyle === 'string' ? state.fillStyle : undefined,
      stroke: typeof state.strokeStyle === 'string' ? state.strokeStyle : undefined,
      alpha: state.globalAlpha as number,
      font: String(state.font),
      align: String(state.textAlign),
      baseline: String(state.textBaseline),
      letterSpacing: String(state.letterSpacing),
      shadowColor: String(state.shadowColor),
      shadowBlur: state.shadowBlur as number,
    });
  };

  /** 字宽：中文/全角按 1em，ASCII 按 0.55em（与浏览器大致同量级） */
  const measure = (s: string) => {
    const m = /(\d+)(?:\.\d+)?px/.exec(String(state.font));
    const size = m ? Number(m[1]) : 16;
    let units = 0;
    for (const ch of s) units += ch.charCodeAt(0) > 0x2e80 ? 1 : 0.55;
    return { width: units * size };
  };

  const methods: Record<string, (...a: never[]) => unknown> = {
    save: () => {
      stack.push({ ...state });
      depth++;
      rec('save');
    },
    restore: () => {
      const prev = stack.pop();
      if (prev) Object.assign(state, prev);
      depth--;
      rec('restore');
    },
    setTransform: (...a: unknown[]) => rec('setTransform', ...a),
    translate: (x: number, y: number) => rec('translate', x, y),
    rotate: (a: number) => rec('rotate', a),
    scale: (x: number, y: number) => rec('scale', x, y),
    clearRect: (...a: unknown[]) => rec('clearRect', ...a),
    fillRect: (x: number, y: number, w: number, h: number) => rec('fillRect', x, y, w, h),
    createLinearGradient: (...a: unknown[]) => {
      rec('createLinearGradient', ...a);
      return { addColorStop: () => undefined };
    },
    createRadialGradient: (...a: unknown[]) => {
      rec('createRadialGradient', ...a);
      return { addColorStop: () => undefined };
    },
    beginPath: () => rec('beginPath'),
    closePath: () => rec('closePath'),
    moveTo: (x: number, y: number) => rec('moveTo', x, y),
    lineTo: (x: number, y: number) => rec('lineTo', x, y),
    arcTo: (...a: unknown[]) => rec('arcTo', ...a),
    arc: (...a: unknown[]) => rec('arc', ...a),
    ellipse: (...a: unknown[]) => rec('ellipse', ...a),
    rect: (...a: unknown[]) => rec('rect', ...a),
    quadraticCurveTo: (...a: unknown[]) => rec('quadraticCurveTo', ...a),
    fill: () => rec('fill'),
    stroke: () => rec('stroke'),
    clip: () => rec('clip'),
    setLineDash: () => undefined,
    measureText: (s: string) => measure(s),
    fillText: (s: string, x: number, y: number) => rec('fillText', s, x, y),
    strokeText: (s: string, x: number, y: number) => rec('strokeText', s, x, y),
    drawImage: (...a: unknown[]) => rec('drawImage', ...a),
  };

  const proxy = new Proxy({} as Record<string | symbol, unknown>, {
    get(_t, key) {
      if (typeof key === 'string' && key in methods) return methods[key];
      if (typeof key === 'string' && key in state) return state[key];
      return undefined;
    },
    set(_t, key, value) {
      if (typeof key === 'string' && key in state) state[key] = value;
      return true;
    },
  });

  return {
    ctx: proxy as unknown as CanvasRenderingContext2D,
    calls,
    state,
    depth: () => depth,
    stackSize: () => stack.length,
  };
}

const neutral = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };
const noAssets = new Map<string, Asset>();

function sceneOf(layers: Layer[], patch: Partial<Scene> = {}): Scene {
  return {
    width: 200,
    height: 100,
    fps: 20,
    duration: 3,
    background: { type: 'solid', color: '#ffffff', color2: '#000000', angle: 0 },
    layers,
    ...patch,
  };
}

function shapeLayer(patch: Partial<Layer> = {}): Layer {
  return {
    id: 's1',
    name: '矩形',
    type: 'shape',
    visible: true,
    keyframes: [],
    base: { ...neutral },
    shape: 'rect',
    width: 80,
    height: 40,
    fill: '#1c4ed8',
    radius: 0,
    ...patch,
  } as Layer;
}

function textLayer(patch: Partial<TextLayer> = {}): TextLayer {
  return {
    id: 't1',
    name: '文字',
    type: 'text',
    visible: true,
    keyframes: [],
    base: { ...neutral },
    text: '你好',
    fontFamily: 'sans-serif',
    fontSize: 20,
    fontWeight: 700,
    color: '#0f172a',
    align: 'center',
    lineHeight: 1.3,
    letterSpacing: 0,
    typewriter: 0,
    stroke: null,
    shadow: null,
    background: null,
    ...patch,
  };
}

const ops = (calls: Call[], op: string) => calls.filter((c) => c.op === op);
const firstOp = (calls: Call[], op: string) => calls.find((c) => c.op === op);
/** 画出来的可见字符（空串不算） */
const paintedText = (calls: Call[]) =>
  ops(calls, 'fillText')
    .map((c) => String(c.args[0]))
    .join('');

test('纯色背景：整幅填色，并且在任何图层之前', () => {
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([shapeLayer()]), { time: 0, assets: noAssets });
  const fill = ops(m.calls, 'fillRect')[0];
  assert.deepEqual(fill.args, [0, 0, 200, 100]);
  assert.equal(fill.fill, '#ffffff');
  const bgIdx = m.calls.findIndex((c) => c.op === 'fillRect');
  const layerIdx = m.calls.findIndex((c) => c.op === 'translate');
  assert.ok(bgIdx < layerIdx, '背景必须在图层之前画');
});

test('透明背景：只清空，不铺任何底色', () => {
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([], { background: { type: 'transparent', color: '#fff', color2: '#000', angle: 0 } }), {
    time: 0,
    assets: noAssets,
  });
  assert.equal(ops(m.calls, 'fillRect').length, 0);
  assert.deepEqual(firstOp(m.calls, 'clearRect')?.args, [0, 0, 200, 100]);
});

test('线性/径向背景都会设置渐变填充并铺满', () => {
  const m = makeCtx();
  drawScene(
    m.ctx,
    sceneOf([], { background: { type: 'linear', color: '#f7f9fd', color2: '#dbe5f5', angle: 135 } }),
    { time: 0, assets: noAssets }
  );
  assert.equal(ops(m.calls, 'createLinearGradient').length, 1);
  assert.deepEqual(ops(m.calls, 'fillRect')[0].args, [0, 0, 200, 100]);

  const m2 = makeCtx();
  drawScene(
    m2.ctx,
    sceneOf([], { background: { type: 'radial', color: '#fff', color2: '#000', angle: 0 } }),
    { time: 0, assets: noAssets }
  );
  assert.equal(ops(m2.calls, 'createRadialGradient').length, 1);
});

test('图层顺序：数组末尾在最上层，后画', () => {
  const bottom = shapeLayer({ id: 'bottom', fill: '#111111' });
  const top = shapeLayer({ id: 'top', fill: '#222222' });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([bottom, top]), { time: 0, assets: noAssets });
  const fills = ops(m.calls, 'fill');
  assert.equal(fills.length, 2);
  assert.equal(fills[0].fill, '#111111', '先画数组前面的');
  assert.equal(fills[1].fill, '#222222', '后画数组末尾的');
});

test('不可见图层被跳过；opacity≈0 的也跳过', () => {
  const hidden = shapeLayer({ id: 'h', visible: false });
  const invisible = shapeLayer({ id: 'z', base: { ...neutral, opacity: 0.001 } });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([hidden, invisible]), { time: 0, assets: noAssets });
  assert.equal(ops(m.calls, 'fill').length, 0);
});

test('图层变换：移到画布中心 + 位移，再旋转（角度转弧度）再缩放', () => {
  const l = shapeLayer({ base: { x: 30, y: -10, scale: 2, rotation: 90, opacity: 0.5 } });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([l]), { time: 0, assets: noAssets });
  assert.deepEqual(firstOp(m.calls, 'translate')?.args, [130, 40]);
  assert.ok(Math.abs((firstOp(m.calls, 'rotate')?.args[0] as number) - Math.PI / 2) < 1e-9);
  assert.deepEqual(firstOp(m.calls, 'scale')?.args, [2, 2]);
  assert.equal(firstOp(m.calls, 'fill')?.alpha, 0.5, 'globalAlpha 要等于图层不透明度');
});

test('圆形 / 三角形 / 矩形各用对应的路径指令', () => {
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([shapeLayer({ shape: 'ellipse', width: 60, height: 20 })]), {
    time: 0,
    assets: noAssets,
  });
  const e = firstOp(m.calls, 'ellipse');
  assert.deepEqual(e?.args, [0, 0, 30, 10, 0, 0, Math.PI * 2]);

  const m2 = makeCtx();
  drawScene(m2.ctx, sceneOf([shapeLayer({ shape: 'triangle', width: 60, height: 40 })]), {
    time: 0,
    assets: noAssets,
  });
  const moves = ops(m2.calls, 'moveTo');
  assert.deepEqual(moves[0].args, [0, -20], '顶点在上');
  const lines = ops(m2.calls, 'lineTo');
  assert.deepEqual(lines[0].args, [30, 20]);
  assert.deepEqual(lines[1].args, [-30, 20]);

  const m3 = makeCtx();
  drawScene(m3.ctx, sceneOf([shapeLayer({ shape: 'rect', width: 60, height: 40, radius: 8 })]), {
    time: 0,
    assets: noAssets,
  });
  assert.equal(ops(m3.calls, 'arcTo').length, 4, '圆角矩形四个角');
});

test('roundRectPath：radius=0 走直角路径；radius 超限被夹到半宽', () => {
  const m = makeCtx();
  roundRectPath(m.ctx, 0, 0, 40, 20, 0);
  assert.equal(ops(m.calls, 'rect').length, 1);
  assert.equal(ops(m.calls, 'arcTo').length, 0);

  const m2 = makeCtx();
  roundRectPath(m2.ctx, 0, 0, 40, 20, 999);
  const arcs = ops(m2.calls, 'arcTo');
  assert.equal(arcs.length, 4);
  for (const a of arcs) assert.equal(a.args[4], 10, `圆角半径应夹到半高 10，实际 ${a.args[4]}`);
});

test('文字：先描边后填色，字号/对齐/字距都写进 ctx', () => {
  const l = textLayer({ stroke: { color: '#ffffff', width: 4 }, align: 'left', letterSpacing: 2 });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([l]), { time: 0, assets: noAssets });
  const strokeIdx = m.calls.findIndex((c) => c.op === 'strokeText');
  const fillIdx = m.calls.findIndex((c) => c.op === 'fillText');
  assert.ok(strokeIdx > 0 && strokeIdx < fillIdx, '描边必须在填色之前，否则描边会盖住字芯');
  assert.equal(firstOp(m.calls, 'strokeText')?.stroke, '#ffffff');
  assert.equal(firstOp(m.calls, 'fillText')?.fill, '#0f172a');
  // 状态在 drawScene 末尾被 restore 回外层，所以要看指令当时的快照，而不是最终 state
  assert.equal(firstOp(m.calls, 'fillText')?.align, 'left');
  assert.equal(firstOp(m.calls, 'fillText')?.baseline, 'middle');
  assert.equal(firstOp(m.calls, 'fillText')?.letterSpacing, '2px');
  assert.match(String(firstOp(m.calls, 'fillText')?.font), /700 20px sans-serif/);
  assert.equal(firstOp(m.calls, 'strokeText')?.args[1], 0, 'align=left 时以原点为起点');
});

test('多行文字：每行一条 fillText，纵向等距排开', () => {
  const l = textLayer({ text: '一二\n三四五', fontSize: 20, lineHeight: 1.5 });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([l]), { time: 0, assets: noAssets });
  const fills = ops(m.calls, 'fillText');
  assert.equal(fills.length, 2);
  assert.equal(fills[0].args[0], '一二');
  assert.equal(fills[1].args[0], '三四五');
  const dy = (fills[1].args[2] as number) - (fills[0].args[2] as number);
  assert.equal(dy, 20 * 1.5, '行距 = fontSize × lineHeight');
});

test('打字机：进度 0 一个字符都不画，1 全部画', () => {
  const l = textLayer({ text: '一二三四', typewriter: 2 });
  const m0 = makeCtx();
  drawScene(m0.ctx, sceneOf([l]), { time: 0, assets: noAssets });
  assert.equal(paintedText(m0.calls), '', '进度 0 时不该有可见文字');

  const m1 = makeCtx();
  drawScene(m1.ctx, sceneOf([l]), { time: 1, assets: noAssets });
  assert.equal(paintedText(m1.calls), '一二', '一半时间画一半字符');

  const m2 = makeCtx();
  drawScene(m2.ctx, sceneOf([l]), { time: 5, assets: noAssets });
  assert.equal(paintedText(m2.calls), '一二三四');
});

test('文字底色块：宽 = 最长行 + 左右 padding，高 = 总行高 + 上下 padding', () => {
  const l = textLayer({
    text: '一二',
    fontSize: 20,
    background: { color: '#fff7e0', paddingX: 10, paddingY: 6, radius: 4 },
  });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([l]), { time: 0, assets: noAssets });
  // 2 个汉字 × 20px = 40 宽；居中 → 左边界 -30，宽 60，起点 = 左边 + 圆角半径
  assert.equal(ops(m.calls, 'arcTo').length, 4, '圆角底色块');
  const moves = ops(m.calls, 'moveTo');
  assert.equal(moves[0].args[0], -20 - 10 + 4, '起点 = 左边 + 圆角半径');
  assert.equal(firstOp(m.calls, 'fill')?.fill, '#fff7e0');
  // 底色块必须画在文字之前
  const bgFill = m.calls.findIndex((c) => c.op === 'fill');
  const textFill = m.calls.findIndex((c) => c.op === 'fillText');
  assert.ok(bgFill < textFill);
});

test('阴影只作用于文字，画完后清空（不然下一层会带上阴影）', () => {
  const l = textLayer({ shadow: { color: '#000000', blur: 8, offsetX: 2, offsetY: 2 } });
  const after = shapeLayer({ id: 'after', fill: '#22c55e' });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([l, after]), { time: 0, assets: noAssets });
  // 文字落下时确实带着阴影
  const textFill = firstOp(m.calls, 'fillText');
  assert.equal(textFill?.shadowColor, '#000000');
  assert.equal(textFill?.shadowBlur, 8);
  // 之后的图形不能继承阴影（否则会拖出一圈黑边）
  const shapeFill = m.calls.filter((c) => c.op === 'fill').pop();
  assert.equal(shapeFill?.shadowColor, 'transparent', '阴影必须每行画完就清掉');
  assert.equal(shapeFill?.shadowBlur, 0);
});

test('save/restore 成对：画完后状态栈回到入口', () => {
  const m = makeCtx();
  const scene = sceneOf([
    shapeLayer({ id: 'a' }),
    textLayer({ id: 'b', stroke: { color: '#fff', width: 2 } }),
    shapeLayer({ id: 'c', base: { ...neutral, opacity: 0.3 } }),
  ]);
  drawScene(m.ctx, scene, { time: 0, assets: noAssets });
  assert.equal(m.depth(), 0, 'restore 次数与 save 不一致会导致状态泄漏到下一帧');
  assert.equal(m.stackSize(), 0);
  assert.equal(m.state.fillStyle, '', '外层状态已恢复');
  assert.equal(m.state.globalAlpha, 1);
});

test('有关键帧时按时间插值决定位置，而不是读 base', () => {
  const l = shapeLayer({
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    keyframes: [
      { t: 0, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' },
      { t: 2, x: 100, y: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear' },
    ],
  });
  const m = makeCtx();
  drawScene(m.ctx, sceneOf([l]), { time: 1, assets: noAssets });
  // 画布中心 100 → t=1 时 x=50
  assert.deepEqual(firstOp(m.calls, 'translate')?.args, [150, 50]);
});

test('createCanvas 在没有 2D 上下文时抛出可读错误', () => {
  // 垫片的 getContext 恒返回 null，等于「浏览器不支持 / 上下文创建失败」
  assert.throws(() => createCanvas(10, 10), /画布上下文/);
});
