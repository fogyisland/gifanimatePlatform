/**
 * 素材登记（assets.ts）：体积格式化与超大图缩放。
 *
 * `formatBytes` 的输出去到导出面板的「上限 / 余量 / 超出」提示，
 * 单位或小数位错了会让用户对着 2.00 MB 的文件以为没超 10MB 限制。
 * `loadImageAsset` 负责把用户图片压到安全尺寸：4096 以上不缩，
 * 之后整条管线（渲染、质检、编码）都会按那个尺寸吃内存。
 */
import './../shim';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, loadImageAsset, loadAssetFromDataUrl } from '../../../src/lib/assets';

const g = globalThis as unknown as Record<string, unknown>;
const origCreateImageBitmap = g.createImageBitmap;
const origFetch = g.fetch;

type BitmapSize = { width: number; height: number };

/** 被测代码传进来的 Bitmap / File 没有尺寸信息，这里用 WeakMap 记一份 */
const sizes = new WeakMap<object, BitmapSize>();
/** 记录每次缩放请求，便于断言「确实按比例缩了」 */
const resizeLog: Array<{ from: BitmapSize; to: BitmapSize }> = [];

g.createImageBitmap = (src: object, opts?: { resizeWidth?: number; resizeHeight?: number }) => {
  const from = sizes.get(src) ?? { width: 64, height: 64 };
  const isResize = !!opts?.resizeWidth;
  if (isResize) resizeLog.push({ from, to: { width: opts!.resizeWidth!, height: opts!.resizeHeight! } });
  const bmp = { width: opts?.resizeWidth ?? from.width, height: opts?.resizeHeight ?? from.height, close() {} };
  sizes.set(bmp, { width: bmp.width, height: bmp.height });
  return Promise.resolve(bmp);
};

after(() => {
  if (origCreateImageBitmap === undefined) delete g.createImageBitmap;
  else g.createImageBitmap = origCreateImageBitmap;
});

/** 造一个带尺寸的假 File（size 由真实字节数决定，Blob 的 size 只读） */
function fakeFile(name: string, type: string, w: number, h: number, bytes = 1234): File {
  const f = new File([new Uint8Array(bytes)], name, { type });
  sizes.set(f, { width: w, height: h });
  return f;
}

test('formatBytes：三个量级各自用 B / KB / MB，边界不超出', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1), '1 B');
  assert.equal(formatBytes(1023), '1023 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(1024 * 1024 - 1), '1024.0 KB');
  assert.equal(formatBytes(1024 * 1024), '1.00 MB');
  assert.equal(formatBytes(10 * 1024 * 1024), '10.00 MB');
});

test('formatBytes：平台上限显示成整数值（微信 500KB 不该显示 0.49 MB）', () => {
  assert.equal(formatBytes(500 * 1024), '500.0 KB');
  assert.equal(formatBytes(100 * 1024), '100.0 KB');
});

test('formatBytes：小数位固定，不会因取整丢掉 0（读数要对齐）', () => {
  assert.match(formatBytes(1100), /\d\.\d KB/);
  assert.match(formatBytes(2.5 * 1024 * 1024), /\d\.\d\d MB/);
});

test('formatBytes：整数字节数不会出现 0.0 KB 这类空读数', () => {
  assert.equal(formatBytes(0), '0 B');
  // 0~1023 一律按 B 显示，不提前跳单位
  for (const n of [1, 500, 1023]) assert.match(formatBytes(n), /^\d+ B$/);
});

test('loadImageAsset：普通尺寸不触发缩放，名称去掉扩展名', async () => {
  resizeLog.length = 0;
  const asset = await loadImageAsset(fakeFile('封面图.final.png', 'image/png', 800, 600));
  assert.equal(asset.width, 800);
  assert.equal(asset.height, 600);
  assert.equal(asset.name, '封面图.final', '只去掉最后一段扩展名');
  assert.equal(asset.type, 'image/png');
  assert.equal(asset.bytes, 1234, 'bytes 应是原始文件大小，不是帧内存');
  assert.equal(resizeLog.length, 0, '4096 以内不该缩放');
});

test('loadImageAsset：4096 以上等比缩到长边 4096（否则渲染会吃爆内存）', async () => {
  resizeLog.length = 0;
  const asset = await loadImageAsset(fakeFile('big.jpg', 'image/jpeg', 8000, 4000));
  assert.equal(resizeLog.length, 1, '应当只缩放一次');
  assert.equal(Math.max(asset.width, asset.height), 4096);
  assert.ok(Math.abs(asset.width / asset.height - 2) < 0.01, '宽高比要保住');
});

test('loadImageAsset：4096 恰好等于上限时不缩放（边界不该多缩一圈）', async () => {
  resizeLog.length = 0;
  const asset = await loadImageAsset(fakeFile('edge.png', 'image/png', 4096, 2048));
  assert.equal(resizeLog.length, 0);
  assert.equal(asset.width, 4096);
  assert.equal(asset.height, 2048);
});

test('loadImageAsset：缩放的输出尺寸不超上限且是整数', async () => {
  const asset = await loadImageAsset(fakeFile('tall.png', 'image/png', 1000, 5000));
  assert.equal(Math.max(asset.width, asset.height), 4096);
  assert.ok(Number.isInteger(asset.width) && Number.isInteger(asset.height));
});

test('loadImageAsset：没有 MIME 时类型回落 image/*（不能变成空串）', async () => {
  const asset = await loadImageAsset(fakeFile('unknown.bmp', '', 100, 100));
  assert.equal(asset.type, 'image/*');
});

test('loadImageAsset：每次生成独立 id（同一个文件两次导入不能撞 key）', async () => {
  const a = await loadImageAsset(fakeFile('a.png', 'image/png', 10, 10));
  const b = await loadImageAsset(fakeFile('a.png', 'image/png', 10, 10));
  assert.notEqual(a.id, b.id);
  assert.match(a.id, /^asset_/);
});

test('loadAssetFromDataUrl：走 fetch → blob → File → 位图，返回可用素材', async () => {
  g.fetch = () =>
    Promise.resolve({
      blob: () => Promise.resolve(new Blob([new Uint8Array(321)], { type: 'image/png' })),
    });

  try {
    const asset = await loadAssetFromDataUrl('data:image/png;base64,AAAA', '粘贴图');
    assert.equal(asset.name, '粘贴图');
    assert.equal(asset.width, 64);
    assert.equal(asset.height, 64);
    assert.equal(asset.type, 'image/png');
    assert.equal(asset.bytes, 321, 'bytes 来自 blob 的真实大小');
  } finally {
    if (origFetch === undefined) delete g.fetch;
    else g.fetch = origFetch;
  }
});

test('loadAssetFromDataUrl：默认名称是「粘贴图片」，不是空串', async () => {
  g.fetch = () => Promise.resolve({ blob: () => Promise.resolve(new Blob([new Uint8Array(1)], { type: 'image/png' })) });
  try {
    const asset = await loadAssetFromDataUrl('data:,');
    assert.ok(asset.name.length > 0);
  } finally {
    if (origFetch === undefined) delete g.fetch;
    else g.fetch = origFetch;
  }
});
