import type { Asset, Layer, Scene, SequenceLayer } from './types';
import { resolveTransform, typewriterCount } from './anim';
import { drawSticker } from './stickers';
import { drawParticles } from './particles';
import { enhanceFrame, needsEnhance } from './enhance';
import { tr } from './i18n';

export interface RenderOptions {
  /** 时间（秒） */
  time: number;
  assets: Map<string, Asset>;
  /** 关闭高级混合，用于低端导出路径 */
  quality?: 'preview' | 'export';
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  opts: RenderOptions
): void {
  const { width, height, background } = scene;
  const { time, assets } = opts;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // 背景
  if (background.type === 'solid') {
    ctx.fillStyle = background.color;
    ctx.fillRect(0, 0, width, height);
  } else if (background.type === 'linear') {
    const a = (background.angle * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const r = Math.max(width, height);
    const g = ctx.createLinearGradient(
      cx - Math.cos(a) * r * 0.5,
      cy - Math.sin(a) * r * 0.5,
      cx + Math.cos(a) * r * 0.5,
      cy + Math.sin(a) * r * 0.5
    );
    g.addColorStop(0, background.color);
    g.addColorStop(1, background.color2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  } else if (background.type === 'radial') {
    const g = ctx.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    g.addColorStop(0, background.color);
    g.addColorStop(1, background.color2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  for (const layer of scene.layers) {
    if (!layer.visible) continue;
    drawLayer(ctx, layer, scene, time, assets);
  }

  ctx.restore();
}

/**
 * 帧画布缓存。
 *
 * 以 frames 数组本身为键而不是图层对象：撤销/模板切换会克隆图层，
 * 但 frames 是共享的（见 store/editor 的 cloneLayer），
 * 用图层对象做键会导致同一批像素被反复转成画布。
 */
const FRAME_CACHE = new WeakMap<ImageData[], HTMLCanvasElement[]>();

function sequenceFrameCanvases(layer: SequenceLayer): HTMLCanvasElement[] {
  let cached = FRAME_CACHE.get(layer.frames);
  if (cached) return cached;
  cached = layer.frames.map((img) => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    return c;
  });
  FRAME_CACHE.set(layer.frames, cached);
  return cached;
}

/**
 * 增强后的帧画布缓存。
 *
 * 比原始缓存多一层「参数」维度：锐化/边缘平滑的数值一变就得重算，
 * 用同一个键存会拿到旧结果，滑块拖动时看起来完全没反应。
 *
 * 每个 frames 数组只保留**最近一组**参数的缓存：
 * 拖滑块会连续产生几十组参数，全留着等于把整段序列复制几十份，
 * 直接打爆 256MB 的帧内存预算。
 */
const ENHANCED_CACHE = new WeakMap<
  ImageData[],
  { key: string; map: Map<number, HTMLCanvasElement> }
>();

function enhancedFrameCanvas(layer: SequenceLayer, idx: number): HTMLCanvasElement {
  const sharpen = layer.sharpen ?? 0;
  const smoothEdge = layer.smoothEdge ?? 0;
  const key = `${sharpen}:${smoothEdge}`;

  let slot = ENHANCED_CACHE.get(layer.frames);
  if (!slot || slot.key !== key) {
    slot = { key, map: new Map() };
    ENHANCED_CACHE.set(layer.frames, slot);
  }
  const hit = slot.map.get(idx);
  if (hit) return hit;

  const img = enhanceFrame(layer.frames[idx], { sharpen, smoothEdge });
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  slot.map.set(idx, c);
  return c;
}

/** 按时间定位序列当前应显示的帧 */
function sequenceFrameIndex(layer: SequenceLayer, time: number): number {
  const total = layer.totalMs || 1;
  let t = ((((time * 1000 + layer.offsetMs) % total) + total) % total);
  let acc = 0;
  for (let i = 0; i < layer.delays.length; i++) {
    acc += layer.delays[i];
    if (t < acc) return i;
  }
  return layer.frames.length - 1;
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  scene: Scene,
  time: number,
  assets: Map<string, Asset>
): void {
  const tr = resolveTransform(layer, time);
  if (tr.opacity <= 0.001) return;

  const cx = scene.width / 2 + tr.x;
  const cy = scene.height / 2 + tr.y;

  ctx.save();
  ctx.globalAlpha = tr.opacity;
  ctx.translate(cx, cy);
  ctx.rotate((tr.rotation * Math.PI) / 180);
  ctx.scale(tr.scale, tr.scale);

  if (layer.type === 'image') {
    const asset = assets.get(layer.assetId);
    if (asset) {
      const w = layer.width;
      const h = (asset.height / asset.width) * w;
      const dx = -w / 2;
      const dy = -h / 2;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (layer.radius > 0) {
        roundRectPath(ctx, dx, dy, w, h, layer.radius);
        ctx.save();
        ctx.clip();
        ctx.drawImage(asset.bitmap, dx, dy, w, h);
        ctx.restore();
      } else {
        ctx.drawImage(asset.bitmap, dx, dy, w, h);
      }
    }
  } else if (layer.type === 'sequence') {
    const w = layer.width;
    const h = (layer.srcHeight / layer.srcWidth) * w;
    const idx = sequenceFrameIndex(layer, time);
    const clamped = Math.min(idx, layer.frames.length - 1);
    // 开增强时走增强缓存，否则直接用原始帧画布
    const c = needsEnhance({ sharpen: layer.sharpen ?? 0, smoothEdge: layer.smoothEdge ?? 0 })
      ? enhancedFrameCanvas(layer, clamped)
      : sequenceFrameCanvases(layer)[clamped];
    if (c) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (layer.radius > 0) {
        roundRectPath(ctx, -w / 2, -h / 2, w, h, layer.radius);
        ctx.save();
        ctx.clip();
        ctx.drawImage(c, -w / 2, -h / 2, w, h);
        ctx.restore();
      } else {
        ctx.drawImage(c, -w / 2, -h / 2, w, h);
      }
    }
  } else if (layer.type === 'sticker') {
    const s = layer.size;
    const k = s / 100;
    ctx.save();
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    drawSticker(ctx, layer.stickerId, layer.color, layer.color2);
    ctx.restore();
  } else if (layer.type === 'particles') {
    drawParticles(ctx, layer, scene, time);
  } else if (layer.type === 'shape') {
    ctx.fillStyle = layer.fill;
    const w = layer.width;
    const h = layer.height;
    if (layer.shape === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (layer.shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.closePath();
      ctx.fill();
    } else {
      roundRectPath(ctx, -w / 2, -h / 2, w, h, layer.radius);
      ctx.fill();
    }
  } else {
    drawText(ctx, layer as Extract<Layer, { type: 'text' }>, time);
  }

  ctx.restore();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  layer: Extract<Layer, { type: 'text' }>,
  time: number
): void {
  const family = layer.fontFamily || 'sans-serif';
  ctx.font = `${layer.fontWeight} ${layer.fontSize}px ${family}`;
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${layer.letterSpacing}px`;

  const progress =
    layer.typewriter > 0
      ? Math.min(1, Math.max(0, time / Math.max(0.001, layer.typewriter)))
      : 1;

  const chars = typewriterCount(layer.text, progress);
  const lines = layer.text.split('\n');
  let remaining = chars;
  const rendered: string[] = [];
  for (const line of lines) {
    if (remaining <= 0) {
      rendered.push('');
      continue;
    }
    rendered.push(line.slice(0, remaining));
    remaining -= line.length;
  }

  const lineH = layer.fontSize * layer.lineHeight;
  const totalH = lineH * rendered.length;
  const startY = -totalH / 2 + lineH / 2;

  // 文字背景块
  if (layer.background) {
    let maxW = 0;
    for (const line of rendered) {
      maxW = Math.max(maxW, ctx.measureText(line).width);
    }
    const padX = layer.background.paddingX;
    const padY = layer.background.paddingY;
    const bx = layer.align === 'center' ? -maxW / 2 : layer.align === 'right' ? -maxW : 0;
    ctx.fillStyle = layer.background.color;
    roundRectPath(
      ctx,
      bx - padX,
      startY - lineH / 2 - padY + 2,
      maxW + padX * 2,
      totalH + padY * 2 - 4,
      layer.background.radius
    );
    ctx.fill();
  }

  rendered.forEach((line, i) => {
    const y = startY + i * lineH;
    if (layer.shadow) {
      ctx.shadowColor = layer.shadow.color;
      ctx.shadowBlur = layer.shadow.blur;
      ctx.shadowOffsetX = layer.shadow.offsetX;
      ctx.shadowOffsetY = layer.shadow.offsetY;
    }
    if (layer.stroke && layer.stroke.width > 0) {
      ctx.lineWidth = layer.stroke.width;
      ctx.strokeStyle = layer.stroke.color;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, 0, y);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(line, 0, y);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  });
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  if (radius <= 0.01) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** 把场景渲染成指定尺寸的离屏 canvas 序列 */
export function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: true });
  if (!ctx) throw new Error(tr('无法创建 2D 画布上下文'));
  return { canvas, ctx };
}
