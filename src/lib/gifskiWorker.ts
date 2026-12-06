/// <reference lib="webworker" />
/**
 * gifski 编码 Worker。
 *
 * gifski-wasm 的多线程版本（wasm-bindgen-rayon）只在 Worker 里初始化线程池，
 * 主线程直接调用会静默退化单线程。这里把编码放到 Worker，并在 Worker 内
 * 用 `gifski-wasm/multi-thread` 自动按 CPU 核数并行。
 */
import encode from 'gifski-wasm/multi-thread';

interface Request {
  id: number;
  frames: ArrayBuffer[];
  width: number;
  height: number;
  fps: number;
  quality: number;
}

self.onmessage = async (e: MessageEvent<Request>) => {
  const { id, frames, width, height, fps, quality } = e.data;
  try {
    const out = await encode({
      frames: frames.map((b) => new Uint8Array(b)),
      width,
      height,
      fps,
      quality,
      // 显式指定尺寸，阻止 gifski_lite 自作主张降采样
      resizeWidth: width,
      resizeHeight: height,
    });
    const bytes = out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    self.postMessage({ id, ok: true, bytes: buf }, { transfer: [buf] } as StructuredSerializeOptions);
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
