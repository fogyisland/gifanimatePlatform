import type { Asset, ColorReport, Scene } from './types';
import { drawScene, createCanvas } from './renderer';
import { decodeGif } from './gifDecode';
import { rgbToLab, deltaE2000, rgbToOklab } from './color';
import { FRAME_MEMORY_BUDGET, maxFramesFor } from './presets';
import { tr } from './i18n';

export type EncoderPreset = 'gifski' | 'gifenc-fast' | 'gifenc-small';

/** 进度附带的信息：体积自适应时告诉 UI 现在是第几轮、一共最多几轮 */
export interface EncodeProgressMeta {
  attempt?: number;
  maxAttempts?: number;
}

export type ProgressFn = (phase: string, progress: number, meta?: EncodeProgressMeta) => void;

/**
 * 用户主动取消编码。
 *
 * 单独一个类型而不是普通 Error：上层要能区分「取消」和「真的编不出来」，
 * 否则点取消会弹一个红色错误框，看起来像是操作失败。
 */
export class EncodeAbortError extends Error {
  override name = 'AbortError';
  constructor(message = 'aborted') {
    super(message);
  }
}

export function isEncodeAbortError(e: unknown): boolean {
  return e instanceof Error && (e.name === 'AbortError' || e instanceof EncodeAbortError);
}

function ensureLive(signal?: AbortSignal): void {
  if (signal?.aborted) throw new EncodeAbortError();
}

export interface EncodeOptions {
  scene: Scene;
  assets: Map<string, Asset>;
  preset: EncoderPreset;
  /** gifski 质量 1-100 */
  quality: number;
  /** gifenc 路径的最大色数 */
  maxColors: number;
  /** 是否抖动（gifenc 路径） */
  dither: boolean;
  /** 透明底 */
  transparent: boolean;
  /** 输出尺寸（可缩放） */
  outWidth: number;
  outHeight: number;
  fps: number;
  /** 单帧回调：进度 0..1 */
  onProgress?: ProgressFn;
  /** 取消信号：渲染/编码/体积搜索的每个阶段都会检查 */
  signal?: AbortSignal;
}

export interface EncodeResult {
  bytes: Uint8Array;
  report: ColorReport;
  /** 逐帧颜色数 */
  frameColors: number[];
  usedBytes: number;
  encoderMs: number;
  frames: number;
  width: number;
  height: number;
  /** 编码器做的妥协（如尺寸下调） */
  warnings: string[];
}

/**
 * 帧内存硬上限。
 *
 * 实测 gifski-wasm 在 300MB 帧数据时仍能完成，356MB 会卡死标签页，
 * 因此预算取 FRAME_MEMORY_BUDGET（256MB），提前拦截并在 UI 给出可行建议，
 * 而不是让用户对着一个永远转不动的进度条。
 */
export function checkFrameBudget(
  width: number,
  height: number,
  frames: number
): { ok: true } | { ok: false; message: string } {
  const bytes = width * height * 4 * frames;
  if (bytes <= FRAME_MEMORY_BUDGET) return { ok: true };

  const maxF = maxFramesFor(width, height);
  const maxFps = Math.max(2, Math.floor(maxF / 4));
  return {
    ok: false,
    message:
      tr('这个尺寸下 {0} 帧需要约 {1} MB 帧缓存，', (frames), ((bytes / 1048576).toFixed(0))) +
      tr('超出浏览器安全上限（≈{0} MB）。\n', ((FRAME_MEMORY_BUDGET / 1048576).toFixed(0))) +
      tr('当前 {0}×{1} 最多约 {2} 帧（22 秒内按 {3}fps）。\n', (width), (height), (maxF), (maxFps)) +
      tr(`建议：把尺寸降到 720 以内，或把帧率/时长调小。GIF 在 720 宽已经足够清晰。`),
  };
}

export function planFrameCount(duration: number, fps: number): number {
  return Math.max(2, Math.round(duration * fps));
}

/** 把场景渲染成连续 RGBA 帧序列 */
export function renderFrames(
  scene: Scene,
  assets: Map<string, Asset>,
  outWidth: number,
  outHeight: number,
  fps: number,
  frameCount: number,
  onProgress?: (p: number) => void,
  startTime = 0,
  signal?: AbortSignal
): { frames: Uint8Array[] } {
  const { ctx } = createCanvas(outWidth, outHeight);
  const frames: Uint8Array[] = [];
  // 场景坐标 → 输出坐标的缩放
  const sceneScale = Math.min(outWidth / scene.width, outHeight / scene.height);
  const offX = (outWidth - scene.width * sceneScale) / 2;
  const offY = (outHeight - scene.height * sceneScale) / 2;

  const srcCanvas = createCanvas(scene.width, scene.height);

  for (let i = 0; i < frameCount; i++) {
    ensureLive(signal);
    // 从 startTime 开始循环，让首帧落在画面最完整的时刻
    const t = (startTime + i / fps) % scene.duration;
    drawScene(srcCanvas.ctx, scene, { time: t, assets });

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, outWidth, outHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas.canvas, offX, offY, scene.width * sceneScale, scene.height * sceneScale);

    const data = ctx.getImageData(0, 0, outWidth, outHeight).data;
    frames.push(new Uint8Array(data.buffer.slice(0)));
    if (onProgress) onProgress((i + 1) / frameCount);
  }

  return { frames };
}

