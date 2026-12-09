/**
 * 自研 GIF 解码器的结构覆盖。
 *
 * 22-encoder 只用 gifenc 产出的「普通」GIF 做往返，覆盖不到这些真正会
 * 出现在用户素材里的结构：
 * - 交错扫描（interlace）：很多老式导出工具默认交错，解错行序就成了花屏；
 * - 处置方式 2（恢复背景）/ 3（恢复上一帧）：逐帧局部更新的 GIF 全靠它，
 *   不处理会让上一帧的残留叠到下一帧上，出现「鬼影」；
 * - 局部色表：优化过的 GIF 常给关键帧配独立色板；
 * - 子块拼接：图像数据超过 255 字节必然被切成多个子块，拼错就整帧报废。
 * - 缺全局色表：必须报错而不是把后续字节当色表读出满屏噪点。
 *
 * 构造用的 LZW 编码直接调用 gifenc 的实现（它产出的字节流已在 22-encoder
 * 里被我们的解码器逐像素验证过），这样测试失败就只可能是解码器的问题，
 * 不会把「测试自己的编码器写错了」误报成产品缺陷。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeGif } from '../../../src/lib/gifDecode';
// @ts-expect-error gifenc 没有子路径类型声明；这里只借用它的 LZW 实现
import gifencLzw from 'gifenc/src/lzwEncode.js';

/* ------------------------------------------------------------------ */
/* 构造工具                                                            */
/* ------------------------------------------------------------------ */

interface FrameSpec {
  left?: number;
  top?: number;
  w: number;
  h: number;
  indices: number[];
  delayCs?: number;
  transparentIndex?: number;
  /** 处置方式：0=未指定、1=保留、2=恢复背景、3=恢复上一帧 */
  dispose?: number;
  interlace?: boolean;
  localPalette?: number[][];
}

interface GifSpec {
  width: number;
  height: number;
  /** null = 没有全局色表（此时每帧必须自带局部色表） */
  palette: number[][] | null;
  frames: FrameSpec[];
  loopCount?: number;
}

function u16(n: number): number[] {
  return [n & 0xff, (n >> 8) & 0xff];
}

function colorTableSizeBits(n: number): number {
  // GIF 的色表大小字段 = log2(表项数) - 1，最小 0（2 色）
  const entries = Math.max(2, 1 << Math.ceil(Math.log2(Math.max(2, n))));
  return Math.ceil(Math.log2(entries)) - 1;
}

function colorTable(palette: number[][]): number[] {
  const bits = colorTableSizeBits(palette.length);
  const entries = 1 << (bits + 1);
  const out: number[] = [];
  for (let i = 0; i < entries; i++) {
    const c = palette[i] ?? [0, 0, 0];
    out.push(c[0], c[1], c[2]);
  }
  return out;
}

/** 每个像素索引都要能装下，最小码长按最大索引选（GIF 规定至少 2 位） */
function minCodeSizeFor(indices: number[]): number {
  let max = 0;
  for (const v of indices) if (v > max) max = v;
  return Math.max(2, Math.ceil(Math.log2(max + 1)));
}

/**
 * 用 gifenc 的 LZW 产出「minCodeSize + 子块 + 结束块」的完整字节段，
 * 正好是图像描述符后面该跟的内容。
 */
function imageData(indices: number[]): number[] {
  const depth = minCodeSizeFor(indices);
  const px = new Uint8Array(indices);
  const bytes = gifencLzw(indices.length, 1, px, depth) as Uint8Array;
  return Array.from(bytes);
}

