import { decodeGif } from './gifDecode';
import type { FrameSequence } from './types';
import { tr } from './i18n';

export type GifFrames = FrameSequence;

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error(tr('无法创建画布'));
  return { c, ctx };
}

/**
 * 解码 GIF 字节为 RGBA ImageData 序列。
 * 保留完整 alpha（不强制二值化），用于在导出时重新做高质量量化。
 */
export async function gifBytesToFrames(bytes: Uint8Array): Promise<GifFrames> {
  const gif = decodeGif(bytes);
  if (!gif.frames.length) throw new Error(tr('该 GIF 没有可用的帧'));

  const { c, ctx } = canvasOf(gif.width, gif.height);
  const frames: ImageData[] = [];
  const delays: number[] = [];
  let total = 0;

  for (const f of gif.frames) {
    const img = new ImageData(new Uint8ClampedArray(f.rgba), gif.width, gif.height);
    ctx.putImageData(img, 0, 0);
    frames.push(ctx.getImageData(0, 0, gif.width, gif.height));
    const d = Math.max(20, f.delayMs || 100);
    delays.push(d);
    total += d;
  }

  void c;
  return { width: gif.width, height: gif.height, frames, delays, totalMs: total };
}

/** 用 ImageDecoder 解码 GIF（更快，且对异常 GIF 更宽容）；失败则回退自行解码 */
export async function decodeGifSmart(file: File): Promise<GifFrames> {
  if (typeof ImageDecoder !== 'undefined') {
    try {
      return await decodeWithImageDecoder(file);
    } catch {
      // 落回自实现
    }
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return gifBytesToFrames(bytes);
}

async function decodeWithImageDecoder(file: File): Promise<GifFrames> {
  const data = await file.arrayBuffer();
  const dec = new ImageDecoder({ data, type: 'image/gif' });
  await dec.completed;
  const track = dec.tracks.selectedTrack;
  if (!track) throw new Error(tr('无法读取 GIF 轨道'));
  const count = track.frameCount;
  if (!count) throw new Error(tr('GIF 帧数为 0'));

  const frames: ImageData[] = [];
  const delays: number[] = [];
  let total = 0;

  try {
    // 先用第一帧确定尺寸，后续帧复用同一张画布，避免几十次 createElement
    const first = await dec.decode({ frameIndex: 0 });
    const w = first.image.displayWidth;
    const h = first.image.displayHeight;
    if (!w || !h) throw new Error(tr('GIF 尺寸无效'));
    const { ctx } = canvasOf(w, h);

    const take = (image: VideoFrame) => {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(image as unknown as CanvasImageSource, 0, 0, w, h);
      frames.push(ctx.getImageData(0, 0, w, h));
      const dur = Number(image.duration) / 1000;
      const d = Math.max(20, Math.round(dur) || 100);
      delays.push(d);
      total += d;
    };

    take(first.image);
    first.image.close();

    for (let i = 1; i < count; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      take(image);
      image.close();
    }

    return { width: w, height: h, frames, delays, totalMs: total };
  } finally {
    dec.close();
  }
}