/**
 * 用 gifski（wasm）编码：跨帧共享调色板 + 时序抖动。
 *
 * 两个坑：
 * 1. gifski_lite 在 `resizeWidth/resizeHeight` 缺省时，会对大尺寸输入
 *    自作主张降采样（1080×1440 → 540×720），而且不报错。
 *    显式传入与输入一致的 resize 尺寸即可关闭这个行为。
 * 2. 多线程版本（wasm-bindgen-rayon）只在 Worker 里初始化线程池，
 *    主线程直接调用会静默退化单线程，大图能慢 5 倍以上。
 */
async function encodeGifski(
  frames: Uint8Array[],
  width: number,
  height: number,
  fps: number,
  quality: number,
  onProgress?: (p: number) => void,
  /** 是否保留 frames（体积自适应时同一批帧要编多次） */
  preserve = false,
  signal?: AbortSignal
): Promise<Uint8Array> {
  ensureLive(signal);
  if (onProgress) onProgress(0.2);

  const worker = getGifskiWorker();
  if (!worker) {
    // Worker 不可用（如隐私模式限制）：回退主线程单线程编码。
    // 这条路径是同步 wasm，调用期间无法真正打断，只能在前后各检查一次。
    const mod = await import('gifski-wasm');
    ensureLive(signal);
    const out = await mod.encode({ frames, width, height, fps, quality, resizeWidth: width, resizeHeight: height });
    ensureLive(signal);
    if (onProgress) onProgress(0.95);
    return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
  }

  const id = ++gifskiTaskId;
  // 帧数据直接转移所有权（零拷贝）给 Worker。
  // 1080×1440×60 帧约 373MB，多复制一遍会直接打爆标签页内存。
  // 体积自适应需要在同一批帧上编多次，那种情况只能复制（保留原帧）。
  const transfer: ArrayBuffer[] = [];
  const buffers = frames.map((f) => {
    const buf = f.buffer as ArrayBuffer;
    const canTransfer = f.byteOffset === 0 && f.byteLength === buf.byteLength;
    if (!preserve && canTransfer) {
      transfer.push(buf);
      return buf;
    }
    const copy = new Uint8Array(f.length);
    copy.set(f);
    return copy.buffer as ArrayBuffer;
  });

  // gifski-wasm 没有进度回调。若不干预，进度条会长时间卡在 5% 一动不动，
  // 用户会以为页面假死。这里按"像素×帧数"的经验耗时估算一条渐近曲线，
  // 让它一直缓慢爬升但永不提前到 100%，真实完成时才跳到终点。
  let ticker: ReturnType<typeof setInterval> | undefined;
  if (onProgress) {
    const megapixels = (width * height * frames.length) / 1e6;
    const estimateMs = Math.max(700, megapixels * 360 + 350);
    const startedAt = performance.now();
    const start = 0.08;
    const span = 0.88;
    const tick = () => {
      const elapsed = performance.now() - startedAt;
      // 1 - e^(-t/τ)：指数衰减，越接近估算耗时爬得越慢，永远不会自己到 100%
      const done = 1 - Math.exp(-elapsed / (estimateMs * 0.8));
      onProgress(start + span * done);
    };
    tick();
    ticker = setInterval(tick, 150);
  }

  let onAbort: (() => void) | undefined;
  try {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      // 看门狗：gifski Worker 在极端帧量下可能长时间无响应而不报错。
      // 没有兜底的话，界面会一直停在进度条上，用户只能刷新页面。
      // 超时后标记 Worker 不可用，后续编码自动退回主线程单线程路径。
      const megapixels = (width * height * frames.length) / 1e6;
      const budgetMs = Math.min(300000, Math.max(60000, megapixels * 4000));

      let onAbortLocal: (() => void) | undefined;
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        if (watchdog !== undefined) clearTimeout(watchdog);
        if (onAbortLocal) signal?.removeEventListener('abort', onAbortLocal);
      };

      watchdog = setTimeout(() => {
        if (!gifskiPending.has(id)) return;
        gifskiPending.delete(id);
        cleanup();
        gifskiWorkerBroken = true;
        gifskiWorker = null;
        try {
          worker.terminate();
        } catch {
          /* 终止失败也无所谓，反正不再使用 */
        }
        reject(
          new GifskiTimeoutError(
            tr('编码超时（超过 {0} 秒未完成）。帧数或尺寸偏大时可能发生，', (Math.round(budgetMs / 1000))) +
              tr(`请把帧率或时长调小后重试；下次编码会自动改用兼容模式。`)
          )
        );
      }, budgetMs);

      gifskiPending.set(id, {
        resolve: (b) => {
          cleanup();
          resolve(b);
        },
        reject: (e) => {
          cleanup();
          reject(e);
        },
      });

      onAbortLocal = () => {
        if (!gifskiPending.has(id)) return;
        // 终止 Worker 才能真正停下 wasm 计算；只把 Promise reject 掉的话，
        // 后台线程还会继续算几十秒，用户重新点编码会排在旧任务后面。
        terminateGifskiWorker(new EncodeAbortError());
      };
      onAbort = onAbortLocal;
      if (signal) signal.addEventListener('abort', onAbortLocal, { once: true });

      worker.postMessage({ id, frames: buffers, width, height, fps, quality }, transfer);
    });

    ensureLive(signal);
    if (onProgress) onProgress(1);
    return bytes;
  } finally {
    if (ticker !== undefined) clearInterval(ticker);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

/* ---------------- gifski Worker 管理 ---------------- */

/** gifski 超时。单独一个类型，好让上层判断「能不能退到纯 JS 编码器」而不是直接失败 */
class GifskiTimeoutError extends Error {
  override name = 'GifskiTimeoutError';
}

let gifskiWorker: Worker | null = null;
let gifskiWorkerBroken = false;
let gifskiTaskId = 0;
const gifskiPending = new Map<
  number,
  { resolve: (b: Uint8Array) => void; reject: (e: Error) => void }
>();

/** 立刻杀掉 Worker，并让所有在途请求以指定错误结束 */
function terminateGifskiWorker(reason: Error): void {
  const w = gifskiWorker;
  gifskiWorker = null;
  if (w) {
    try {
      w.terminate();
    } catch {
      /* 已经死了就算了 */
    }
  }
  for (const [, p] of gifskiPending) p.reject(reason);
  gifskiPending.clear();
}

function getGifskiWorker(): Worker | null {
  if (gifskiWorker) return gifskiWorker;
  if (gifskiWorkerBroken) return null;
  if (typeof Worker === 'undefined') return null;

  try {
    const w = new Worker(new URL('./gifskiWorker.ts', import.meta.url), { type: 'module' });

    w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; bytes?: ArrayBuffer; error?: string }>) => {
      const p = gifskiPending.get(e.data.id);
      if (!p) return;
      gifskiPending.delete(e.data.id);
      if (e.data.ok && e.data.bytes) p.resolve(new Uint8Array(e.data.bytes));
      else p.reject(new Error(e.data.error || tr('gifski 编码失败')));
    };

    w.onerror = () => {
      // 一次性失败：标记不可用，后续走主线程，避免每次都卡住
      gifskiWorkerBroken = true;
      for (const [, p] of gifskiPending) p.reject(new Error(tr('gifski Worker 启动失败，请刷新页面重试')));
      gifskiPending.clear();
      gifskiWorker = null;
    };

    gifskiWorker = w;
    return w;
  } catch {
    gifskiWorkerBroken = true;
    return null;
  }
}