function buildGif(spec: GifSpec): Uint8Array {
  const out: number[] = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]; // GIF89a
  const hasGlobal = spec.palette !== null;
  const gBits = hasGlobal ? colorTableSizeBits(spec.palette!.length) : 0;
  out.push(
    ...u16(spec.width),
    ...u16(spec.height),
    (hasGlobal ? 0x80 : 0) | (0x70 << 0) | gBits, // 色彩分辨率 8 位
    0,
    0
  );
  if (hasGlobal) out.push(...colorTable(spec.palette!));

  if (spec.loopCount !== undefined) {
    out.push(0x21, 0xff, 11, ...'NETSCAPE2.0'.split('').map((c) => c.charCodeAt(0)));
    out.push(3, 1, ...u16(spec.loopCount), 0);
  }

  for (const f of spec.frames) {
    const transparent = f.transparentIndex !== undefined;
    out.push(
      0x21,
      0xf9,
      4,
      ((f.dispose ?? 0) << 2) | (transparent ? 1 : 0),
      ...u16(f.delayCs ?? 10),
      transparent ? (f.transparentIndex as number) : 0,
      0
    );

    const local = f.localPalette;
    out.push(0x2c, ...u16(f.left ?? 0), ...u16(f.top ?? 0), ...u16(f.w), ...u16(f.h));
    let packed = 0;
    if (local) packed |= 0x80 | colorTableSizeBits(local.length);
    if (f.interlace) packed |= 0x40;
    out.push(packed);
    if (local) out.push(...colorTable(local));

    out.push(...imageData(f.indices));
  }

  out.push(0x3b);
  return new Uint8Array(out);
}

/** 把行号按「交错扫描」的顺序重排成存储顺序 */
function interlaceRows(h: number): number[] {
  const rows: number[] = [];
  for (const [start, step] of [
    [0, 8],
    [4, 8],
    [2, 4],
    [1, 2],
  ] as const) {
    for (let y = start; y < h; y += step) rows.push(y);
  }
  return rows;
}

const BLUE = [28, 78, 216];
const RED = [224, 69, 94];
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

/* ------------------------------------------------------------------ */
/* 用例                                                                */
/* ------------------------------------------------------------------ */

test('基本结构：尺寸、帧数、单帧像素与调色板索引一一对应', () => {
  const indices = [0, 1, 1, 0];
  const bytes = buildGif({
    width: 2,
    height: 2,
    palette: [BLUE, RED],
    frames: [{ w: 2, h: 2, indices }],
  });
  const gif = decodeGif(bytes);
  assert.equal(gif.width, 2);
  assert.equal(gif.height, 2);
  assert.equal(gif.frames.length, 1);
  const px = gif.frames[0].rgba;
  for (let i = 0; i < indices.length; i++) {
    const c = [BLUE, RED][indices[i]];
    assert.deepEqual([px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]], [...c, 255], `像素 ${i}`);
  }
  assert.equal(gif.colorCounts[0], 2, '两种颜色都用到了');
});

test('LZW：大图（超过 255 字节码流）跨多个子块也能完整解出', () => {
  const w = 40;
  const h = 40;
  const indices = new Array(w * h);
  // 造一段有明显重复模式的数据，LZW 输出必然超过 255 字节
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) indices[y * w + x] = (x < 20 ? 0 : 1) ^ (y % 7 === 0 ? 1 : 0);
  const bytes = buildGif({ width: w, height: h, palette: [BLUE, RED], frames: [{ w, h, indices }] });
  const gif = decodeGif(bytes);
  const px = gif.frames[0].rgba;
  for (let i = 0; i < indices.length; i++) {
    const want = indices[i] === 0 ? BLUE : RED;
    assert.equal(px[i * 4], want[0], `像素 ${i} 红色分量`);
    assert.equal(px[i * 4 + 1], want[1]);
    assert.equal(px[i * 4 + 2], want[2]);
  }
});

test('延迟：GCE 的厘秒按 ×10 还原成毫秒', () => {
  const gif = decodeGif(
    buildGif({ width: 1, height: 1, palette: [BLUE], frames: [{ w: 1, h: 1, indices: [0], delayCs: 8 }] })
  );
  assert.equal(gif.frames[0].delayMs, 80);
});

test('NETSCAPE 扩展：循环次数被读出来（0 = 无限循环）', () => {
  const gif = decodeGif(
    buildGif({
      width: 1,
      height: 1,
      palette: [BLUE],
      frames: [{ w: 1, h: 1, indices: [0] }],
      loopCount: 0,
    })
  );
  assert.equal(gif.loopCount, 0);

  const limited = decodeGif(
    buildGif({
      width: 1,
      height: 1,
      palette: [BLUE],
      frames: [{ w: 1, h: 1, indices: [0] }],
      loopCount: 3,
    })
  );
  assert.equal(limited.loopCount, 3);
});

