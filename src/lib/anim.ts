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
  step: () => 0,
};

const NEUTRAL: TransformState = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };

/** 在任意时间点求值关键帧轨道 */
export function sampleKeyframes(frames: Keyframe[], t: number): TransformState {
  if (frames.length === 0) return NEUTRAL;
  const sorted = frames;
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