/**
 * 挑一个"最能代表画面"的时间点作为循环起点。
 *
 * 入场动画通常从全透明开始，如果直接从 t=0 编码，首帧就是空白 ——
 * 而小红书/朋友圈/微信都会拿 GIF 首帧当封面缩略图，于是封面一片空白。
 * GIF 本身循环播放，从任意时刻开始观感一致，因此把起点移到
 * 非透明像素最多、颜色也最丰富的时刻，首帧自动成为合格封面。
 */
function pickCoverTime(
  scene: Scene,
  assets: Map<string, Asset>,
  fps: number,
  signal?: AbortSignal
): number {
  // 判断"哪一帧最适合当封面"只需要粗略信号：先按场景尺寸渲染，
  // 再缩到长边 160 的小画布上采样，把昂贵的 getImageData 开销压到 1/20。
  const src = createCanvas(scene.width, scene.height);
  const k = Math.min(1, 160 / Math.max(scene.width, scene.height));
  const w = Math.max(8, Math.round(scene.width * k));
  const h = Math.max(8, Math.round(scene.height * k));
  const small = createCanvas(w, h);

  const dur = scene.duration;
  const step = Math.max(1 / fps, dur / 24);
  let bestT = 0;
  let bestScore = -1;

  for (let t = 0; t < dur; t += step) {
    ensureLive(signal);
    drawScene(src.ctx, scene, { time: t, assets });

    small.ctx.setTransform(1, 0, 0, 1, 0, 0);
    small.ctx.clearRect(0, 0, w, h);
    small.ctx.imageSmoothingEnabled = true;
    small.ctx.drawImage(src.canvas, 0, 0, w, h);

    const d = small.ctx.getImageData(0, 0, w, h).data;

    let opaque = 0;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 16) {
        opaque++;
        if (seen.size < 400) {
          seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
        }
      }
    }
    const score = opaque * 2 + seen.size * ((w * h) / 1000);
    if (score > bestScore) {
      bestScore = score;
      bestT = t;
    }
  }
  return bestT;
}

/**
 * 建立跨帧共享色板。
 *
 * 只拿首帧建板有两个坑：
 * 1. 首帧没出现的颜色（后面才淡入的品牌色）会被挤到最近的色上，整段偏色；
 * 2. 首帧完全不透明时（图层恰好盖满画布），gifenc 的 oneBitAlpha 量化
 *    产出的色板里根本没有 alpha=0 项，`findTransparentIndex` 返回 -1，
 *    后面帧的透明区域会被 applyPalette 映射成某个实色 → 白底实心块。
 *    实测「首帧全不透明、第二帧露出透明边」时透明直接失效。
 *
 * 所以这里均匀抽若干帧合并成一份数据再量化，并保证透明模式下色板里
 * 一定有一个 alpha=0 项（先给透明色预留一个槽位）。
 */
