import { tr } from './i18n';
/**
 * 极简 GIF 解码器。
 *
 * 用途：导出后把生成的 GIF 真正解码回来，逐像素与原始渲染帧比对，
 * 得到"实际掉色程度"（ΔE2000）。这样质量报告是实测值，不是估算值。
 *
 * 覆盖动画 GIF 的必要结构：逻辑屏幕、全局/局部色表、GCE
 * （延迟、处置方式、透明索引）、图像描述符、LZW 解压、交错扫描、子块拼接。
 */

export interface DecodedFrame {
  /** RGBA，长度 = width*height*4；未绘制区域 alpha = 0 */
  rgba: Uint8Array;
  delayMs: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  frames: DecodedFrame[];
  loopCount: number | null;
  /** 每帧实际用到的调色板索引数量 */
  colorCounts: number[];
  globalPaletteSize: number;
  hasLocalPalettes: boolean;
}

class Reader {
  pos = 0;
  readonly buf: Uint8Array;
  constructor(buf: Uint8Array) {
    this.buf = buf;
  }
  u8(): number {
    return this.buf[this.pos++];
  }
  u16(): number {
    const v = this.buf[this.pos] | (this.buf[this.pos + 1] << 8);
    this.pos += 2;
    return v;
  }
  bytes(n: number): Uint8Array {
    const s = this.buf.subarray(this.pos, this.pos + n);
    this.pos += n;
    return s;
  }
  skip(n: number) {
    this.pos += n;
  }
  eof(): boolean {
    return this.pos >= this.buf.length;
  }
}

function readSubBlocks(r: Reader): Uint8Array {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    if (r.eof()) break;
    const size = r.u8();
    if (size === 0) break;
    const c = r.bytes(size);
    chunks.push(c.slice());
    total += size;
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

const MAX_CODE = 4096;

/** 标准 GIF LZW 解压，返回调色板索引序列（按存储顺序） */
function lzwDecode(minCodeSize: number, data: Uint8Array, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  const prefix = new Int32Array(MAX_CODE);
  const suffix = new Uint8Array(MAX_CODE);
  const firstOf = new Uint8Array(MAX_CODE);

  let codeSize = minCodeSize + 1;
  let codeMask = (1 << codeSize) - 1;
  let next = eoiCode + 1;
  let prev = -1;

  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1;
    suffix[i] = i;
    firstOf[i] = i;
  }

  let outPos = 0;
  let dp = 0;
  let bits = 0;
  let acc = 0;

  const stack = new Uint8Array(MAX_CODE + 1);

  while (outPos < pixelCount) {
    while (bits < codeSize) {
      if (dp >= data.length) return out; // 数据不足，剩余补 0
      acc |= data[dp++] << bits;
      bits += 8;
    }
    const code = acc & codeMask;
    acc >>>= codeSize;
    bits -= codeSize;

    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      next = eoiCode + 1;
      prev = -1;
      continue;
    }
    if (code === eoiCode) break;

    let cur: number;
    if (code < next) {
      cur = code;
    } else if (code === next && prev >= 0) {
      // KwKwK：先输出 prev 串，再追加其首字节
      cur = prev;
    } else {
      break; // 损坏的数据
    }

    // 展开 cur 的字符串到栈
    let sp = 0;
    let p = cur;
    while (p >= 0 && sp <= MAX_CODE) {
      stack[sp++] = suffix[p];
      p = prefix[p];
    }
    const firstByte = stack[sp - 1];

    // 输出（若 KwKwK 需重复首字节）
    const extra = code === next && prev >= 0 ? 1 : 0;
    for (let i = sp - 1; i >= 0; i--) {
      if (outPos < pixelCount) out[outPos++] = stack[i];
    }
    if (extra && outPos < pixelCount) out[outPos++] = firstByte;

    // 新增字典项：prev 串 + 当前串首字节
    if (prev >= 0 && next < MAX_CODE) {
      prefix[next] = prev;
      suffix[next] = firstByte;
      firstOf[next] = firstOf[prev];
      next++;
      if (next === 1 << codeSize && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }
    // KwKwK 时必须记录原始 code（即新字典项索引），不能用展开后的 prev
    prev = code;
  }

  return out;
}

const INTERLACE_PASSES: Array<[number, number]> = [
  [0, 8],
  [4, 8],
  [2, 4],
  [1, 2],
];