test('没有 NETSCAPE 扩展时 loopCount 为 null（不是 0）', () => {
  const gif = decodeGif(
    buildGif({ width: 1, height: 1, palette: [BLUE], frames: [{ w: 1, h: 1, indices: [0] }] })
  );
  assert.equal(gif.loopCount, null, 'null 与 0 语义不同：0 是无限循环');
});

test('透明索引：该索引的像素保持 alpha=0，且不参与颜色计数，且 RGB 不被写入', () => {
  const indices = [0, 1, 1, 0];
  const gif = decodeGif(
    buildGif({
      width: 2,
      height: 2,
      palette: [WHITE, BLUE, RED],
      frames: [{ w: 2, h: 2, indices, transparentIndex: 0 }],
    })
  );
  const px = gif.frames[0].rgba;
  assert.equal(px[3], 0, '索引 0 是透明色');
  assert.deepEqual([px[0], px[1], px[2]], [0, 0, 0], '透明像素的 RGB 也要归零，否则合成时会漏色');
  assert.equal(px[8 + 3], 255, '索引 1 不透明');
  assert.equal(gif.colorCounts[0], 1, '透明索引不算进用色数');
});

test('交错扫描：存储顺序按四条 pass 展开，输出仍是正常行序', () => {
  const w = 1;
  const h = 8; // 8 行才凑齐所有 pass
  const rowColor = [BLUE, RED, WHITE, BLACK, BLUE, WHITE, RED, BLACK];
  const palette = [BLUE, RED, WHITE, BLACK];
  const stored: number[] = [];
  for (const y of interlaceRows(h)) stored.push(palette.indexOf(rowColor[y]));

  const interlaced = decodeGif(
    buildGif({ width: w, height: h, palette, frames: [{ w, h, indices: stored, interlace: true }] })
  );
  const normal = decodeGif(
    buildGif({
      width: w,
      height: h,
      palette,
      frames: [{ w, h, indices: rowColor.map((c) => palette.indexOf(c)) }],
    })
  );

  const rowsOf = (gif: ReturnType<typeof decodeGif>) => {
    const out: number[][] = [];
    for (let y = 0; y < h; y++) out.push([gif.frames[0].rgba[y * 4], gif.frames[0].rgba[y * 4 + 1], gif.frames[0].rgba[y * 4 + 2]]);
    return out;
  };
  assert.deepEqual(rowsOf(interlaced), rowColor, '交错图必须被还原成正常行序');
  assert.deepEqual(rowsOf(interlaced), rowsOf(normal), '与未交错版本像素一致');
});

test('处置方式 2（恢复背景）：只清掉该帧覆盖的区域，未覆盖处保留', () => {
  // 3×1 画布：先整条铺蓝；再用 2×1 红条盖住左边，并要求画完清除；
  // 第三帧只在最左边画 1×1 蓝点 → (1,0) 应保持被清除后的透明。
  const gif = decodeGif(
    buildGif({
      width: 3,
      height: 1,
      palette: [BLUE, RED],
      frames: [
        { w: 3, h: 1, indices: [0, 0, 0], dispose: 1 },
        { w: 2, h: 1, indices: [1, 1], dispose: 2 },
        { w: 1, h: 1, indices: [0] },
      ],
    })
  );
  assert.equal(gif.frames.length, 3);
  const f2 = gif.frames[1].rgba;
  assert.deepEqual([f2[0], f2[1], f2[2], f2[3]], [...RED, 255], '第二帧的红条要画出来');
  const f3 = gif.frames[2].rgba;
  assert.deepEqual([f3[0], f3[1], f3[2], f3[3]], [...BLUE, 255], '第三帧自己的像素');
  assert.equal(f3[4 + 3], 0, '被处置 2 清掉的区域应保持透明');
  assert.deepEqual([f3[8], f3[8 + 1], f3[8 + 2], f3[8 + 3]], [...BLUE, 255], '没被清除的区域保留第一帧的底色');
});