function buildPalette(
  frames: Uint8Array[],
  maxColors: number,
  fmt: string,
  transparent: boolean,
  quantize: (rgba: Uint8Array, max: number, o?: Record<string, unknown>) => number[][]
): number[][] {
  const slots = transparent ? Math.max(2, maxColors - 1) : maxColors;

  // 抽帧：最多 6 帧，够覆盖「后面才出现的颜色 / 透明区」，又不会让合并缓冲过大
  const sampleCount = Math.min(6, frames.length);
  const samples: Uint8Array[] = [];
  for (let i = 0; i < sampleCount; i++) {
    samples.push(frames[Math.round((i * (frames.length - 1)) / Math.max(1, sampleCount - 1))]);
  }
  let data = samples[0];
  if (samples.length > 1) {
    const total = samples.reduce((n, f) => n + f.length, 0);
    data = new Uint8Array(total);
    let off = 0;
    for (const f of samples) {
      data.set(f, off);
      off += f.length;
    }
  }

  const palette = quantize(data, slots, {
    format: fmt,
    oneBitAlpha: transparent,
  });

  if (transparent && findTransparentIndex(palette) < 0) {
    // 补一个全透明色。RGB 归零：GIF 的透明索引只看索引本身，
    // 但某些解码器会把 RGB 当作预乘值显示，留黑色最安全。
    palette.push([0, 0, 0, 0]);
  }
  return palette;
}

/** 用 gifenc 编码：逐帧或全局调色板，可加 Oklab 抖动（导出给单测做透明回归） */
export async function encodeGifenc(
  frames: Uint8Array[],
  width: number,
  height: number,
  fps: number,
  maxColors: number,
  dither: boolean,
  transparent: boolean
): Promise<Uint8Array> {
  const mod = (await import('gifenc')) as unknown as Record<string, unknown>;
  // Node 直接 import 这个 CJS 包时，导出挂在 default 上（命名导出探测不到 minified 的赋值）；
  // 浏览器/Vite 里则是扁平命名导出。两种都认，否则单测和 SSR 路径会拿到 undefined。
  const gifenc = (
    typeof mod.GIFEncoder === 'function' ? mod : (mod.default as Record<string, unknown>)
  ) as unknown as {
    GIFEncoder: (o?: { auto?: boolean }) => {
      writeFrame: (i: Uint8Array, w: number, h: number, o: Record<string, unknown>) => void;
      finish: () => void;
      bytes: () => Uint8Array;
    };
    quantize: (rgba: Uint8Array, max: number, o?: Record<string, unknown>) => number[][];
    applyPalette: (rgba: Uint8Array, p: number[][], fmt?: string) => Uint8Array;
  };
  const { GIFEncoder, quantize, applyPalette } = gifenc;

  const delay = Math.round(1000 / fps);
  const gif = GIFEncoder();
  const fmt = transparent ? 'rgba4444' : 'rgb565';

  // 跨帧共享一份色板：体积稳定、颜色不随帧跳变。
  // 注意不能用「首帧」单独建板，见 buildPalette 注释。
  const palette = buildPalette(frames, maxColors, fmt, transparent, quantize);

  // 透明模式下色板里一定含全透明项（buildPalette 会补），
  // 只有它真的存在时才启用 GIF 透明索引，否则会把某个实色误标成透明
  const transparentIndex = transparent ? findTransparentIndex(palette) : -1;
  const useTransparency = transparentIndex >= 0;

  for (let i = 0; i < frames.length; i++) {
    let rgba = frames[i];
    if (useTransparency) {
      rgba = snapAlpha(rgba);
    }
    let indices: Uint8Array;
    if (dither) {
      indices = ditherToPalette(rgba, palette, width, height, useTransparency ? transparentIndex : -1);
    } else {
      indices = applyPalette(rgba, palette, fmt);
    }
    const opts: Record<string, unknown> = { palette, delay };
    if (useTransparency) {
      opts.transparent = true;
      opts.transparentIndex = transparentIndex;
    }
    gif.writeFrame(indices, width, height, opts);
  }
  gif.finish();
  return gif.bytes();
}

function snapAlpha(rgba: Uint8Array): Uint8Array {
  const out = new Uint8Array(rgba);
  for (let i = 3; i < out.length; i += 4) {
    out[i] = out[i] > 127 ? 255 : 0;
    // 全透明像素的 RGB 归一化为黑色，避免污染调色板
    if (out[i] === 0) {
      out[i - 3] = 0;
      out[i - 2] = 0;
      out[i - 1] = 0;
    }
  }
  return out;
}

/** 在调色板里找 alpha 为 0 的索引；没有则返回 -1（不启用透明） */
function findTransparentIndex(palette: number[][]): number {
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    if (p.length >= 4 && p[3] === 0) return i;
  }
  return -1;
}

