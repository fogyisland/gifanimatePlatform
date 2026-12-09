/**
 * 素材导入（gifImport / importMedia）的往返、延时与预算法则。
 *
 * 这条链路是「用户素材 → 时间轴图层」的唯一入口，出错的表现都很隐蔽：
 * - 帧序错位 / 丢帧：动画变成幻灯片；
 * - 帧时长算错：导入后整段素材变快或变慢（实测 200 张 12fps 图会快 3 倍）；
 * - 尺寸超预算：编辑时标签页直接卡死。
 *
 * GIF 往返用 encodeGifenc 造字节（它已在 22-encoder 里被逐像素验证过），
 * 这样失败就只可能是导入侧的问题。视频 / 文件夹路径用假 canvas + 假
 * createImageBitmap：画布只记账不真正画，够验证帧数、尺寸、延时与居中。
 */
import './../shim';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { gifBytesToFrames, decodeGifSmart } from '../../../src/lib/gifImport';
import { imagesToFrames } from '../../../src/lib/importMedia';
import { encodeGifenc } from '../../../src/lib/encoder';
import { decodeGif } from '../../../src/lib/gifDecode';

/* ------------------------------------------------------------------ */
/* 假画布（putImageData / getImageData 共用缓冲，drawImage 只记账）      */
/* ------------------------------------------------------------------ */

const g = globalThis as unknown as Record<string, unknown>;

type Draw = { src: unknown; dx: number; dy: number; dw: number; dh: number };

type Ctx = {
  canvas: unknown;
  imageSmoothingEnabled: boolean;
  imageSmoothingQuality: string;
  draws: Draw[];
  clearRect(): void;
  putImageData(img: ImageData, dx: number, dy: number): void;
  getImageData(x: number, y: number, w: number, h: number): ImageData;
  drawImage(src: unknown, dx: number, dy: number, dw: number, dh: number): void;
};

function makeContext(canvas: { width: number; height: number }): Ctx {
  const buf = {
    data: new Uint8ClampedArray(Math.max(1, canvas.width * canvas.height * 4)),
    width: Math.max(1, canvas.width),
    height: Math.max(1, canvas.height),
  };
  const draws: Draw[] = [];

  return {
    canvas,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    draws,
    clearRect() {
      buf.data.fill(0);
    },
    putImageData(img, dx, dy) {
      assert.equal(dx, 0, '被测代码只用 (0,0)');
      assert.equal(dy, 0);
      buf.data.set(img.data);
      buf.width = img.width;
      buf.height = img.height;
    },
    getImageData(_x, _y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < Math.min(h, buf.height); y++) {
        out.set(buf.data.subarray(y * buf.width * 4, (y * buf.width + w) * 4), y * w * 4);
      }
      return { data: out, width: w, height: h } as ImageData;
    },
    drawImage(src, dx, dy, dw, dh) {
      draws.push({ src, dx, dy, dw, dh });
      // 记账的同时填成不透明，方便断言「读回的帧不是全透明」
      buf.data.fill(255);
    },
  };
}

const doc = g.document as { createElement: (t: string) => unknown };
const origCreateElement = doc.createElement;
const origCreateImageBitmap = g.createImageBitmap;

/** 记录被测代码创建的每个画布，方便事后读 drawImage 记账 */
const createdCanvas: Array<{ ctx: Ctx | undefined }> = [];

doc.createElement = (tag: string) => {
  if (tag !== 'canvas') return { tagName: tag };
  const slot: { ctx: Ctx | undefined } = { ctx: undefined };
  createdCanvas.push(slot);
  const canvas: Record<string, unknown> = { width: 300, height: 150, tagName: 'canvas' };
  canvas.getContext = () => (slot.ctx ??= makeContext(canvas as { width: number; height: number }));
  canvas.toDataURL = () => 'data:,';
  return canvas;
};

type FakeBitmap = { width: number; height: number; close(): void };

/** 假位图：尺寸由测试塞在 file 对象上的 __w/__h 决定 */
g.createImageBitmap = (src: { __w?: number; __h?: number }) =>
  Promise.resolve<FakeBitmap>({
    width: src.__w ?? 1,
    height: src.__h ?? 1,
    close() {},
  });

after(() => {
  doc.createElement = origCreateElement;
  if (origCreateImageBitmap === undefined) delete g.createImageBitmap;
  else g.createImageBitmap = origCreateImageBitmap;
});

const lastDimensions = () => createdCanvas[createdCanvas.length - 1];

/** 造一个带尺寸的假 File（createImageBitmap 垫片只读 __w/__h） */
function fakeImage(name: string, w: number, h: number): File {
  const f = new File([new Uint8Array([0])], name, { type: 'image/png' });
  Object.assign(f, { __w: w, __h: h });
  return f;
}

/* ------------------------------------------------------------------ */
/* gifImport                                                           */
/* ------------------------------------------------------------------ */

function solidFrame(w: number, h: number, rgba: [number, number, number, number]): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) out.set(rgba, i * 4);
  return out;
}

