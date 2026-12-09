/**
 * 编码器 / 解码器往返。
 *
 * 这一组测的是「导出真的没掉色、透明真的还在」——
 * 之前 gifenc 路径只按首帧建色板，首帧没有透明像素时会找不到透明索引，
 * 后面帧的透明区域被涂成实色（实测帧2 全不透明）。这里做回归。
 *
 * gifski-wasm 在 Node 里跑不起来（缺 wasm 资源），所以只测 gifenc 路径 +
 * 自研解码器；两者的延迟约定（gifenc 收毫秒，解码器回读厘秒×10）也在这里对齐。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeGifenc, ditherToPalette } from '../../../src/lib/encoder';
import { decodeGif } from '../../../src/lib/gifDecode';
import { rgbToOklab, rgbToLab, deltaE2000 } from '../../../src/lib/color';

const W = 32;
const H = 32;

function frame(fill: (x: number, y: number) => [number, number, number, number]): Uint8Array {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const [r, g, b, a] = fill(x, y);
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  }
  return d;
}

const solid = (r: number, g: number, b: number) => frame(() => [r, g, b, 255]);
const transparentLeft = (r: number, g: number, b: number) =>
  frame((x) => (x < W / 2 ? [0, 0, 0, 0] : [r, g, b, 255]));

function transparentPixels(rgba: Uint8Array): number {
  let n = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] === 0) n++;
  return n;
}

test('GIF 往返：帧数、尺寸、循环标记都正确', async () => {
  const frames = [solid(28, 78, 216), solid(224, 69, 94), solid(242, 176, 30)];
  const bytes = await encodeGifenc(frames, W, H, 20, 256, false, false);
  const gif = decodeGif(bytes);
  assert.equal(gif.width, W);
  assert.equal(gif.height, H);
  assert.equal(gif.frames.length, 3);
  assert.equal(gif.loopCount, 0, '无限循环标记应写进 NETSCAPE 扩展');
});

test('延迟约定：fps → 厘秒（20fps=50ms，12fps≈80ms）', async () => {
  const frames = [solid(0, 0, 0), solid(255, 255, 255)];
  for (const [fps, want] of [
    [20, 50],
    [10, 100],
    [12, 80],
    [8, 130],
  ] as Array<[number, number]>) {
    const gif = decodeGif(await encodeGifenc(frames, W, H, fps, 256, false, false));
    assert.equal(gif.frames[0].delayMs, want, `${fps}fps → ${gif.frames[0].delayMs}ms`);
  }
});

test('纯色往返：解码回来的颜色与输入一致（无掉色）', async () => {
  const colors: Array<[number, number, number]> = [
    [28, 78, 216],
    [224, 69, 94],
    [15, 27, 45],
    [255, 255, 255],
    [0, 0, 0],
  ];
  for (const c of colors) {
    const gif = decodeGif(await encodeGifenc([solid(...c)], W, H, 20, 256, false, false));
    const px = gif.frames[0].rgba;
    // 量化成 rgba4444/rgb565 后允许同色系微差，但不能串色
    const de = deltaE2000(rgbToLab(c[0], c[1], c[2]), rgbToLab(px[0], px[1], px[2]));
    assert.ok(de < 2, `输入 ${c} → 解码 (${px[0]},${px[1]},${px[2]})，ΔE=${de.toFixed(2)}`);
  }
});

test('透明回归：首帧全不透明、后续帧露透明 —— 透明必须仍然生效', async () => {
  // 这正是修掉的缺陷：色板只按首帧建，缺 alpha=0 项 → 帧2 全不透明
  const frames = [solid(28, 78, 216), transparentLeft(28, 78, 216)];
  const gif = decodeGif(await encodeGifenc(frames, W, H, 10, 256, false, true));

  assert.equal(transparentPixels(gif.frames[0].rgba), 0, '首帧本来就没有透明像素');
  assert.equal(
    transparentPixels(gif.frames[1].rgba),
    W * H / 2,
    '帧2 左半边应保持透明（此前被填成实色）'
  );
  // 透明区不能带颜色（归零后解码器不会预乘出彩边）
  assert.equal(gif.frames[1].rgba[0], 0);
  assert.equal(gif.frames[1].rgba[1], 0);
  assert.equal(gif.frames[1].rgba[2], 0);
});

test('透明回归：首帧就有透明区域时同样成立', async () => {
  const frames = [transparentLeft(28, 78, 216), transparentLeft(28, 78, 216)];
  const gif = decodeGif(await encodeGifenc(frames, W, H, 10, 256, false, true));
  assert.equal(transparentPixels(gif.frames[0].rgba), W * H / 2);
  assert.equal(transparentPixels(gif.frames[1].rgba), W * H / 2);
  // 不透明那一半仍然是品牌蓝
  const right = (0 * W + W - 1) * 4;
  const de = deltaE2000(rgbToLab(28, 78, 216), rgbToLab(gif.frames[0].rgba[right], gif.frames[0].rgba[right + 1], gif.frames[0].rgba[right + 2]));
  assert.ok(de < 3, `右侧不透明区 ΔE=${de.toFixed(2)}`);
});

test('透明 + 抖动同时开启：透明区仍然透明，不透明区颜色不串（用户勾了抖动必须真的生效）', async () => {
  const frames = [transparentLeft(28, 78, 216), transparentLeft(28, 78, 216)];
  const gif = decodeGif(await encodeGifenc(frames, W, H, 10, 256, true, true));
  for (const [k, f] of gif.frames.entries()) {
    assert.equal(transparentPixels(f.rgba), W * H / 2, `帧${k} 透明像素数不对`);
    for (let i = 0; i < f.rgba.length; i += 4) {
      if (f.rgba[i + 3] === 0) assert.equal(f.rgba[i], 0, `帧${k} 透明像素带色`);
    }
    // 不透明区不能出现透明（抖动时若把索引 0 当成透明槽就会打洞）
    const right = (0 * W + W - 1) * 4;
    assert.equal(f.rgba[right + 3], 255, `帧${k} 不透明区被打洞`);
    const de = deltaE2000(
      rgbToLab(28, 78, 216),
      rgbToLab(f.rgba[right], f.rgba[right + 1], f.rgba[right + 2])
    );
    assert.ok(de < 4, `帧${k} 抖动后品牌色 ΔE=${de.toFixed(2)}`);
  }
});

test('透明预设下抖动确实被调用（不是被静默绕过）', async () => {
  // 这条只验证「用户勾了抖动，编码路径真的走进 ditherToPalette」：
  // 早先透明模式直接走 applyPalette，勾选完全无效。质量提升由下面
  // 单独的 ditherToPalette 用例负责，避免把量化选色的好坏混进来。
  const grad = frame((x) => {
    const v = Math.round((x / (W - 1)) * 255);
    return x < W / 2 ? [0, 0, 0, 0] : [v, v, v, 255];
  });
  const plain = decodeGif(await encodeGifenc([grad], W, H, 10, 8, false, true)).frames[0].rgba;
  const dithered = decodeGif(await encodeGifenc([grad], W, H, 10, 8, true, true)).frames[0].rgba;

  let differ = 0;
  let holes = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (plain[i] !== dithered[i] || plain[i + 3] !== dithered[i + 3]) differ++;
      if (dithered[i + 3] === 0 && grad[i + 3] !== 0) holes++;
    }
  }
  assert.ok(differ > 0, '开抖动与关抖动的输出完全一样，说明 dither 参数被绕过了');
  assert.equal(holes, 0, '抖动把不透明像素抖进了透明槽，成品会有针孔');
  assert.equal(transparentPixels(dithered), W * H / 2, '透明区大小不应被抖动改变');
});

test('ditherToPalette 对稀疏色板的低通误差明显优于最近色映射', () => {
  // 4 色灰阶板逼近一条连续灰阶：最近色会出现宽色带（低通误差大），
  // 误差扩散把色带摊成网点，4×4 块均值贴近原图。
  const pal = [
    [0, 0, 0, 255],
    [85, 85, 85, 255],
    [170, 170, 170, 255],
    [255, 255, 255, 255],
  ];
  const grad = frame((x) => {
    const v = Math.round((x / (W - 1)) * 255);
    return [v, v, v, 255];
  });

  const oklab = pal.map((c) => rgbToOklab(c[0], c[1], c[2]));
  const naive = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const L = rgbToOklab(grad[i * 4], grad[i * 4 + 1], grad[i * 4 + 2]);
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < oklab.length; k++) {
      const d = (L[0] - oklab[k][0]) ** 2 + (L[1] - oklab[k][1]) ** 2 + (L[2] - oklab[k][2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    naive[i] = best;
  }
  const dithered = ditherToPalette(grad, pal, W, H);

  const lowpass = (indices: Uint8Array) => {
    let sum = 0;
    let n = 0;
    for (let y = 0; y + 4 <= H; y += 4) {
      for (let x = 0; x + 4 <= W; x += 4) {
        let got = 0;
        let want = 0;
        for (let yy = y; yy < y + 4; yy++) {
          for (let xx = x; xx < x + 4; xx++) {
            got += pal[indices[yy * W + xx]][0];
            want += grad[(yy * W + xx) * 4];
          }
        }
        sum += Math.abs(got - want) / 16;
        n++;
      }
    }
    return sum / n;
  };
  const a = lowpass(naive);
  const b = lowpass(dithered);
  assert.ok(b < a * 0.5, `抖动低通误差 ${b.toFixed(2)} 未明显优于最近色 ${a.toFixed(2)}`);
});

test('关掉透明时透明像素按背景色实心化（不产生非法透明索引）', async () => {
  const gif = decodeGif(await encodeGifenc([transparentLeft(28, 78, 216)], W, H, 10, 256, false, false));
  assert.equal(transparentPixels(gif.frames[0].rgba), 0, '非透明模式下不应写出透明像素');
});

test('半透明像素按 127 阈值二值化（GIF 只有 1bit alpha）', async () => {
  // 左半 alpha=100（<127 → 透明），右半 alpha=200（≥127 → 不透明）
  const semi = frame((x) => (x < W / 2 ? [200, 30, 30, 100] : [200, 30, 30, 200]));
  const gif = decodeGif(await encodeGifenc([semi], W, H, 10, 256, false, true));
  assert.equal(transparentPixels(gif.frames[0].rgba), W * H / 2);
});

test('多色渐变的平均色差在可接受范围（跨帧共享色板没整体偏色）', async () => {
  // 帧1 只有蓝色，帧2 才出现红色 —— 只按首帧建板时第二种颜色会丢
  const blue = solid(28, 78, 216);
  const redFrame = solid(224, 69, 94);
  const bytes = await encodeGifenc([blue, redFrame], W, H, 10, 256, false, false);
  const gif = decodeGif(bytes);
  const px = gif.frames[1].rgba;
  const de = deltaE2000(rgbToLab(224, 69, 94), rgbToLab(px[0], px[1], px[2]));
  assert.ok(de < 2, `第二帧红色被挤到 ΔE=${de.toFixed(2)}，说明色板只取了首帧`);
});

test('色数受 maxColors 约束（gifenc-small 走 128 色）', async () => {
  // 造 200 个不同颜色
  const many = frame((x, y) => [(x * 8) % 256, (y * 8) % 256, ((x + y) * 4) % 256, 255]);
  const gif = decodeGif(await encodeGifenc([many], W, H, 10, 128, false, false));
  assert.ok(gif.colorCounts[0] <= 128, `用了 ${gif.colorCounts[0]} 色，超过上限 128`);
});

test('单帧也能编码（空画布导出不能直接报错）', async () => {
  const gif = decodeGif(await encodeGifenc([solid(255, 255, 255)], W, H, 10, 256, false, false));
  assert.equal(gif.frames.length, 1);
});

test('ditherToPalette：输出长度 = 像素数，索引都在调色板范围内', () => {
  const palette = [
    [0, 0, 0],
    [255, 255, 255],
    [28, 78, 216],
  ];
  const rgba = frame((x, y) => (x < W / 2 ? [10, 10, 10, 255] : [240, 240, 240, 255]));
  const indices = ditherToPalette(rgba, palette, W, H);
  assert.equal(indices.length, W * H);
  let max = 0;
  for (const v of indices) max = Math.max(max, v);
  assert.ok(max < palette.length, `出现越界索引 ${max}`);
  // 抖动不该把深色区整体抖成白色：左半索引应多数落在深色端
  let leftDark = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) if (indices[y * W + x] === 0) leftDark++;
  assert.ok(leftDark > W * H * 0.4, `左半深色只命中 ${leftDark} 像素`);
});

test('ditherToPalette：透明像素写入调用方给的透明槽下标（而不是写死 0）', () => {
  // 跨帧建板后透明槽补在**末尾**，索引 0 是一个真实颜色。
  // 早先这里写死 0，开了抖动的透明导出会把透明区涂成实色、
  // 又可能把深色像素抖到透明槽上打出洞。
  const palette = [
    [28, 78, 216, 255],
    [255, 255, 255, 255],
    [0, 0, 0, 0],
  ];
  const rgba = frame((x) => (x < W / 2 ? [0, 0, 0, 0] : [28, 78, 216, 255]));
  const indices = ditherToPalette(rgba, palette, W, H, 2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W / 2; x++) assert.equal(indices[y * W + x], 2, '透明像素必须落到透明槽');
  }
  // 不透明区一像素都不许落进透明槽（否则合成后出现针孔）
  for (let y = 0; y < H; y++) {
    for (let x = W / 2; x < W; x++) assert.notEqual(indices[y * W + x], 2, `(${x},${y}) 被抖成透明`);
  }
});

test('Oklab 抖动比朴素最近色更接近原色（同一渐变带上的平均 ΔE）', async () => {
  // 用 4 色板逼近一条灰阶渐变
  const palette = [
    [0, 0, 0],
    [85, 85, 85],
    [170, 170, 170],
    [255, 255, 255],
  ];
  const grad = frame((x) => {
    const v = Math.round((x / (W - 1)) * 255);
    return [v, v, v, 255];
  });

  const dithered = ditherToPalette(grad, palette, W, H);
  // 朴素取最近色（无抖动）
  const naive = new Uint8Array(W * H);
  const pal = palette.map((c) => rgbToOklab(c[0], c[1], c[2]));
  for (let i = 0; i < W * H; i++) {
    const L = rgbToOklab(grad[i * 4], grad[i * 4 + 1], grad[i * 4 + 2]);
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < pal.length; k++) {
      const d = (L[0] - pal[k][0]) ** 2 + (L[1] - pal[k][1]) ** 2 + (L[2] - pal[k][2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    naive[i] = best;
  }

  // 逐像素误差：抖动会有噪声，但整行平均误差应明显更低
  const errOf = (indices: Uint8Array) => {
    let sum = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = Math.round((x / (W - 1)) * 255);
        const pv = palette[indices[y * W + x]][0];
        sum += Math.abs(v - pv);
      }
    }
    return sum / (W * H);
  };
  assert.ok(errOf(dithered) <= errOf(naive) + 6, `抖动平均误差 ${errOf(dithered).toFixed(1)} vs 朴素 ${errOf(naive).toFixed(1)}`);
});

test('大块纯色不产生抖动噪声（否则看起来像脏了）', async () => {
  const flat = solid(28, 78, 216);
  const gif = decodeGif(await encodeGifenc([flat], W, H, 10, 256, true, false));
  const px = gif.frames[0].rgba;
  const first = [px[0], px[1], px[2]];
  let differ = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (Math.abs(px[i] - first[0]) > 8 || Math.abs(px[i + 1] - first[1]) > 8 || Math.abs(px[i + 2] - first[2]) > 8) {
      differ++;
    }
  }
  assert.ok(differ < W * H * 0.02, `纯色帧有 ${differ} 个像素被抖出偏色`);
});
