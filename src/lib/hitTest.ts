/**
 * 画布命中测试。
 *
 * 必须和 renderer.ts 的 drawLayer 用**同一套几何**，否则「点得到的地方」和
 * 「画出来的地方」会错位。之前 Stage.tsx 里是这么估的：
 *
 *   w = Math.max(80, l.text.length * l.fontSize * 0.6)
 *
 * 三个问题：
 * 1. 中文是全角（≈1em），实际宽度约是估算的 1.67 倍 → 默认文字左右两端各约
 *    48px 根本点不中，只能去左侧图层列表选；
 * 2. 多行时把总字符数当单行宽度算；
 * 3. 完全忽略 rotation / align —— 「三点信息卡」那种 9 个左对齐文字层的模板，
 *    命中框一半落在空白处（点空白却选中文字），另一半文字点不到。
 *
 * 所以这里改成：真实 measureText + 按 align 求水平落点 + 逆变换（撤销旋转和缩放）。
 */

import { resolveTransform, typewriterCount } from './anim';
import type { Asset, Layer, Scene, TextLayer } from './types';

/** 图层局部坐标系里的外接框（原点 = 图层中心，即 renderer 里 translate 后的原点） */
export interface LocalBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** 复用一个离屏 ctx 量字宽，不为每次点击新建 canvas */
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtx) return measureCtx;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  measureCtx = c.getContext('2d');
  return measureCtx;
}

/** 文字在局部坐标系里的外接框：和 drawText 的排版逐条对应 */
export function textLocalBox(layer: TextLayer, time: number): LocalBox {
  const ctx = getMeasureCtx();

  // 打字机效果下只量「此刻真的画出来的那部分」，和屏幕上看到的一致
  const progress =
    layer.typewriter > 0
      ? Math.min(1, Math.max(0, time / Math.max(0.001, layer.typewriter)))
      : 1;
  const chars = typewriterCount(layer.text, progress);
  let remaining = chars;
  const rendered: string[] = [];
  for (const line of layer.text.split('\n')) {
    if (remaining <= 0) {
      rendered.push('');
      continue;
    }
    rendered.push(line.slice(0, remaining));
    remaining -= line.length;
  }

  const lineH = layer.fontSize * layer.lineHeight;
  const totalH = lineH * rendered.length;

  let maxW = 0;
  if (ctx) {
    ctx.font = `${layer.fontWeight} ${layer.fontSize}px ${layer.fontFamily || 'sans-serif'}`;
    ctx.letterSpacing = `${layer.letterSpacing}px`;
    for (const line of rendered) maxW = Math.max(maxW, ctx.measureText(line).width);
  } else {
    // 没有 canvas 的环境（纯 Node 单测）退回保守估算：中文按全角算
    for (const line of rendered) maxW = Math.max(maxW, line.length * layer.fontSize);
  }

  // textAlign 决定文字相对原点的水平落点：left 从原点向右，right 在原点左侧收尾
  let x0 = layer.align === 'left' ? 0 : layer.align === 'right' ? -maxW : -maxW / 2;
  let x1 = x0 + maxW;
  let y0 = -totalH / 2;
  let y1 = totalH / 2;

  // 描边是居中描的，向外扩半个线宽
  if (layer.stroke && layer.stroke.width > 0) {
    const p = layer.stroke.width / 2;
    x0 -= p;
    x1 += p;
    y0 -= p;
    y1 += p;
  }

  // 文字底色块比文字再大一圈（paddingX / paddingY）
  if (layer.background) {
    const { paddingX, paddingY } = layer.background;
    const bx = layer.align === 'center' ? -maxW / 2 : layer.align === 'right' ? -maxW : 0;
    x0 = Math.min(x0, bx - paddingX);
    x1 = Math.max(x1, bx + maxW + paddingX);
    y0 = Math.min(y0, -totalH / 2 - paddingY + 2);
    y1 = Math.max(y1, totalH / 2 + paddingY - 2);
  }

  return { x0, y0, x1, y1 };
}

export function layerLocalBox(layer: Layer, time: number, assets: Map<string, Asset>): LocalBox {
  if (layer.type === 'text') return textLocalBox(layer, time);

  let w = 0;
  let h = 0;
  switch (layer.type) {
    case 'image': {
      w = layer.width;
      const a = assets.get(layer.assetId);
      h = a ? (a.height / a.width) * w : w;
      break;
    }
    case 'sequence':
      w = layer.width;
      h = (layer.srcHeight / layer.srcWidth) * w;
      break;
    case 'sticker':
      // 小物件在 100×100 本地坐标里绘制，再整体缩放到 size
      w = layer.size;
      h = layer.size;
      break;
    case 'particles':
      // 粒子铺满发射区域：点击框就是可见范围
      w = layer.width;
      h = layer.height;
      break;
    case 'shape':
      w = layer.width;
      h = layer.height;
      break;
  }
  return { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 };
}

/** 点是否落在某个图层上（px / py 是场景坐标，不是屏幕坐标） */
export function hitsLayer(
  layer: Layer,
  scene: Scene,
  time: number,
  px: number,
  py: number,
  assets: Map<string, Asset>
): boolean {
  if (!layer.visible) return false;
  const tr = resolveTransform(layer, time);
  if (tr.opacity < 0.02) return false;

  const s = tr.scale || 1;
  const dx = px - (scene.width / 2 + tr.x);
  const dy = py - (scene.height / 2 + tr.y);
  // renderer 的变换顺序是 translate → rotate → scale，这里按相反顺序撤销
  const rad = (tr.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lx = (dx * cos + dy * sin) / s;
  const ly = (-dx * sin + dy * cos) / s;

  const b = layerLocalBox(layer, time, assets);
  return lx >= b.x0 && lx <= b.x1 && ly >= b.y0 && ly <= b.y1;
}

/** 从上往下找第一个被点中的图层；都没点中返回 null */
export function hitTest(
  scene: Scene,
  time: number,
  px: number,
  py: number,
  assets: Map<string, Asset>
): Layer | null {
  for (let i = scene.layers.length - 1; i >= 0; i--) {
    if (hitsLayer(scene.layers[i], scene, time, px, py, assets)) return scene.layers[i];
  }
  return null;
}