test('处置方式 3（恢复上一帧）：画完回到上一帧的画面', () => {
  const gif = decodeGif(
    buildGif({
      width: 2,
      height: 1,
      palette: [BLUE, RED],
      frames: [
        { w: 2, h: 1, indices: [0, 0], dispose: 1 },
        { left: 1, top: 0, w: 1, h: 1, indices: [1], dispose: 3 },
        { w: 1, h: 1, indices: [1] },
      ],
    })
  );
  const f2 = gif.frames[1].rgba;
  assert.deepEqual([f2[4], f2[5], f2[6]], RED, '第二帧的补丁');
  const f3 = gif.frames[2].rgba;
  // 第三帧只画了左半，右半应恢复成「第一帧」的蓝色（而不是第二帧的红色）
  assert.deepEqual([f3[4], f3[5], f3[6]], BLUE, '处置 3 恢复的是上一帧画面');
});

test('局部色表：有 LCT 的帧用自己的颜色，不影响其他帧', () => {
  const gif = decodeGif(
    buildGif({
      width: 1,
      height: 1,
      palette: [BLUE, RED],
      frames: [
        { w: 1, h: 1, indices: [0] },
        { w: 1, h: 1, indices: [0], localPalette: [WHITE, BLACK] },
        { w: 1, h: 1, indices: [0] },
      ],
    })
  );
  assert.equal(gif.hasLocalPalettes, true);
  assert.deepEqual([gif.frames[1].rgba[0], gif.frames[1].rgba[1], gif.frames[1].rgba[2]], WHITE, '第二帧用局部色表');
  assert.deepEqual([gif.frames[2].rgba[0], gif.frames[2].rgba[1], gif.frames[2].rgba[2]], BLUE, '第三帧回到全局色表');
});

test('非全屏帧：left/top 把补丁画到正确位置，其余区域保持上一帧', () => {
  const gif = decodeGif(
    buildGif({
      width: 2,
      height: 2,
      palette: [BLUE, RED],
      frames: [
        { w: 2, h: 2, indices: [0, 0, 0, 0] },
        { left: 1, top: 1, w: 1, h: 1, indices: [1] },
      ],
    })
  );
  const px = gif.frames[1].rgba;
  assert.deepEqual([px[0], px[1], px[2]], BLUE, '左上仍是蓝');
  assert.deepEqual([px[3 * 4], px[3 * 4 + 1], px[3 * 4 + 2]], RED, '右下被补成红');
});

test('超出画布的帧区域被裁掉（不越界写坏内存）', () => {
  // 帧声明 3×3 但画布只有 2×2，右下多出的部分必须丢弃
  const gif = decodeGif(
    buildGif({
      width: 2,
      height: 2,
      palette: [BLUE, RED],
      frames: [{ w: 3, h: 3, indices: [0, 0, 1, 0, 1, 1, 1, 1, 0] }],
    })
  );
  const px = gif.frames[0].rgba;
  assert.equal(px.length, 2 * 2 * 4, '输出长度必须等于画布大小');
  // 存储前两行是 [0,0,1] [0,1,1] → 可见 2×2 应为蓝、蓝、蓝、红
  assert.deepEqual([px[0], px[1], px[2]], BLUE, '(0,0)');
  assert.deepEqual([px[4], px[5], px[6]], BLUE, '(1,0)');
  assert.deepEqual([px[8], px[9], px[10]], BLUE, '(0,1)');
  assert.deepEqual([px[12], px[13], px[14]], RED, '(1,1)');
});

test('非法输入：签名不对 / 没有可用颜色表都要抛可读错误', () => {
  assert.throws(() => decodeGif(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])), /GIF/);
  // 全局色表缺失，且帧也没有局部色表 → 无法上色，必须报错
  const bytes = buildGif({ width: 1, height: 1, palette: null, frames: [{ w: 1, h: 1, indices: [0] }] });
  assert.throws(() => decodeGif(bytes), /颜色表/);
});

test('空的 GIF（只有头部和结尾）解码出 0 帧而不是抛错', () => {
  const gif = decodeGif(buildGif({ width: 2, height: 2, palette: [BLUE, RED], frames: [] }));
  assert.equal(gif.frames.length, 0);
  assert.equal(gif.width, 2);
});

test('globalPaletteSize 反映全局色表的实际表项数（按 2 的幂补齐）', () => {
  const gif = decodeGif(buildGif({ width: 1, height: 1, palette: [BLUE, RED, WHITE], frames: [{ w: 1, h: 1, indices: [0] }] }));
  assert.equal(gif.globalPaletteSize, 4, '3 色会补齐到 4 项');
});
