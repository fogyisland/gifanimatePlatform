/**
 * 色彩科学工具：sRGB ↔ Oklab、CIEDE2000 色差、以及调色板质量诊断。
 *
 * 为什么需要这些：GIF 只有 8bit 索引色（最多 256 色/帧），
 * 常规工具（PS 存储为 Web 所用、ezgif、大部分在线转换器）使用
 * 单帧中位切分 + 有序抖动，会同时损失色相与明度，表现就是"掉色"。
 * 这里用 Oklab 做感知均匀空间统计，能给出可量化的掉色指标。
 */

export type RGB = [number, number, number];

/** sRGB 8bit → 线性光 */
export function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(v: number): number {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.min(255, Math.max(0, Math.round(c * 255)));
}

const M1 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];

const M2 = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];

/** sRGB(0-255) → Oklab */
export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = M1[0][0] * lr + M1[0][1] * lg + M1[0][2] * lb;
  const m = M1[1][0] * lr + M1[1][1] * lg + M1[1][2] * lb;
  const s = M1[2][0] * lr + M1[2][1] * lg + M1[2][2] * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return [
    M2[0][0] * l_ + M2[0][1] * m_ + M2[0][2] * s_,
    M2[1][0] * l_ + M2[1][1] * m_ + M2[1][2] * s_,
    M2[2][0] * l_ + M2[2][1] * m_ + M2[2][2] * s_,
  ];
}

/** Oklab → sRGB(0-255)，越界裁剪 */
export function oklabToRgb(L: number, a: number, b: number): RGB {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

/** Oklab 欧氏距离（近似感知色差，够用于聚簇与质量评估） */
export function deltaEOk(a: [number, number, number], b: [number, number, number]): number {
  const dl = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

/** CIEDE2000：更贴近人眼判断的色差，0 为完全一致 */
export function deltaE2000(lab1: [number, number, number], lab2: [number, number, number]): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;

  const kL = 1;
  const kC = 1;
  const kH = 1;

  const C1 = Math.sqrt(a1 * a1 + b1 * b1);
  const C2 = Math.sqrt(a2 * a2 + b2 * b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + 6103515625)));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.sqrt(a1p * a1p + b1 * b1);
  const C2p = Math.sqrt(a2p * a2p + b2 * b2);

  const h1p = hueAngle(b1, a1p);
  const h2p = hueAngle(b2, a2p);

  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > Math.PI) dhp -= 2 * Math.PI;
    else if (dhp < -Math.PI) dhp += 2 * Math.PI;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp / 2);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let hbarP = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > Math.PI) {
      hbarP = hbarP < 2 * Math.PI ? hbarP + 2 * Math.PI : hbarP - 2 * Math.PI;
    }
    hbarP /= 2;
  }

  const T =
    1 -
    0.17 * Math.cos(hbarP - Math.PI / 6) +
    0.24 * Math.cos(2 * hbarP) +
    0.32 * Math.cos(3 * hbarP + Math.PI / 30) -
    0.2 * Math.cos(4 * hbarP - (63 * Math.PI) / 180);

  const dTheta = (30 * Math.PI) / 180 * Math.exp(-Math.pow(((hbarP * 180) / Math.PI - 275) / 25, 2));
  // 明度权重 Sl 用的是「平均明度与 50 的差」，标准式：
  //   Sl = 1 + 0.015·(L̄-50)² / sqrt(20 + (L̄-50)²)
  // 之前写成 (L1+L2-100)²，等于把 (L̄-50)² 乘了 4 倍，
  // 明度差一大的样本（深色品牌色、黑白对比）ΔE 会被系统性压低。
  const Lbar = (L1 + L2) / 2;
  const dLbar = Lbar - 50;
  const Sl = 1 + (0.015 * dLbar * dLbar) / Math.sqrt(20 + dLbar * dLbar);
  // 彩度 / 色相权重、以及 Rc 的幂次都必须用**经过 G 校正**的平均彩度 C̄'。
  // 只有 G 的判定用校正前的 C̄。早先 Sc/Sh/Rc 都用了 C̄，
  // 高彩度样本（红→蓝、窄色域品牌色）ΔE 会偏 5%~8%。
  const CbarP = (C1p + C2p) / 2;
  const Rc = 2 * Math.sqrt(Math.pow(CbarP, 7) / (Math.pow(CbarP, 7) + 6103515625));
  const Sc = 1 + 0.045 * CbarP;
  const Sh = 1 + 0.015 * CbarP * T;
  const Rt = -Math.sin(2 * dTheta) * Rc;

  const dL2 = dLp / (kL * Sl);
  const dC2 = dCp / (kC * Sc);
  const dH2 = dHp / (kH * Sh);

  return Math.sqrt(dL2 * dL2 + dC2 * dC2 + dH2 * dH2 + Rt * dC2 * dH2);
}

function hueAngle(b: number, ap: number): number {
  if (b === 0 && ap === 0) return 0;
  let h = Math.atan2(b, ap);
  if (h < 0) h += 2 * Math.PI;
  return h;
}

/** sRGB → CIE Lab (D65) */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const X = lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375;
  const Y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175;
  const Z = lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041;

  const Xn = 0.95047;
  const Yn = 1;
  const Zn = 1.08883;

  const fx = labF(X / Xn);
  const fy = labF(Y / Yn);
  const fz = labF(Z / Zn);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function labF(t: number): number {
  return t > 0.008856451679035631 ? Math.cbrt(t) : t / 0.12841854934098736 + 4 / 29;
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  // 取整 + 夹到 0~255：滑块、混色、增强管线都可能送进 255.6 这种值，
  // 直接 Math.round 会得到 256 → '100' → 生成 7 位的非法色号。
  return '#' + [r, g, b].map((v) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** 相对亮度 / WCAG 对比度，用于自动选择文字色 */
export function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(a: RGB, b: RGB): number {
  const la = relativeLuminance(...a);
  const lb = relativeLuminance(...b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