/**
 * Oklab 空间的 Floyd–Steinberg 抖动，比 RGB 空间抖动更少偏色。
 *
 * `transparentIndex` 是透明槽在色板里的下标（不透明时为 -1）。
 * 早先这里写死「透明像素走索引 0」，只有在色板恰好把透明色排在第 0 位时才成立；
 * 跨帧建板后透明槽是补在**末尾**的，索引 0 是一个真实颜色，于是透明区被涂实、
 * 不透明区反而可能被抖到透明槽上打出洞。调用方必须把真实下标传进来。
 */
export function ditherToPalette(
  rgba: Uint8Array,
  palette: number[][],
  width: number,
  height: number,
  transparentIndex = -1
): Uint8Array {
  const n = width * height;
  const out = new Uint8Array(n);

  // 预计算调色板 Oklab
  const pal = palette.map((c) => rgbToOklab(c[0], c[1], c[2]));
  // 透明槽不能参与最近色搜索：它的 RGB 是 0，深色像素会被吸过去，变成一个个洞
  const candidates: number[] = [];
  for (let k = 0; k < pal.length; k++) {
    if (k !== transparentIndex && pal[k]) candidates.push(k);
  }
  const searchable = candidates.length ? candidates : pal.map((_, k) => k);

  // 浮点误差缓冲（Oklab 三通道）
  const errL = new Float32Array(n);
  const errA = new Float32Array(n);
  const errB = new Float32Array(n);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const pi = i * 4;

      if (transparentIndex >= 0 && rgba[pi + 3] < 128) {
        out[i] = transparentIndex;
        continue;
      }

      const L = rgbToOklab(rgba[pi], rgba[pi + 1], rgba[pi + 2]);
      const l = L[0] + errL[i];
      const a = L[1] + errA[i];
      const b = L[2] + errB[i];

      let best = searchable[0];
      let bestD = Infinity;
      for (const k of searchable) {
        const p = pal[k];
        const dl = l - p[0];
        const da = a - p[1];
        const db = b - p[2];
        const d = dl * dl * 1.0 + da * da * 1.3 + db * db * 1.3;
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      out[i] = best;

      const dp = pal[best];
      const eL = l - dp[0];
      const eA = a - dp[1];
      const eB = b - dp[2];

      // FS 扩散
      if (x + 1 < width) {
        errL[i + 1] += eL * 0.4375;
        errA[i + 1] += eA * 0.4375;
        errB[i + 1] += eB * 0.4375;
      }
      if (y + 1 < height) {
        if (x > 0) {
          errL[i + width - 1] += eL * 0.1875;
          errA[i + width - 1] += eA * 0.1875;
          errB[i + width - 1] += eB * 0.1875;
        }
        errL[i + width] += eL * 0.3125;
        errA[i + width] += eA * 0.3125;
        errB[i + width] += eB * 0.3125;
        if (x + 1 < width) {
          errL[i + width + 1] += eL * 0.0625;
          errA[i + width + 1] += eA * 0.0625;
          errB[i + width + 1] += eB * 0.0625;
        }
      }
    }
  }
  return out;
}

/**
 * 解码回像素，与原始帧比对，得到真实的色差报告。
 *
 * 关键点：不能按"帧序号"配对。gifski 会合并视觉相同的连续帧
 * （60 帧渲染常常只输出 50 帧），序号一旦错位，比对的就是两张
 * 完全不同的画面，ΔE 会飙到几十，报告毫无意义。
 * 所以这里按 GIF 每帧自己的时间戳重渲染基准画面再比对。
 */