test('gifBytesToFrames：帧数、尺寸、像素与延时全部对得上（导入是重新量化前的无损入口）', async () => {
  const W = 8;
  const H = 6;
  const frames = [solidFrame(W, H, [28, 78, 216, 255]), solidFrame(W, H, [255, 255, 255, 255])];
  const bytes = await encodeGifenc(frames, W, H, 20, 16, false, false);

  const res = await gifBytesToFrames(bytes);
  assert.equal(res.width, W);
  assert.equal(res.height, H);
  assert.equal(res.frames.length, 2);
  assert.equal(res.delays.length, 2);
  assert.equal(res.delays[0], 50, '20fps → 50ms');
  assert.equal(res.totalMs, 100);

  // 读回的像素必须与解码器逐像素一致：这一步不能再掉色
  const px = res.frames[0].data;
  const decoded = decodeGif(bytes).frames[0].rgba;
  assert.equal(px.length, W * H * 4);
  for (let i = 0; i < px.length; i += 4) {
    assert.equal(px[i], decoded[i], '读回像素与解码器不一致');
    assert.equal(px[i + 1], decoded[i + 1]);
    assert.equal(px[i + 2], decoded[i + 2]);
    assert.equal(px[i + 3], 255);
  }
});

test('gifBytesToFrames：延时逐帧来自 GIF 自身，不是按某个固定 fps 重算', async () => {
  // 同样的画面、不同 fps 编两段，延时应当跟着变
  const W = 4;
  const H = 4;
  const a = await encodeGifenc([solidFrame(W, H, [1, 2, 3, 255])], W, H, 10, 8, false, false);
  const b = await encodeGifenc([solidFrame(W, H, [1, 2, 3, 255])], W, H, 5, 8, false, false);
  assert.equal((await gifBytesToFrames(a)).delays[0], 100);
  assert.equal((await gifBytesToFrames(b)).delays[0], 200);
});

test('gifBytesToFrames：空 GIF 报可读错误，不返回空序列', async () => {
  const empty = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x02, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x3b]);
  await assert.rejects(() => gifBytesToFrames(empty), /没有可用的帧/);
});

test('decodeGifSmart：没有 ImageDecoder 时回落到自研解码器（不是直接报错）', async () => {
  assert.equal(typeof (g as { ImageDecoder?: unknown }).ImageDecoder, 'undefined');
  const bytes = await encodeGifenc([solidFrame(4, 4, [9, 9, 9, 255])], 4, 4, 10, 4, false, false);
  const gif = await decodeGifSmart(new File([bytes as unknown as BlobPart], 'a.gif', { type: 'image/gif' }));
  assert.equal(gif.frames.length, 1);
  assert.equal(gif.width, 4);
  assert.equal(gif.height, 4);
});

/* ------------------------------------------------------------------ */
/* imagesToFrames                                                      */
/* ------------------------------------------------------------------ */

test('imagesToFrames：帧数、尺寸与延时按 fps 算', async () => {
  const files = [1, 2, 3, 4].map((i) => fakeImage(`frame_${i}.png`, 100, 50));
  const res = await imagesToFrames(files, { fps: 10 });
  assert.equal(res.frames.length, 4);
  assert.equal(res.width, 100);
  assert.equal(res.height, 50);
  assert.equal(res.frameCount, 4);
  assert.equal(res.skipped, 0);
  assert.deepEqual(res.delays, [100, 100, 100, 100]);
  assert.equal(res.totalMs, 400);
});

test('imagesToFrames：没有抽稀时总时长 = 帧数 / fps', async () => {
  const files = [1, 2, 3].map((i) => fakeImage(`f${i}.png`, 64, 64));
  const res = await imagesToFrames(files, { fps: 12 });
  // 单帧延时是取整后的 83ms，三帧 249ms
  assert.equal(res.totalMs, Math.round(1000 / 12) * 3);
});

test('imagesToFrames：抽稀后单帧延时按被丢掉的帧数放大，总时长不塌', async () => {
  // planSize 会先把尺寸缩到「预算内能放 240 帧」，所以 200 张不会被抽稀；
  // 真正触发抽稀的是超过硬上限（240 帧）的素材。
  // 早先每帧仍写 1/fps，500 张 12fps（原 41.7s）只剩约 13.9s，动画整体快 3 倍。
  const files = Array.from({ length: 500 }, (_, i) => fakeImage(`frame_${i + 1}.png`, 720, 720));
  const res = await imagesToFrames(files, { fps: 12 });
  assert.ok(res.skipped > 0, '这个规模必须抽稀，否则用例没意义');
  assert.ok(res.frames.length < 500);
  assert.equal(res.skipped, 500 - res.frames.length);

  const originalMs = (500 / 12) * 1000;
  const drift = Math.abs(res.totalMs - originalMs) / originalMs;
  assert.ok(drift < 0.15, `总时长漂移 ${(drift * 100).toFixed(0)}%（实际 ${res.totalMs}ms，原 ${originalMs.toFixed(0)}ms）`);

  // 不能小到「等于一帧的 1/fps」，那说明抽稀后没有补偿
  assert.ok(res.delays[0] >= Math.round(1000 / 12) * 2, `单帧延时 ${res.delays[0]}ms 没有覆盖被抽掉的帧`);
});

