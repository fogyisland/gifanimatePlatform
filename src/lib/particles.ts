/**
 * 粒子效果引擎。
 *
 * 关键设计：不用「随机数 + 逐帧推进」的方式模拟，而是每个颗粒的初始状态由
 * 一个**种子**决定，位置是时间的纯函数 `pos(t)`。这样：
 *
 * - 时间轴任意拖动、往回拖、跳帧，结果都一致（模拟式粒子做不到）；
 * - 渲染相同 time 永远得到相同画面，导出和预览逐帧对得上；
 * - 循环播放时首尾能自然衔接（用 `t mod 周期`）。
 *
 * 种子只算一次（map 缓存在图层对象上），避免每帧对每个颗粒重新做哈希。
 */

import type { ParticleLayer, Scene } from './types';

/** 0~1 的确定性伪随机，同一 seed 永远同一结果 */
function rand(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** 由图层参数 + 颗粒序号得到一组稳定随机值 */
function randoms(layerId: string, index: number, salt: number): number {
  // 图层 id 参与哈希：同一张画布上放两个泡泡层，颗粒分布不会重叠
  let h = salt * 0x27d4eb2d;
  for (let i = 0; i < layerId.length; i++) h = Math.imul(h ^ layerId.charCodeAt(i), 16777619);
  return rand(h ^ Math.imul(index + 1, 0x9e3779b1));
}

export interface Particle {
  /** 在发射区域内的相对位置 -0.5~0.5 */
  ux: number;
  uy: number;
  /** 直径倍率 0.5~1.5 */
  sizeScale: number;
  /** 相位偏移（0~1），让颗粒错开出现而不是同步 */
  phase: number;
  /** 生命周期倍率 0.8~1.2 */
  lifeScale: number;
  /** 速度倍率 0.7~1.3 */
  speedScale: number;
  /** 角度偏移（爆开用） */
  angle: number;
  /** 距离倍率（爆开用） */
  distScale: number;
  /** 用主色还是辅色 */
  alt: boolean;
  /** 旋转（纸屑用） */
  spin: number;
}

const PARTICLE_CACHE = new WeakMap<ParticleLayer, Particle[]>();

/**
 * 颗粒种子表。按图层参数做键：改了数量/尺寸后颗粒会换位置，
 * 这是可接受的（用户拖动滑块时本来就想看新的分布），
 * 但不能每帧重算——那会让画面抖动。
 */
export function particlesOf(layer: ParticleLayer): Particle[] {
  const hit = PARTICLE_CACHE.get(layer);
  if (hit && hit.length === layer.count) return hit;

  const list: Particle[] = [];
  for (let i = 0; i < layer.count; i++) {
    list.push({
      ux: randoms(layer.id, i, 1) - 0.5,
      uy: randoms(layer.id, i, 2) - 0.5,
      sizeScale: 0.5 + randoms(layer.id, i, 3),
      phase: randoms(layer.id, i, 4),
      lifeScale: 0.8 + randoms(layer.id, i, 5) * 0.4,
      speedScale: 0.7 + randoms(layer.id, i, 6) * 0.6,
      angle: randoms(layer.id, i, 7) * Math.PI * 2,
      distScale: 0.45 + randoms(layer.id, i, 8) * 0.55,
      alt: randoms(layer.id, i, 9) > 0.5,
      spin: (randoms(layer.id, i, 10) - 0.5) * 6,
    });
  }
  PARTICLE_CACHE.set(layer, list);
  return list;
}

/** 循环周期（秒）：颗粒走完一轮回到起点，保证首尾衔接 */
export function particleCycle(layer: ParticleLayer): number {
  // 上浮类 0.8~3.6s，爆开类 0.8~2.2s，基准按速度调整
  const base = layer.effect === 'burst' || layer.effect === 'confetti' ? 1.6 : 2.4;
  return Math.max(0.6, base / Math.max(0.15, layer.speed));
}

/**
 * 绘制粒子层。调用前 ctx 已经按图层变换（位移/旋转/缩放）设置好，
 * 原点在图层中心；这里只用图层自身的局部坐标。
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  layer: ParticleLayer,
  scene: Scene,
  time: number
): void {
  const list = particlesOf(layer);
  const cycle = particleCycle(layer);
  const w = layer.width;
  const h = layer.height;
  const baseSize = layer.size;
  const multi = layer.multicolor;

  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    // 每颗粒自己的相位：同一周期内错开出发
    const local = ((time / cycle + p.phase) % 1 + 1) % 1;

    let x = 0;
    let y = 0;
    let alpha = 1;
    let scale = 1;
    let rot = 0;

    switch (layer.effect) {
      case 'bubble': {
        // 从底部往上冒，边走边左右轻微摆动；默认淡出收尾
        const travel = local * p.lifeScale;
        y = h / 2 - travel * h * 1.1;
        x = p.ux * w + Math.sin(travel * Math.PI * 2.5 + p.phase * 6) * baseSize * 0.5;
        alpha = Math.min(1, travel * 6) * (1 - Math.pow(Math.max(0, travel - 0.75) / 0.25, 2));
        scale = p.sizeScale * (0.85 + travel * 0.35);
        break;
      }
      case 'burst': {
        // 从中心向四周炸开，快速展开后淡出
        const travel = Math.min(1, local * 1.6);
        const ease = 1 - Math.pow(1 - travel, 2.2);
        const r = (Math.min(w, h) / 2) * p.distScale * ease;
        x = Math.cos(p.angle) * r;
        y = Math.sin(p.angle) * r * 0.92 + ease * ease * Math.min(w, h) * 0.21;
        alpha = 1 - Math.pow(Math.max(0, travel - 0.55) / 0.45, 1.5);
        scale = p.sizeScale * (1 - ease * 0.25);
        rot = p.angle;
        break;
      }
      case 'sparkle': {
        // 原地一闪一闪：靠透明度 + 大小脉冲
        x = p.ux * w;
        y = p.uy * h;
        const pulse = Math.sin(local * Math.PI * 2) * 0.5 + 0.5;
        alpha = Math.pow(pulse, 2.2);
        scale = p.sizeScale * (0.35 + pulse * 0.85);
        rot = local * Math.PI;
        break;
      }
      case 'snow': {
        // 从上往下飘，左右摆动
        const travel = local * p.lifeScale;
        y = -h / 2 + travel * h;
        x = p.ux * w + Math.sin(travel * Math.PI * 3 + p.phase * 8) * baseSize * 0.9;
        alpha = Math.min(1, travel * 5) * Math.min(1, (1 - travel) * 5);
        scale = p.sizeScale;
        break;
      }
      case 'confetti': {
        // 纸屑：从上方两侧喷出后下落旋转
        const travel = local;
        y = -h / 2 + travel * h * 1.05;
        x = p.ux * w + travel * p.ux * w * 0.6;
        alpha = Math.min(1, travel * 8) * (1 - Math.pow(Math.max(0, travel - 0.8) / 0.2, 1.5));
        scale = p.sizeScale;
        rot = p.spin * travel * Math.PI;
        break;
      }
    }

    if (alpha <= 0.004 || scale <= 0.01) continue;

    const d = Math.max(1, baseSize * scale);
    const fill = multi && p.alt ? layer.color2 : layer.color;

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);

    if (layer.effect === 'bubble') {
      // 泡泡：描边圆 + 左上一点高光
      ctx.strokeStyle = fill;
      ctx.lineWidth = Math.max(1, d * (layer.stroke > 0 ? layer.stroke : 0.12));
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.5, d / 2 - ctx.lineWidth / 2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = fill;
      ctx.globalAlpha *= 0.5;
      ctx.beginPath();
      ctx.arc(-d * 0.16, -d * 0.18, Math.max(0.6, d * 0.1), 0, Math.PI * 2);
      ctx.fill();
    } else if (layer.effect === 'sparkle') {
      // 四角星，比圆点更有「闪」的感觉
      starPath(ctx, d / 2);
      ctx.fillStyle = fill;
      ctx.fill();
    } else if (layer.effect === 'confetti') {
      // 长条纸屑
      ctx.fillStyle = fill;
      ctx.fillRect(-d / 2, -d / 5, d, Math.max(1, d * 0.4));
    } else if (layer.effect === 'snow') {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, d / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 礼花：从爆点向外的一道光条，根部实、尖端渐隐，
      // 再让光条沿飞散方向旋转（上面 pos 里已按 angle 转过），看起来才像真的炸开
      const len = d * 1.7;
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, fill);
      grad.addColorStop(0.6, fill);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -Math.max(0.8, d / 5));
      ctx.quadraticCurveTo(len * 0.5, -Math.max(0.4, d / 9), len, 0);
      ctx.quadraticCurveTo(len * 0.5, Math.max(0.4, d / 9), 0, Math.max(0.8, d / 5));
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // scene 参数目前只用于将来按画布尺寸做密度自适应，保留接口
  void scene;
}

/** 四角星路径（中心在原点） */
function starPath(ctx: CanvasRenderingContext2D, r: number): void {
  const inner = r * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : inner;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 各种效果的默认参数：新建图层时用，也是「效果类型」切换时的基准 */
export const PARTICLE_DEFAULTS: Record<
  ParticleLayer['effect'],
  Pick<ParticleLayer, 'width' | 'height' | 'count' | 'size' | 'speed' | 'color' | 'color2' | 'multicolor' | 'stroke'> & {
    name: string;
  }
> = {
  bubble: {
    name: '泡泡上浮',
    width: 260,
    height: 380,
    count: 18,
    size: 26,
    speed: 1,
    color: '#7fc4f5',
    color2: '#c3e6ff',
    multicolor: true,
    stroke: 0.1,
  },
  burst: {
    name: '礼花爆开',
    width: 360,
    height: 360,
    // 36 颗散在 360px 里显得很空，爆开的观感靠密度；配合下面每颗带拖尾绘制
    count: 56,
    size: 22,
    speed: 1,
    color: '#f2b01e',
    color2: '#e0455e',
    multicolor: true,
    stroke: 0,
  },
  sparkle: {
    name: '星光闪烁',
    width: 300,
    height: 300,
    count: 22,
    size: 22,
    speed: 1,
    color: '#f2b01e',
    color2: '#fff2c9',
    multicolor: true,
    stroke: 0,
  },
  snow: {
    name: '雪花飘落',
    width: 340,
    height: 420,
    count: 40,
    size: 12,
    speed: 1,
    color: '#ffffff',
    color2: '#d6ecff',
    multicolor: true,
    stroke: 0,
  },
  confetti: {
    name: '彩纸屑',
    width: 340,
    height: 420,
    count: 30,
    size: 14,
    speed: 1,
    color: '#e0455e',
    color2: '#1c4ed8',
    multicolor: true,
    stroke: 0,
  },
};

export const PARTICLE_EFFECTS: ParticleLayer['effect'][] = [
  'bubble',
  'burst',
  'sparkle',
  'snow',
  'confetti',
];