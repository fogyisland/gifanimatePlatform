/**
 * 序列素材的画质增强：锐化 + 透明边缘平滑。
 *
 * 针对的是「GIF 看起来糊」的两类成因：
 *
 * 1. 放大后发虚 —— 用 unsharp mask 提升边缘对比。关键是**按 alpha 加权**求模糊值：
 *    普通模糊会把透明区的黑色（RGB 全 0）混进边缘，锐化后反而出现一圈黑边。
 *    加权后透明像素不参与，颜色只在不透明区域内比较。
 *
 * 2. 透明边缘锯齿 —— GIF 只有 1bit 透明，抗锯齿在制作时被二值化。
 *    这里把「不透明但邻域有透明」的边缘像素调成半透明，
 *    合成到背景上就还原成了抗锯齿过渡。
 *    **只向内收**：完全透明的像素没有颜色信息，抬高它们的 alpha 会带进黑边。
 *
 * 两个算法都不修改原帧，返回新的 ImageData，所以撤销/重做和原始素材都不受影响。
 */

type EnhanceOpts = {
  /** 0~100，0 为关闭 */
  sharpen: number;
  /** 0~100，0 为关闭 */
  smoothEdge: number;
};

/** 3×3 邻域的 alpha 加权模糊，返回 [r, g, b] 的模糊值 */
function weightedBlur(
  data: Uint8ClampedArray,
  w: number,
  x0: number,
  x2: number,
  y0: number,
  y2: number
): [number, number, number] {
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sa = 0;
  for (let yy = y0; yy <= y2; yy++) {
    let j = (yy * w + x0) * 4;
    for (let xx = x0; xx <= x2; xx++, j += 4) {
      const a = data[j + 3];
      if (a === 0) continue;
      sr += data[j] * a;
      sg += data[j + 1] * a;
      sb += data[j + 2] * a;
      sa += a;
    }
  }
  if (sa === 0) return [0, 0, 0];
  return [sr / sa, sg / sa, sb / sa];
}

/**
 * unsharp mask：out = src + k × (src - blur(src))。
 *
 * k 的取值范围经过实测：0.6 已经明显，1.5 会出现白边。滑块 100 对应 1.5。
 */
export function sharpenFrame(src: ImageData, amount: number): ImageData {
  if (amount <= 0) return src;
  const { width: w, height: h, data } = src;
  const out = new ImageData(new Uint8ClampedArray(data), w, h);
  const o = out.data;
  const k = (amount / 100) * 1.5;

  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y2 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // 全透明像素没有可锐化的颜色，直接跳过（顺便省掉大半计算）
      if (data[i + 3] === 0) continue;
      const x0 = x > 0 ? x - 1 : x;
      const x2 = x < w - 1 ? x + 1 : x;
      const [br, bg, bb] = weightedBlur(data, w, x0, x2, y0, y2);
      // Uint8ClampedArray 写入时自动钳到 0~255，不需要手动 clamp
      o[i] = data[i] + k * (data[i] - br);
      o[i + 1] = data[i + 1] + k * (data[i + 1] - bg);
      o[i + 2] = data[i + 2] + k * (data[i + 2] - bb);
    }
  }
  return out;
}

/**
 * 透明边缘平滑：把 1bit 硬边还原成 1px 的柔和过渡。
 *
 * 内部像素（邻域全不透明）模糊后仍是 255，不受影响；
 * 只有紧贴透明区的边缘像素会被调低，于是边缘形成渐变。
 */
export function smoothEdges(src: ImageData, amount: number): ImageData {
  if (amount <= 0) return src;
  const { width: w, height: h, data } = src;
  const out = new ImageData(new Uint8ClampedArray(data), w, h);
  const o = out.data;
  const t = amount / 100;

  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y2 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      // 只向内收：透明像素保持透明，否则会把它们的黑色带进来
      if (a === 0) continue;
      const x0 = x > 0 ? x - 1 : x;
      const x2 = x < w - 1 ? x + 1 : x;
      let sum = 0;
      let n = 0;
      for (let yy = y0; yy <= y2; yy++) {
        for (let xx = x0; xx <= x2; xx++) {
          sum += data[(yy * w + xx) * 4 + 3];
          n++;
        }
      }
      const blur = sum / n;
      o[i + 3] = Math.round(a * (1 - t) + blur * t);
    }
  }
  return out;
}

/** 按顺序应用两项增强；都为 0 时原样返回，不产生额外内存 */
export function enhanceFrame(src: ImageData, opts: EnhanceOpts): ImageData {
  let out = src;
  // 先平滑边缘再锐化：反过来的话锐化会把刚柔化的边缘重新推硬
  if (opts.smoothEdge > 0) out = smoothEdges(out, opts.smoothEdge);
  if (opts.sharpen > 0) out = sharpenFrame(out, opts.sharpen);
  return out;
}

export function needsEnhance(opts: EnhanceOpts): boolean {
  return opts.sharpen > 0 || opts.smoothEdge > 0;
}
