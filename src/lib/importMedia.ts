/**
 * 视频与「图片文件夹」导入。
 *
 * GIF 走 gifImport.ts（解码每一帧的真实延迟）；
 * 这里处理另外两种来源，最终都归一成 GifFrames（ImageData 序列 + 每帧时长），
 * 挂到同一个 sequence 图层上，时间轴与导出管线不需要区分来源。
 */

import type { FrameSequence } from './types';
import { IMPORT_FRAME_BUDGET, maxImportFrames } from './presets';
import { tr } from './i18n';

export interface ImportOptions {
  /** 目标采样帧率（视频用），默认 12 */
  fps?: number;
  /** 只取前 N 秒，0 表示整段 */
  maxSeconds?: number;
  /** 序列帧的最长边上限，超过则等比缩小，控制内存 */
  maxDim?: number;
  onProgress?: (done: number, total: number) => void;
}

const HARD_FRAME_CAP = 240;

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error(tr('无法创建画布'));
  return { c, ctx };
}

/** 统一把一帧绘制到 target 尺寸的画布，居中留白，再读回 ImageData */
function fitFrame(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sw: number,
  sh: number,
  tw: number,
  th: number
): ImageData {
  ctx.clearRect(0, 0, tw, th);
  const scale = Math.min(tw / sw, th / sh);
  const w = sw * scale;
  const h = sh * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (tw - w) / 2, (th - h) / 2, w, h);
  return ctx.getImageData(0, 0, tw, th);
}

/**
 * 跳到指定时间点，并确保拿到的是「这一帧已经解码并合成」的画面。
 *
 * 只等 seeked 是不够的：Chrome 在 seeked 之后仍可能返回上一帧或空帧，
 * 抽帧结果就是零星几张透明帧。这里再等一次视频帧回调（有就等，没有就退化成两次 rAF）。
 */
async function seekTo(video: HTMLVideoElement, t: number): Promise<void> {
  if (Math.abs(video.currentTime - t) < 1e-3 && video.readyState >= 2) return;
  const p = waitEvent(video, 'seeked', 8000);
  video.currentTime = t;
  await p;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    // 视频在暂停状态下不一定触发帧回调，用短超时兜底，避免整段导入被拖慢
    const timer = window.setTimeout(finish, 150);
    const rvfc = (video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    }).requestVideoFrameCallback;
    if (typeof rvfc === 'function') {
      rvfc.call(video, () => {
        window.clearTimeout(timer);
        finish();
      });
    } else {
      requestAnimationFrame(() => requestAnimationFrame(finish));
    }
  });
}

/**
 * 目标尺寸：不超过 maxDim，且「实际要保留的帧数」能装进导入预算。
 *
 * 早先这里无条件按 240 帧（HARD_FRAME_CAP）来算，于是只导入 2 张图、
 * 或 3 秒短视频时也被压到 418px —— 用户明明有 1024 的素材，却被无谓降清。
 * 现在按调用方真正需要的帧数算：帧少就少缩，帧多才继续缩。
 */
function planSize(w: number, h: number, maxDim: number, wantedFrames: number): { w: number; h: number } {
  let scale = Math.min(1, maxDim / Math.max(w, h));
  let tw = Math.round(w * scale);
  let th = Math.round(h * scale);

  // 需要的帧数本身也不该超过硬上限
  const need = Math.max(1, Math.min(HARD_FRAME_CAP, Math.round(wantedFrames) || 1));
  const cap = maxImportFrames(tw, th);
  if (cap < need) {
    // 尺寸太大，装不下这么多帧：按面积开方继续缩
    const maxArea = IMPORT_FRAME_BUDGET / (need * 4);
    const targetScale = Math.sqrt(maxArea / Math.max(1, w * h));
    scale = Math.min(scale, targetScale);
    tw = Math.max(16, Math.round(w * scale));
    th = Math.max(16, Math.round(h * scale));
  }
  return { w: tw, h: th };
}

/* ------------------------------------------------------------------ */
/* 视频                                                                */
/* ------------------------------------------------------------------ */

function waitEvent(el: HTMLElement, name: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => {
      cleanup();
      reject(new Error(tr('等待 {0} 超时', (name))));
    }, timeoutMs);
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error(tr('视频解码失败，可能是浏览器不支持的编码格式')));
    };
    function cleanup() {
      window.clearTimeout(t);
      el.removeEventListener(name, onOk);
      el.removeEventListener('error', onErr);
    }
    el.addEventListener(name, onOk, { once: true });
    el.addEventListener('error', onErr, { once: true });
  });
}

