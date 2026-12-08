/**
 * 界面上显示数值用的小工具。
 *
 * 存在的原因很具体：滑块和缩放运算会产生 19.4399999999 这类浮点尾巴，
 * 直接渲染到输入框里会让用户以为自己把参数调坏了。
 * 统一在这里做「按精度取整」，保证同一个值在输入框、滑块标签、报告里长得一样。
 */

/** 去掉浮点尾巴，保留最多 digits 位小数且不补零 */
export function tidy(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0;
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/**
 * 定长小数显示（时间码、帧号这类需要对齐的读数）。
 *
 * tidy 返回的是 number，0 会被渲染成 "0" 而不是 "0.00"，
 * 读数在播放时会随位数变化左右抖动。读数一律用这个。
 */
export function fixed(value: number, digits = 2): string {
  return tidy(value, digits).toFixed(digits);
}

/**
 * 时间轴上第几秒该叫什么。
 *
 * 原来刻度直接用 tidy(t, 1)：3 秒 60 帧时步长是 0.15 秒，
 * 屏幕上会出现「0 / 0.2 / 0.3 / 0.5 / 0.6 / 0.8」这种读不准的数——
 * 标签取一位小数，实际刻度却在 0.15 的倍数上，位置和读数对不上。
 *
 * 修正：小于 1 秒用两位小数（0.15 → 0.15，不再是看着像 0.2 实为 0.15），
 * 1 秒以上按步长决定整数位，读数永远是步长的整数倍。
 */
export function tickLabel(step: number, index: number): string {
  const t = step * index;
  if (Math.abs(t) < 1e-9) return '0';
  if (step >= 1) return Number.isInteger(step) ? String(Math.round(t)) : fixed(t, 1);
  // 有整数秒落点（步长 0.5）时一位足够；更细的步长必须两位，否则标签会重合显示
  const digits = Math.abs(step - 0.5) < 1e-9 ? 1 : 2;
  return fixed(t, digits);
}

/**
 * 时间轴的刻度步长：让刻度数落在 5~10 个之间，且步长是「好看的数」。
 *
 * 目标是 8 格左右：1440 宽时两格间距约 130px，标签不会挤在一起；
 * 手机上（时间轴可用宽度约 360px）自动退到 5 格。
 * 步长按帧对齐，刻度落在真实帧边界上，拖到刻度就是拖到某一帧。
 */
export function tickStep(duration: number, fps: number, widthPx: number): number {
  if (!(duration > 0)) return 1;
  // 每个标签至少留 62px：加上「s」和帧号气泡后 44px 放不下
  const maxTicks = Math.max(2, Math.floor(widthPx / 62));
  const raw = duration / maxTicks;
  // 1/2/5 × 10^n 里挑第一个不小于 raw 的值
  const mag = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw) ?? mag * 10;
  // 对齐到整帧：5 秒 60 帧时 0.5 秒正好 30 帧
  const frameStep = Math.max(1, Math.round(nice * fps));
  return frameStep / fps;
}

/** 字号、尺寸这类「整数感」参数：四舍五入到整数 */
export function px(value: number): number {
  return Math.round(value);
}

/** 倍率类参数（缩放、行高、圆角比例）：两位小数 */
export function ratio(value: number): number {
  return tidy(value, 2);
}

/** 时长、秒数：一位小数，避免 2.3000000000000003 */
export function secs(value: number): number {
  return tidy(value, 1);
}
