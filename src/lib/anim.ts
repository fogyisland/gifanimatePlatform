import type { EasingName, Keyframe, Layer, TransformState } from './types';

export const EASINGS: Record<EasingName, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  backOut: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  // 阶跃：一直保持上一帧的值，**正好到关键帧时刻**才跳过去。
  // 早先写成恒返回 0，导致 t 恰好等于关键帧时仍取前一段的值——
  // 20fps 下要等到 1/20 秒后的下一帧才切换，阶跃动画整体晚一帧。
  step: (t) => (t >= 1 ? 1 : 0),
};

const NEUTRAL: TransformState = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };

/** 在任意时间点求值关键帧轨道 */
export function sampleKeyframes(frames: Keyframe[], t: number): TransformState {
  if (frames.length === 0) return NEUTRAL;
  // 把关键帧表改成升序。
  //
  // 内部所有写入路径都会排序，但这里不能假定它一定成立：工程文件是外部输入，
  // 手工编辑 / 旧版本导出的乱序表很常见；而本函数是**相邻配对插值**，
  // 乱序不会报错、只会让动画整体错位（实测 t=1.25 应得 50 却给了 100）。
  // 逐个比较一遍的开销远小于插值本身，用副本排序，不改调用方的数组。
  let sorted = frames;
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].t < frames[i - 1].t) {
      sorted = [...frames].sort((a, b) => a.t - b.t);
      break;
    }
  }

  if (t <= sorted[0].t) return pick(sorted[0]);
  const last = sorted[sorted.length - 1];
  if (t >= last.t) return pick(last);

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const raw = span <= 0 ? 1 : (t - a.t) / span;
      const e = EASINGS[a.easing] ?? EASINGS.linear;
      const k = e(raw);
      return {
        x: lerp(a.x, b.x, k),
        y: lerp(a.y, b.y, k),
        scale: lerp(a.scale, b.scale, k),
        rotation: lerp(a.rotation, b.rotation, k),
        opacity: clamp01(lerp(a.opacity, b.opacity, k)),
      };
    }
  }
  return pick(last);
}

function pick(f: Keyframe): TransformState {
  return { x: f.x, y: f.y, scale: f.scale, rotation: f.rotation, opacity: f.opacity };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function resolveTransform(layer: Layer, t: number): TransformState {
  const base = layer.base ?? NEUTRAL;
  if (layer.keyframes.length === 0) return base;
  return sampleKeyframes(layer.keyframes, t);
}

/** 打字机效果覆盖：返回应显示的字符数 */
export function typewriterCount(text: string, progress: number): number {
  if (progress >= 1) return text.length;
  if (progress <= 0) return 0;
  return Math.floor(text.length * progress);
}

/** 生成时间网格，帧数 = round(duration*fps) */
export function frameTimes(duration: number, fps: number): number[] {
  const count = Math.max(2, Math.round(duration * fps));
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push((i / fps) % duration);
  return out;
}