/**
 * 从视频里按固定帧率抽帧。
 *
 * 做法是「静音播放 + 逐帧回调采帧」：
 * 先估算「第 i 帧应落在哪个时间点」，播放到点就抓一帧。
 *
 * 为什么不用 seek：实测 Chrome 在 seeked 之后仍会返回上一帧或尚未解码的空帧，
 * 抽出来的序列会零星混进透明帧，而且 seek 次数多了还会退化成黑帧。
 * 播放路径上的 requestVideoFrameCallback 给的是「这一帧已经合成好」的画面，
 * 时间戳也是真实的 mediaTime，不会错位。
 * 播放是静音且不插入 DOM 的，代价是导入耗时约等于视频时长（最多取前 10 秒）。
 */
export async function videoToFrames(file: File, opts: ImportOptions = {}): Promise<FrameSequence> {
  const fps = Math.max(2, Math.min(30, opts.fps ?? 12));
  const maxDim = opts.maxDim ?? 720;

  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await waitEvent(video, 'loadedmetadata', 15000);
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) throw new Error(tr('无法读取视频尺寸'));

    // 部分浏览器不解 metadata 里的 duration，需要显式 seek 一下
    let duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      video.currentTime = 1e6;
      await waitEvent(video, 'seeked', 8000);
      duration = video.duration;
      video.currentTime = 0;
      await waitEvent(video, 'seeked', 8000);
    }
    if (!Number.isFinite(duration) || duration <= 0) throw new Error(tr('无法读取视频时长'));

    const seconds = opts.maxSeconds && opts.maxSeconds > 0 ? Math.min(duration, opts.maxSeconds) : duration;
    // 先按目标帧率算出想要多少帧，再据此定尺寸：帧少不必为了「装得下 240 帧」而白白降清
    const wanted = Math.max(2, Math.round(seconds * fps));
    const { w: tw, h: th } = planSize(vw, vh, maxDim, wanted);
    // 目标尺寸固定，画布只创建一次；每帧复用它，避免几十次 createElement
    const { ctx } = canvasOf(tw, th);

    const budget = Math.min(HARD_FRAME_CAP, maxImportFrames(tw, th));
    const total = Math.min(wanted, budget);
    const step = seconds / total;
    // 每帧占的时长按「实际抽帧间隔」算，而不是 1000/fps。
    // 帧数被预算压缩时（10 秒视频只要 80 帧），按 fps 算会让整段素材变快，
    // 导入后播放时长比原视频短一截。正常情况 step≈1/fps，两者一致。
    const frameDelayMs = Math.round(step * 1000);

    const frames: ImageData[] = [];
    const delays: number[] = [];

    // 第 i 帧的目标时间取区间中点，避免首尾黑场
    const targetAt = (i: number) => Math.min(seconds - 0.001, (i + 0.5) * step);

    const rvfc = (
      video as HTMLVideoElement & {
        requestVideoFrameCallback?: (
          cb: (now: number, meta: { mediaTime: number }) => void
        ) => number;
        cancelVideoFrameCallback?: (id: number) => void;
      }
    ).requestVideoFrameCallback;

    if (typeof rvfc === 'function') {
      video.currentTime = 0;
      await waitEvent(video, 'seeked', 8000);

      await new Promise<void>((resolve, reject) => {
        let next = 0;
        let settled = false;
        const done = (err?: Error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guard);
          video.pause();
          if (err) reject(err);
          else resolve();
        };

        // 抽帧期间任何一次视频错误都要显式失败，否则会让用户对着进度条干等
        const guard = window.setTimeout(
          () => done(new Error(tr('视频解码超时，请缩短截取时长或换一个编码格式'))),
          Math.max(20000, seconds * 4000)
        );

        const onFrame = (_now: number, meta: { mediaTime: number }) => {
          if (settled) return;
          // 一次渲染循环里可能跨过多个目标时间点，逐个补齐
          while (next < total && meta.mediaTime >= targetAt(next)) {
            frames.push(fitFrame(ctx, video, vw, vh, tw, th));
            delays.push(frameDelayMs);
            opts.onProgress?.(frames.length, total);
            next++;
          }
          if (next >= total) return done();
          if (meta.mediaTime >= seconds) {
            // 视频提前结束，剩下的帧用最后一帧补齐，避免播放器把尾巴截掉
            while (next < total) {
              frames.push(fitFrame(ctx, video, vw, vh, tw, th));
              delays.push(frameDelayMs);
              next++;
            }
            opts.onProgress?.(total, total);
            return done();
          }
          requestFrame();
        };

        const requestFrame = () => {
          if (settled) return;
          if (typeof rvfc === 'function') rvfc.call(video, onFrame);
          else requestAnimationFrame(() => onFrame(0, { mediaTime: video.currentTime }));
        };

        video.addEventListener('error', () => done(new Error(tr('视频解码失败'))), { once: true });
        video
          .play()
          .then(requestFrame)
          .catch(() => {
            // 自动播放被拒时退回逐帧 seek，保证仍然能出结果
            done();
          });
      });

      if (frames.length >= 2) {
        return { width: tw, height: th, frames, delays, totalMs: delays.reduce((a, b) => a + b, 0) };
      }
      // 播放路径没拿到足够帧，退回 seek 方案
      frames.length = 0;
      delays.length = 0;
    }

    for (let i = 0; i < total; i++) {
      await seekTo(video, targetAt(i));
      frames.push(fitFrame(ctx, video, vw, vh, tw, th));
      delays.push(frameDelayMs);
      opts.onProgress?.(i + 1, total);
    }

    return { width: tw, height: th, frames, delays, totalMs: delays.reduce((a, b) => a + b, 0) };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** 读取视频元信息，用于导入面板预览 */