export function measureQuality(
  bytes: Uint8Array,
  scene: Scene,
  assets: Map<string, Asset>,
  startTime = 0
): { report: ColorReport; frameColors: number[] } {
  const gif = decodeGif(bytes);
  const frameColors = gif.colorCounts;

  if (!gif.frames.length) {
    return {
      report: {
        uniqueColors: 0,
        meanDeltaE: 0,
        p95DeltaE: 0,
        worstDeltaE: 0,
        bandingScore: 0,
        comparedPixels: 0,
      },
      frameColors,
    };
  }

  const deltas: number[] = [];
  const uniqueAll = new Set<number>();
  let semiTransparentSkipped = 0;
  let alphaMismatch = 0;

  // 复用画布：按 GIF 帧时间戳重渲染基准画面
  const src = createCanvas(scene.width, scene.height);
  const out = createCanvas(gif.width, gif.height);
  const sceneScale = Math.min(gif.width / scene.width, gif.height / scene.height);
  const offX = (gif.width - scene.width * sceneScale) / 2;
  const offY = (gif.height - scene.height * sceneScale) / 2;

  // 采样帧数上限，控制质检开销
  const maxSamples = 8;
  const sampleIdx = new Set<number>();
  if (gif.frames.length <= maxSamples) {
    for (let k = 0; k < gif.frames.length; k++) sampleIdx.add(k);
  } else {
    for (let s = 0; s < maxSamples; s++) {
      sampleIdx.add(Math.round((s * (gif.frames.length - 1)) / (maxSamples - 1)));
    }
  }

  let accMs = 0;
  for (let k = 0; k < gif.frames.length; k++) {
    const decoded = gif.frames[k];
    const midMs = accMs + decoded.delayMs / 2;
    accMs += decoded.delayMs;
    if (!sampleIdx.has(k)) continue;

    const t = (startTime + midMs / 1000) % Math.max(0.001, scene.duration);
    drawScene(src.ctx, scene, { time: t, assets });
    out.ctx.setTransform(1, 0, 0, 1, 0, 0);
    out.ctx.clearRect(0, 0, gif.width, gif.height);
    out.ctx.imageSmoothingEnabled = true;
    out.ctx.imageSmoothingQuality = 'high';
    out.ctx.drawImage(src.canvas, offX, offY, scene.width * sceneScale, scene.height * sceneScale);

    const a = out.ctx.getImageData(0, 0, gif.width, gif.height).data;
    const b = decoded.rgba;

    // 采样像素（大图抽样，保持统计有效）
    const total = a.length / 4;
    const step = Math.max(1, Math.floor(total / 40000));

    for (let p = 0; p < total; p += step) {
      const i = p * 4;
      const aa = a[i + 3];
      const ba = b[i + 3];
      // 完全透明区域不参与色差统计
      if (aa < 8 && ba < 8) continue;

      // GIF 只有 1bit alpha，半透明边缘必然被二值化。
      // 这类像素的 RGB 值在视觉上被预乘到背景，色差无意义，单独剔除。
      if (aa >= 8 && aa <= 248) {
        semiTransparentSkipped++;
        continue;
      }
      if ((aa < 8) !== (ba < 8)) {
        alphaMismatch++;
        continue;
      }

      const key = (a[i] << 16) | (a[i + 1] << 8) | a[i + 2];
      if (uniqueAll.size < 200000) uniqueAll.add(key);

      const lab1 = rgbToLab(a[i], a[i + 1], a[i + 2]);
      const lab2 = rgbToLab(b[i], b[i + 1], b[i + 2]);
      deltas.push(deltaE2000(lab1, lab2));
    }
  }

  deltas.sort((x, y) => x - y);
  if (!deltas.length) {
    return {
      report: {
        uniqueColors: uniqueAll.size,
        meanDeltaE: 0,
        p95DeltaE: 0,
        worstDeltaE: 0,
        bandingScore: 0,
        comparedPixels: 0,
      },
      frameColors,
    };
  }
  const mean = deltas.reduce((s, v) => s + v, 0) / deltas.length;
  const p95 = deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] ?? 0;
  const worst = deltas[deltas.length - 1] ?? 0;

  void semiTransparentSkipped;
  void alphaMismatch;

  return {
    report: {
      uniqueColors: uniqueAll.size,
      meanDeltaE: mean,
      p95DeltaE: p95,
      worstDeltaE: worst,
      bandingScore: estimateBanding(deltas, mean),
      comparedPixels: deltas.length,
    },
    frameColors,
  };
}

/** 色带倾向：极端误差与平均误差的离散程度，越大越容易出现可见色带 */
function estimateBanding(sortedDeltas: number[], mean: number): number {
  if (!sortedDeltas.length) return 0;
  let variance = 0;
  for (const d of sortedDeltas) variance += (d - mean) * (d - mean);
  variance /= sortedDeltas.length;
  const sd = Math.sqrt(variance);
  return Math.min(100, (sd / Math.max(1, mean)) * 25);
}

/**
 * 编码一批已渲染好的帧，并做质检。体积自适应时会在同一批帧上反复调用。
 */
async function encodeRendered(
  frames: Uint8Array[],
  opts: {
    scene: Scene;
    assets: Map<string, Asset>;
    preset: EncoderPreset;
    quality: number;
    maxColors: number;
    dither: boolean;
    transparent: boolean;
    outWidth: number;
    outHeight: number;
    fps: number;
    startTime: number;
    onProgress?: ProgressFn;
    /** 保留帧数据（体积自适应时同一批帧要编多次） */
    preserveFrames?: boolean;
    signal?: AbortSignal;
  },
  warnings: string[]
): Promise<Omit<EncodeResult, 'encoderMs'> & { encoderMs: number }> {
  const t0 = performance.now();
  ensureLive(opts.signal);

  let bytes: Uint8Array;
  if (opts.preset === 'gifski') {
    try {
      bytes = await encodeGifski(
        frames,
        opts.outWidth,
        opts.outHeight,
        opts.fps,
        opts.quality,
        (p) => opts.onProgress?.('编码', p),
        opts.preserveFrames,
        opts.signal
      );
    } catch (e) {
      // gifski 超时不该让整次导出失败：退回纯 JS 编码器，
      // 慢一点但一定能出结果，总比让用户对着错误框重来强。
      if (!(e instanceof GifskiTimeoutError)) throw e;
      warnings.push(tr('高质量通道响应超时，已自动改用兼容编码器完成本次导出（画质略低）。'));
      opts.onProgress?.('编码', 0.05);
      ensureLive(opts.signal);

      // 零拷贝把帧转移给 Worker 后，超时并终止 Worker 会让这些 buffer 变成 detached，
      // 直接拿来编码会得到全黑帧。检测到这种情况就重新渲染一遍。
      const detached = frames.length === 0 || frames[0].byteLength === 0;
      const usable = detached
        ? renderFrames(
            opts.scene,
            opts.assets,
            opts.outWidth,
            opts.outHeight,
            opts.fps,
            Math.max(2, Math.round(opts.scene.duration * opts.fps)),
            undefined,
            opts.startTime,
            opts.signal
          ).frames
        : frames;

      bytes = await encodeGifenc(
        usable,
        opts.outWidth,
        opts.outHeight,
        opts.fps,
        opts.maxColors,
        opts.dither,
        opts.transparent
      );
      ensureLive(opts.signal);
    } finally {
      opts.onProgress?.('编码', 0.95);
    }
  } else {
    ensureLive(opts.signal);
    bytes = await encodeGifenc(
      frames,
      opts.outWidth,
      opts.outHeight,
      opts.fps,
      opts.preset === 'gifenc-small' ? Math.min(128, opts.maxColors) : opts.maxColors,
      opts.dither,
      opts.transparent
    );
    ensureLive(opts.signal);
    opts.onProgress?.('编码', 0.95);
  }

  ensureLive(opts.signal);
  opts.onProgress?.('质检', 0.9);
  const { report, frameColors } = measureQuality(bytes, opts.scene, opts.assets, opts.startTime);

  return {
    bytes,
    report,
    frameColors,
    usedBytes: bytes.length,
    encoderMs: performance.now() - t0,
    frames: frames.length,
    width: opts.outWidth,
    height: opts.outHeight,
    warnings,
  };
}

