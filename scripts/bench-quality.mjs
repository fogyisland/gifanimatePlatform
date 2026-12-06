import { readFile } from 'node:fs/promises';
import { encode, init } from 'gifski-wasm';
import { decodeGif } from '../src/lib/gifDecode.ts';
import { rgbToLab, deltaE2000 } from '../src/lib/color.ts';

const wasmPath = new URL('../node_modules/gifski-wasm/pkg/gifski_wasm_bg.wasm', import.meta.url);
await init(await WebAssembly.compile(await readFile(wasmPath)));

// 典型界面场景：渐变背景 + 大字 + 柔和光晕（GIF 最容易暴露问题的组合）
const W = 540, H = 720, N = 60;
function mk(f) {
  const px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const u = x / W, v = y / H;
      // 暖色渐变
      let r = 255 - 40 * v, g = 243 - 30 * v, b = 230 - 45 * v;
      // 中部橙色色块
      const bandTop = 0.27 * H, bandBot = 0.73 * H;
      if (y > bandTop && y < bandBot) {
        r = 255; g = 138 + 10 * Math.sin(f * 0.3 + u * 3); b = 92;
      }
      // 柔和光晕（径向）
      const dx = (x - W * 0.5) / (W * 0.45), dy = (y - H * 0.5) / (H * 0.45);
      const d2 = dx * dx + dy * dy;
      if (d2 < 1) {
        const glow = (1 - d2) * 22;
        r = Math.min(255, r + glow);
        g = Math.min(255, g + glow * 0.8);
        b = Math.min(255, b + glow * 0.5);
      }
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    }
  }
  return px;
}
const frames = Array.from({ length: N }, (_, f) => mk(f));

function score(src, dec) {
  let sum = 0, n = 0, worst = 0;
  const step = Math.max(1, Math.floor((W * H) / 40000));
  for (let p = 0; p < W * H; p += step) {
    const i = p * 4;
    const d = deltaE2000(
      rgbToLab(src[i], src[i + 1], src[i + 2]),
      rgbToLab(dec[i], dec[i + 1], dec[i + 2])
    );
    sum += d; n++; worst = Math.max(worst, d);
  }
  return { mean: sum / n, worst };
}

for (const q of [95, 90, 85, 80, 70, 60]) {
  const t0 = performance.now();
  const out = await encode({ frames, width: W, height: H, fps: 20, quality: q, resizeWidth: W, resizeHeight: H });
  const ms = performance.now() - t0;
  const g = decodeGif(out);
  const s = score(frames[0], g.frames[0].rgba);
  console.log(
    `q${String(q).padEnd(3)} ${(ms / 1000).toFixed(1).padStart(5)}s ${(out.length / 1024).toFixed(0).padStart(4)}KB  ` +
    `ΔE平均 ${s.mean.toFixed(3)}  最差 ${s.worst.toFixed(1)}`
  );
}