export async function probeVideo(file: File): Promise<{
  duration: number;
  width: number;
  height: number;
}> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.preload = 'metadata';
  try {
    await waitEvent(video, 'loadedmetadata', 12000);
    return {
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      width: video.videoWidth,
      height: video.videoHeight,
    };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/* ------------------------------------------------------------------ */
/* 图片文件夹 / 多图序列                                                */
/* ------------------------------------------------------------------ */

const IMAGE_EXT = /\.(png|jpe?g|webp|avif|bmp)$/i;

export function isImageFile(f: File): boolean {
  return IMAGE_EXT.test(f.name) || (f.type.startsWith('image/') && f.type !== 'image/gif');
}

export function isVideoFile(f: File): boolean {
  return f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(f.name);
}

/**
 * 按文件名自然排序：frame_2.png 排在 frame_10.png 前面。
 * 用 Intl.Collator 的 numeric 选项，比手写补零更稳。
 */
const collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' });

export function sortByName(files: File[]): File[] {
  return [...files].sort((a, b) => collator.compare(a.name, b.name));
}

export interface FrameSetMeta {
  frameCount: number;
  width: number;
  height: number;
  /** 被跳过的帧数（超出预算时按间隔抽稀） */
  skipped: number;
}

export interface FrameSetResult extends FrameSequence, FrameSetMeta {}

/**
 * 把一组图片按顺序压成一帧序列。
 *
 * 尺寸取「第一张图」作为基准，其余等比居中放进同一画布——
 * 序列帧素材经常尺寸不完全一致，直接铺会错位。
 */
export async function imagesToFrames(
  files: File[],
  opts: ImportOptions = {}
): Promise<FrameSetResult> {
  const list = sortByName(files.filter(isImageFile));
  if (list.length === 0) throw new Error(tr('文件夹里没有可用的图片'));
  if (list.length < 2) throw new Error(tr('至少需要 2 张图片才能组成序列帧'));

  const first = await createImageBitmap(list[0]);
  const maxDim = opts.maxDim ?? 1024;
  // 文件数就是期望帧数：先按它算尺寸，只导入 2 张时不必压到 418px
  const { w: tw, h: th } = planSize(first.width, first.height, maxDim, list.length);
  first.close();
  const { ctx } = canvasOf(tw, th);

  const budget = Math.min(HARD_FRAME_CAP, maxImportFrames(tw, th));
  const step = Math.max(1, Math.ceil(list.length / budget));
  const picked = list.filter((_, i) => i % step === 0);
  const skipped = list.length - picked.length;

  const frames: ImageData[] = [];
  const delays: number[] = [];
  const per = 1000 / (opts.fps ?? 12);
  for (let i = 0; i < picked.length; i++) {
    const bmp = await createImageBitmap(picked[i]);
    frames.push(fitFrame(ctx, bmp, bmp.width, bmp.height, tw, th));
    bmp.close();
    // 抽稀时每保留一帧要覆盖被丢掉的那几帧，否则整段素材会变短变快：
    // 200 张 12fps（原 16.7s）按预算抽到 67 帧，仍按 83ms 算就只剩 5.6s。
    delays.push(Math.round(per * step));
    opts.onProgress?.(i + 1, picked.length);
  }

  // 抽稀后统一延时，保证总时长与「按原序列播放」一致
  const totalMs = delays.reduce((a, b) => a + b, 0);
  return { width: tw, height: th, frames, delays, totalMs, frameCount: frames.length, skipped };
}

