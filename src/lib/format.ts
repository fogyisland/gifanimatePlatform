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