export async function encodeGif(opts: EncodeOptions): Promise<EncodeResult> {
  const t0 = performance.now();
  const frameCount = planFrameCount(opts.scene.duration, opts.fps);

  const budget = checkFrameBudget(opts.outWidth, opts.outHeight, frameCount);
  if (!budget.ok) throw new Error(budget.message);

  // 渲染与质检用同一尺寸，保证报告与实际文件一致
  const warnings: string[] = [];

  // 首帧封面：找到画面最完整的时刻作为循环起点，避免首帧空白
  opts.onProgress?.('选封面', 0);
  const startTime = pickCoverTime(opts.scene, opts.assets, opts.fps, opts.signal);
  if (startTime > 0.001) {
    warnings.push(
      tr('首帧原本是空白（入场动画从透明开始），已把循环起点移到 {0}s，', (startTime.toFixed(2))) +
        tr(`这样平台取首帧作封面时不会是一片白。`)
    );
  }

  opts.onProgress?.('渲染帧', 0);

  const { frames } = renderFrames(
    opts.scene,
    opts.assets,
    opts.outWidth,
    opts.outHeight,
    opts.fps,
    frameCount,
    (p) => opts.onProgress?.('渲染帧', p),
    startTime,
    opts.signal
  );
  ensureLive(opts.signal);

  const res = await encodeRendered(frames, { ...opts, startTime }, warnings);
  return { ...res, encoderMs: performance.now() - t0 };
}

/**
 * 体积上限搜索：平台对 GIF 有硬性大小限制（微信表情 500KB），
 * 自动在质量/色数/帧率之间二分，找到"刚好不超限且画质最好"的配置。
 *
 * 关键优化：帧只渲染一次。二分可能要编 5~7 次，如果每次都重新渲染
 * 全部帧 + 重挑封面，光渲染就要多花好几秒。所以这里先渲染好再反复编码，
 * 渲染质量随分辨率一变才重渲染。
 */