export function decodeGif(input: Uint8Array): DecodedGif {
  const r = new Reader(input);
  const sig = String.fromCharCode(...r.bytes(6));
  if (sig !== 'GIF89a' && sig !== 'GIF87a') throw new Error(tr('不是有效的 GIF 文件'));

  const width = r.u16();
  const height = r.u16();
  const packed = r.u8();
  r.u8();
  r.u8();

  let globalTable: Uint8Array | null = null;
  if (packed & 0x80) {
    const size = 1 << ((packed & 0x07) + 1);
    globalTable = r.bytes(size * 3).slice();
  }

  let loopCount: number | null = null;
  const canvas = new Uint8Array(width * height * 4);
  const frames: DecodedFrame[] = [];
  const colorCounts: number[] = [];
  let hasLocalPalettes = false;

  let gceDelay = 0;
  let gceTransparent = -1;
  let gceDispose = 0;
  let savedCanvas: Uint8Array | null = null;

  while (!r.eof()) {
    const block = r.u8();
    if (block === 0x3b) break;

    if (block === 0x21) {
      const label = r.u8();
      if (label === 0xf9) {
        const size = r.u8();
        const flags = r.u8();
        gceDelay = r.u16() * 10;
        const transIdx = r.u8();
        gceTransparent = flags & 0x01 ? transIdx : -1;
        gceDispose = (flags >> 2) & 0x07;
        r.skip(Math.max(0, size - 4));
        r.u8();
      } else if (label === 0xff) {
        const size = r.u8();
        const app = String.fromCharCode(...r.bytes(size));
        const sub = readSubBlocks(r);
        if (app.startsWith('NETSCAPE') && sub.length >= 3 && sub[0] === 1) {
          loopCount = sub[1] | (sub[2] << 8);
        }
      } else {
        if (label === 0x01) {
          const size = r.u8();
          r.skip(size);
        }
        readSubBlocks(r);
      }
      continue;
    }

    if (block !== 0x2c) {
      if (block === 0x00) continue;
      break;
    }

    const left = r.u16();
    const top = r.u16();
    const fw = r.u16();
    const fh = r.u16();
    const ipacked = r.u8();

    let table = globalTable;
    if (ipacked & 0x80) {
      const size = 1 << ((ipacked & 0x07) + 1);
      table = r.bytes(size * 3).slice();
      hasLocalPalettes = true;
    }
    if (!table) throw new Error(tr('GIF 缺少颜色表'));

    const interlaced = Boolean(ipacked & 0x40);

    if (gceDispose === 3) savedCanvas = canvas.slice();

    const minCodeSize = r.u8();
    const data = readSubBlocks(r);
    const indices = lzwDecode(minCodeSize, data, fw * fh);

    // 交错扫描 → 行映射
    let rowMap: Int32Array | null = null;
    if (interlaced) {
      rowMap = new Int32Array(fh);
      let k = 0;
      for (const [start, step] of INTERLACE_PASSES) {
        for (let y = start; y < fh; y += step) rowMap[k++] = y;
      }
    }

    const used = new Set<number>();
    for (let i = 0; i < fw * fh; i++) {
      const idx = indices[i];
      if (idx !== gceTransparent) used.add(idx);
    }
    colorCounts.push(used.size);

    for (let y = 0; y < fh; y++) {
      const srcRow = rowMap ? rowMap[y] : y;
      const dy = top + srcRow;
      if (dy < 0 || dy >= height) continue;
      for (let x = 0; x < fw; x++) {
        const dx = left + x;
        if (dx < 0 || dx >= width) continue;
        const idx = indices[y * fw + x];
        const di = (dy * width + dx) * 4;
        if (idx === gceTransparent) continue;
        const ti = idx * 3;
        if (ti + 2 >= table.length) continue;
        canvas[di] = table[ti];
        canvas[di + 1] = table[ti + 1];
        canvas[di + 2] = table[ti + 2];
        canvas[di + 3] = 255;
      }
    }

    frames.push({ rgba: canvas.slice(), delayMs: gceDelay });

    if (gceDispose === 2) {
      for (let y = 0; y < fh; y++) {
        const dy = top + y;
        if (dy < 0 || dy >= height) continue;
        for (let x = 0; x < fw; x++) {
          const dx = left + x;
          if (dx < 0 || dx >= width) continue;
          const di = (dy * width + dx) * 4;
          canvas[di] = 0;
          canvas[di + 1] = 0;
          canvas[di + 2] = 0;
          canvas[di + 3] = 0;
        }
      }
    } else if (gceDispose === 3 && savedCanvas) {
      canvas.set(savedCanvas);
    }

    gceDelay = 0;
    gceTransparent = -1;
    gceDispose = 0;
  }

  return {
    width,
    height,
    frames,
    loopCount,
    colorCounts,
    globalPaletteSize: globalTable ? globalTable.length / 3 : 0,
    hasLocalPalettes,
  };
}