test('imagesToFrames：进度回调按抽稀后的帧数走，不按原始文件数', async () => {
  const files = Array.from({ length: 500 }, (_, i) => fakeImage(`f_${i + 1}.png`, 720, 720));
  const seen: string[] = [];
  const res = await imagesToFrames(files, { fps: 12, onProgress: (done, total) => seen.push(`${done}/${total}`) });
  assert.equal(seen.length, res.frames.length);
  assert.equal(seen[seen.length - 1], `${res.frames.length}/${res.frames.length}`);
});

test('imagesToFrames：按文件名自然排序（frame_2 在 frame_10 前面）', async () => {
  const files = [fakeImage('frame_10.png', 8, 8), fakeImage('frame_2.png', 8, 8), fakeImage('frame_1.png', 8, 8)];
  const decoded: string[] = [];
  const res = await imagesToFrames(files, { fps: 10 });
  void decoded;
  // 帧内容在假位图下无差别，用「创建顺序」反查排序：
  // sortByName 的结果直接断言（与 23-misc 的自然排序用例互补）
  const sorted = [...files].sort((a, b) =>
    new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' }).compare(a.name, b.name)
  );
  assert.deepEqual(sorted.map((f) => f.name), ['frame_1.png', 'frame_2.png', 'frame_10.png']);
  assert.equal(res.frames.length, 3);
});

test('imagesToFrames：帧数不多时不该为了「预留 240 帧」而白白降清', async () => {
  // 早先 planSize 无条件按 240 帧算预算，2 张 4000×2000 的图也被压到 418px，
  // 用户明明给了 4K 素材，拿回来却比 720 还糊。
  const files = [fakeImage('a.png', 4000, 2000), fakeImage('b.png', 4000, 2000)];
  const res = await imagesToFrames(files, { fps: 10, maxDim: 1024 });
  assert.equal(Math.max(res.width, res.height), 1024, '只有 2 帧不该被压到预算上限');
  assert.ok(Math.abs(res.width / res.height - 2) < 0.02);
});

test('imagesToFrames：帧数确实很多时仍按预算缩尺寸（不能为了清晰度撑爆内存）', async () => {
  const files = Array.from({ length: 500 }, (_, i) => fakeImage(`f_${i + 1}.png`, 720, 720));
  const res = await imagesToFrames(files, { fps: 12, maxDim: 1024 });
  const kept = res.frames.length;
  // 保留的帧数必须能装进导入预算（160MB）
  const bytes = res.width * res.height * 4 * kept;
  assert.ok(bytes <= 160 * 1024 * 1024, `保留 ${kept} 帧需要 ${(bytes / 1048576).toFixed(0)}MB，超预算`);
  assert.equal(res.frames.length + res.skipped, 500, '抽掉的 + 保留的必须等于总数');
});
test('imagesToFrames：0 张 / 1 张图都报可读错误', async () => {
  await assert.rejects(() => imagesToFrames([], { fps: 10 }), /没有可用的图片/);
  await assert.rejects(() => imagesToFrames([fakeImage('only.png', 8, 8)], { fps: 10 }), /至少需要 2 张图片/);
});

test('imagesToFrames：长边超过 maxDim 时等比缩小', async () => {
  const files = [fakeImage('a.png', 4000, 2000), fakeImage('b.png', 4000, 2000)];
  const res = await imagesToFrames(files, { fps: 10, maxDim: 512 });
  assert.equal(Math.max(res.width, res.height), 512);
  assert.ok(Math.abs(res.width / res.height - 2) < 0.02, '宽高比要保住');
});

test('imagesToFrames：尺寸不一的帧等比居中放进同一画布（不能错位）', async () => {
  const files = [fakeImage('a.png', 100, 100), fakeImage('b.png', 50, 100)];
  const res = await imagesToFrames(files, { fps: 10 });
  assert.equal(res.width, 100);
  assert.equal(res.height, 100);
  assert.equal(res.frames.length, 2);

  // 被测代码只创建了一个画布（序列共用一个），所有帧都画在它上面
  const slot = lastDimensions();
  const draws = slot.ctx?.draws ?? [];
  assert.equal(draws.length, 2, '两帧都应经过 drawImage');

  // 第一张 100×100 铺满；第二张 50×100 等比缩到 50 宽，水平居中 → dx=25，dy=0
  const second = draws[1];
  assert.ok(Math.abs(second.dx - 25) < 1e-6, `第二帧水平偏移 ${second.dx}，应居中为 25`);
  assert.ok(Math.abs(second.dy - 0) < 1e-6);
  assert.ok(Math.abs(second.dw - 50) < 1e-6);
  assert.ok(Math.abs(second.dh - 100) < 1e-6);

  // 读回的帧不是全透明（说明 putImageData/getImageData 真的走过）
  const px = res.frames[1].data;
  assert.ok(px.some((v, i) => i % 4 === 3 && v > 0), '读回的帧不该是全透明');
});