export async function encodeToTargetSize(
  opts: EncodeOptions,
  targetBytes: number,
  onProgress?: ProgressFn
): Promise<EncodeResult & { attempts: number; note: string }> {
  const MAX_ATTEMPTS = 7;
  // 体积自适应会编 2~7 轮。进度条每轮都从 0 重爬，看起来像卡死循环；
  // 把「第 N/7 轮」透给 UI，用户才知道它在推进而不是原地打转。
  let currentAttempt = 1;
  const report = (ph: string, p: number) =>
    onProgress?.(ph, p, { attempt: Math.max(1, currentAttempt), maxAttempts: MAX_ATTEMPTS });

  // 帧缓存：分辨率 + 帧率决定帧序列，变了才重渲染
  const frameCache = new Map<string, { frames: Uint8Array[]; startTime: number }>();

  const warnings: string[] = [];
  ensureLive(opts.signal);
  report('选封面', 0);
  const coverTime = pickCoverTime(opts.scene, opts.assets, opts.fps, opts.signal);
  if (coverTime > 0.001) {
    warnings.push(
      tr('首帧原本是空白（入场动画从透明开始），已把循环起点移到 {0}s，', (coverTime.toFixed(2))) +
        tr(`这样平台取首帧作封面时不会是一片白。`)
    );
  }

  const getFrames = (w: number, h: number, fps: number) => {
    ensureLive(opts.signal);
    const key = `${w}x${h}@${fps}`;
    const hit = frameCache.get(key);
    if (hit) return hit;

    const budget = checkFrameBudget(w, h, planFrameCount(opts.scene.duration, fps));
    if (!budget.ok) throw new Error(budget.message);

    report('渲染帧', 0);
    const { frames } = renderFrames(
      opts.scene,
      opts.assets,
      w,
      h,
      fps,
      planFrameCount(opts.scene.duration, fps),
      (p) => report('渲染帧', p),
      coverTime,
      opts.signal
    );
    ensureLive(opts.signal);
    const entry = { frames, startTime: coverTime };
    frameCache.set(key, entry);
    return entry;
  };

  const run = async (
    q: number,
    w: number,
    h: number,
    fps: number,
    preset: EncoderPreset,
    preserve: boolean
  ) => {
    const { frames, startTime } = getFrames(w, h, fps);
    return encodeRendered(
      frames,
      {
        scene: opts.scene,
        assets: opts.assets,
        preset,
        quality: q,
        maxColors: opts.maxColors,
        dither: opts.dither,
        transparent: opts.transparent,
        outWidth: w,
        outHeight: h,
        fps,
        startTime,
        onProgress: onProgress
          ? (ph, p) => onProgress(ph, p, { attempt: Math.max(1, currentAttempt), maxAttempts: MAX_ATTEMPTS })
          : undefined,
        preserveFrames: preserve,
        signal: opts.signal,
      },
      warnings
    );
  };

  /**
   * 帧要不要复制留用？
   * 第一次尝试走零拷贝（省一次整批拷贝的内存和时间），返回后帧缓存就作废了。
   * 只有在超限、确定还要再编一次时，才重新渲染并保留帧。
   * 大画布下帧数据能到 250MB，多复制一份很容易撑爆标签页。
   */
  let keepFrames = false;
  // completed attempts 计数；attempt() 在开跑前把轮次设成「已完成 + 1」
  let tries = 0;
  const attempt = async (
    q: number,
    w: number,
    h: number,
    fps: number,
    preset: EncoderPreset
  ) => {
    ensureLive(opts.signal);
    currentAttempt = tries + 1;
    const res = await run(q, w, h, fps, preset, keepFrames);
    tries++;
    if (!keepFrames) frameCache.clear();
    ensureLive(opts.signal);
    return res;
  };

  // note 只放"这次做了什么取舍"，warnings 已经单独渲染，不要重复拼进来
  const withWarnings = (res: EncodeResult, note: string, attempts: number) => ({
    ...res,
    attempts,
    note,
  });

  const kb = (targetBytes / 1024).toFixed(0);

  // 先试最高画质
  const best = await attempt(opts.quality, opts.outWidth, opts.outHeight, opts.fps, opts.preset);
  if (best.usedBytes <= targetBytes) {
    return withWarnings(best, tr('最高画质已满足 {0} KB 上限', (kb)), tries);
  }

  // 需要继续试 → 从这里开始保留帧，避免每次都重渲染
  keepFrames = true;

  // 用最快的编码器（gifenc，纯 JS）先探底：目标体积到底可不可达。
  // 不可达时就没必要在 gifski 上二分 5~7 轮——实测那会让用户干等 80 秒。
  const probe = await attempt(60, opts.outWidth, opts.outHeight, opts.fps, 'gifenc-small');

  if (probe.usedBytes <= targetBytes) {
    // 可达：在 gifski 上二分质量，取体积内的最高画质
    let lo = 10;
    let hi = opts.quality;
    let bestFit: EncodeResult | null = null;

    const floorRes = await attempt(10, opts.outWidth, opts.outHeight, opts.fps, opts.preset);
    if (floorRes.usedBytes <= targetBytes) {
      bestFit = floorRes;
    } else {
      lo = 0; // gifski 最低画质都超限，只能用 gifenc 的探底结果
    }

    while (hi - lo > 2 && tries < MAX_ATTEMPTS) {
      const mid = Math.round((lo + hi) / 2);
      const res = await attempt(mid, opts.outWidth, opts.outHeight, opts.fps, opts.preset);
      if (res.usedBytes <= targetBytes) {
        bestFit = res;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    if (bestFit) {
      return withWarnings(
        bestFit,
        tr('质量自动适配：已在 {0} KB 内取到最优画质（质量 {1}）', (kb), (lo)),
        tries
      );
    }
    return withWarnings(probe, tr('已切换为小体积编码器并满足 {0} KB 上限', (kb)), tries);
  }

  // 不可达：降帧率是唯一还剩的杠杆
  let smallest = probe.usedBytes <= best.usedBytes ? probe : best;
  for (const fps of [
    Math.max(4, Math.round(opts.fps * 0.7)),
    Math.max(4, Math.round(opts.fps * 0.5)),
  ]) {
    ensureLive(opts.signal);
    const res = await attempt(50, opts.outWidth, opts.outHeight, fps, opts.preset);
    if (res.usedBytes <= targetBytes) {
      return withWarnings(res, tr('已把帧率降到 {0} fps 以满足 {1} KB 上限', (fps), (kb)), tries);
    }
    if (res.usedBytes < smallest.usedBytes) smallest = res;
  }

  // 全都压不动：把最小的一次交给用户，并说清是哪里不够
  return withWarnings(
    smallest,
    tr('这个尺寸下 {0} KB 确实压不进去（最小约 {1} KB）。', (kb), ((smallest.usedBytes / 1024).toFixed(0))) +
      tr(`建议把输出尺寸改小，或缩短动画时长。`),
    tries
  );
}