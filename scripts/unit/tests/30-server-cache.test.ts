/**
 * 服务端压缩缓存的逻辑测试。
 *
 * 这些用例覆盖的都是「在浏览器里表现为偶发故障」的边界：
 * LRU 淘汰把正在用的条目踢掉、单条超上限时把自己删掉、
 * 并发冷请求重复压缩、同一文件不同编码共用 ETag 导致串变体。
 * 它们不依赖磁盘和网络，压缩函数是假的，所以能精确数出「压了几次」。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPRESSIBLE,
  MIN_COMPRESS,
  createCompressionCache,
  makeEtag,
  pickEncoding,
  shouldVary,
} from '../../../server/cache.mjs';

/* ---------------- 协商 ---------------- */

test('pickEncoding：不支持的扩展名即便声明 br 也不压缩', () => {
  assert.equal(pickEncoding('br', '.png', 100_000), null);
  assert.equal(pickEncoding('br', '.gif', 100_000), null);
  assert.equal(pickEncoding('br', '.woff2', 100_000), null);
});

test('pickEncoding：小于阈值的可压缩资源不压缩（省不下字节还多一层解压）', () => {
  assert.equal(pickEncoding('br', '.js', MIN_COMPRESS - 1), null);
  assert.equal(pickEncoding('br', '.js', MIN_COMPRESS), 'br');
});

test('pickEncoding：同时支持 br 与 gzip 时优先 br', () => {
  assert.equal(pickEncoding('gzip, deflate, br', '.js', 100_000), 'br');
  assert.equal(pickEncoding('gzip, deflate', '.js', 100_000), 'gzip');
  assert.equal(pickEncoding('', '.js', 100_000), null);
});

test('pickEncoding：不接受任何编码时返回 null，而不是硬塞 gzip', () => {
  assert.equal(pickEncoding('identity', '.js', 100_000), null);
  assert.equal(pickEncoding(undefined, '.js', 100_000), null);
});

test('pickEncoding：浏览器真实 UA 头 "br;q=1, gzip;q=0.8" 也能识别 br', () => {
  assert.equal(pickEncoding('br;q=1, gzip;q=0.8, *;q=0.1', '.js', 100_000), 'br');
});

test('COMPRESSIBLE 必须包含 .wasm（gifski 引擎体积最大，不压就白丢 400KB）', () => {
  assert.equal(COMPRESSIBLE.has('.wasm'), true);
});

test('shouldVary：可压缩资源无论这次压没压都要带 Vary', () => {
  assert.equal(shouldVary('.js', 100_000), true);
  assert.equal(shouldVary('.wasm', 100_000), true);
  // 太小的可压缩类型本次不会压缩，但同一 URL 换个客户端就可能压，仍需 Vary
  assert.equal(shouldVary('.js', 10), false);
  assert.equal(shouldVary('.png', 100_000), false);
});

/* ---------------- ETag ---------------- */

test('makeEtag：同一文件不同编码必须给出不同 ETag', () => {
  const a = makeEtag(1000, 1_700_000_000_000, 'br');
  const b = makeEtag(1000, 1_700_000_000_000, 'gzip');
  const c = makeEtag(1000, 1_700_000_000_000, null);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.notEqual(b, c);
  assert.equal(c, makeEtag(1000, 1_700_000_000_000, undefined));
});

test('makeEtag：弱校验语法合法（W/"..."），内容或修改时间变化必须换值', () => {
  const etag = makeEtag(1000, 1_700_000_000_000, 'br');
  assert.match(etag, /^W\/"[0-9a-f]+-[0-9a-f]+-br"$/);
  assert.notEqual(etag, makeEtag(1001, 1_700_000_000_000, 'br'));
  assert.notEqual(etag, makeEtag(1000, 1_700_000_001_000, 'br'));
});

/* ---------------- 缓存 ---------------- */

test('缓存：第二次同 key 不再压缩，直接复用第一次的结果', async () => {
  const cache = createCompressionCache();
  let calls = 0;
  const compress = async () => {
    calls++;
    return Buffer.alloc(10, calls);
  };
  const first = await cache.getOrCompress('k', compress);
  const second = await cache.getOrCompress('k', compress);
  assert.equal(calls, 1, '同一 key 只应压一次');
  assert.equal(Buffer.compare(first, second), 0);
  assert.equal(cache.stats.cacheMiss, 1);
  assert.equal(cache.stats.cacheHits, 1);
});

test('缓存：不同 key 互不干扰（编码或文件版本不同是不同条目）', async () => {
  const cache = createCompressionCache();
  let calls = 0;
  const compress = async () => Buffer.alloc(10, ++calls);
  await cache.getOrCompress('a', compress);
  await cache.getOrCompress('b', compress);
  assert.equal(calls, 2);
  assert.equal(cache.size, 2);
});

test('缓存：并发请求同一 key 只压一次，其余共享同一个 Promise', async () => {
  const cache = createCompressionCache();
  let calls = 0;
  let release;
  const gate = new Promise((r) => (release = r));
  const compress = async () => {
    calls++;
    await gate;
    return Buffer.alloc(10, 7);
  };

  const tasks = Array.from({ length: 8 }, () => cache.getOrCompress('k', compress));
  // 让所有调用都先进入 inflight 再放行
  await Promise.resolve();
  release();
  const bodies = await Promise.all(tasks);

  assert.equal(calls, 1, '8 个并发只该压 1 次');
  assert.equal(cache.stats.deduped, 7, '其余 7 个应记为去重命中');
  assert.equal(bodies.length, 8);
  for (const b of bodies) assert.equal(b[0], 7);
  assert.equal(cache.inflightSize, 0, '完成后不能留下 inflight 残留');
});

test('缓存：压缩抛错后 inflight 必须清空，下一次能重新压（不能永久卡住）', async () => {
  const cache = createCompressionCache();
  let calls = 0;
  await assert.rejects(
    cache.getOrCompress('k', async () => {
      calls++;
      throw new Error('boom');
    })
  );
  assert.equal(cache.inflightSize, 0);
  const ok = await cache.getOrCompress('k', async () => {
    calls++;
    return Buffer.alloc(4, 1);
  });
  assert.equal(calls, 2);
  assert.equal(ok.length, 4);
});

test('缓存：按字节数淘汰最久未用的条目', async () => {
  const cache = createCompressionCache({ maxBytes: 100 });
  const mk = (n) => async () => Buffer.alloc(50, n);
  await cache.getOrCompress('a', mk(1));
  await cache.getOrCompress('b', mk(2));
  // 此时 100 字节，正好到上限
  assert.equal(cache.size, 2);
  // 再塞一个就要淘汰：a 最旧，应被踢掉
  await cache.getOrCompress('c', mk(3));
  assert.equal(cache.size, 2);
  assert.equal(cache.bytes, 100);

  // a 已被淘汰，重新访问必须重压
  let recompressed = false;
  await cache.getOrCompress('a', async () => {
    recompressed = true;
    return Buffer.alloc(50, 9);
  });
  assert.equal(recompressed, true);
});

test('缓存：命中会刷新 LRU 顺序（刚用过的不能被淘汰）', async () => {
  const cache = createCompressionCache({ maxBytes: 100 });
  const mk = (n) => async () => Buffer.alloc(50, n);
  await cache.getOrCompress('a', mk(1));
  await cache.getOrCompress('b', mk(2));
  // 命中 a，把 a 移到队尾
  await cache.getOrCompress('a', mk(1));
  // 塞 c，应淘汰 b 而不是 a
  await cache.getOrCompress('c', mk(3));
  assert.equal(cache.size, 2);
  let aRecompressed = false;
  await cache.getOrCompress('a', async () => {
    aRecompressed = true;
    return Buffer.alloc(50, 1);
  });
  assert.equal(aRecompressed, false, 'a 刚被用过，不该被淘汰');
});

test('缓存：单条就超过上限时保留它，不能自己把自己删掉', async () => {
  const cache = createCompressionCache({ maxBytes: 100 });
  const big = await cache.getOrCompress('big', async () => Buffer.alloc(500, 1));
  assert.equal(big.length, 500);
  assert.equal(cache.size, 1, '超限条目仍应在缓存里');
  // 再取一次不应重压
  let calls = 0;
  await cache.getOrCompress('big', async () => {
    calls++;
    return Buffer.alloc(500, 1);
  });
  assert.equal(calls, 0, '刚压完的超限条目应当可复用');
});

test('缓存：淘汰后字节计数与 entries 数量必须自洽', async () => {
  const cache = createCompressionCache({ maxBytes: 120 });
  for (let i = 0; i < 10; i++) {
    await cache.getOrCompress(`k${i}`, async () => Buffer.alloc(40, i));
  }
  // 40 字节 × 3 条 = 120，正好到上限
  assert.equal(cache.size, 3);
  assert.equal(cache.bytes, 120);
});

test('缓存：重复 set 同一 key 不会重复计字节（避免虚高把别的条目挤掉）', async () => {
  const cache = createCompressionCache({ maxBytes: 100 });
  const compress = async () => Buffer.alloc(50, 1);
  await cache.getOrCompress('a', compress);
  await cache.getOrCompress('b', compress);
  assert.equal(cache.bytes, 100);
  // 再请求 a，是命中而不是重压；字节数不变
  await cache.getOrCompress('a', compress);
  assert.equal(cache.bytes, 100);
  assert.equal(cache.size, 2);
});
