/**
 * 服务层验收：压缩 / 缓存 / Range / 条件请求 / 安全头。
 *
 * 需先启动服务：npm run serve 或 npm start
 * 可指向任意地址：BASE=http://localhost:5199 node scripts/server-check.mjs
 *
 * 这个脚本不依赖具体文件名：从 dist/ 里挑最大的 .js 与 .wasm 来测，
 * 所以每次构建换了内容哈希也照样能跑。
 * 断言的是「契约」而不是实现：解压后必须与磁盘文件逐字节一致，
 * 压缩响应不能同时声称支持 Range（两者的偏移语义冲突）。
 */
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const BASE = process.env.BASE || 'http://localhost:3000';

const parsed = new URL(BASE);
const mod = parsed.protocol === 'https:' ? https : http;
const PORT = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
const HOST = parsed.hostname;

function req(pathname, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const r = mod.request(
      { host: HOST, port: PORT, path: pathname, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) })
        );
      }
    );
    r.on('error', reject);
    r.end();
  });
}

/** 从 dist 里找指定扩展名中最大的文件 */
function biggest(ext) {
  const dir = path.join(DIST, 'assets');
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => ({ name: f, size: fs.statSync(path.join(dir, f)).size }))
    .sort((a, b) => b.size - a.size);
  if (!files.length) throw new Error(`dist/assets 里没有 ${ext} 文件，先跑 npm run build`);
  return { url: `/assets/${files[0].name}`, file: path.join(dir, files[0].name), size: files[0].size };
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('✗ 没有 dist/index.html，请先执行：npm run build');
  process.exit(1);
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

const bigJs = biggest('.js');
const bigWasm = biggest('.wasm');
const rawJs = fs.readFileSync(bigJs.file);
const rawWasm = fs.readFileSync(bigWasm.file);

// 先探一下服务是否在跑：否则第一条断言会抛 ECONNREFUSED 堆栈，
// 看上去像脚本坏了，而实际只是忘了启动服务。
try {
  await req('/healthz');
} catch (e) {
  console.error(`✗ 连不上 ${BASE}（${e.code || e.message}）`);
  console.error('  请先启动服务：npm run serve（或 npm start），再运行本脚本。');
  process.exit(1);
}

/* ---------- 压缩正确性 ---------- */

const brJs = await req(bigJs.url, { 'accept-encoding': 'br' });
check(
  'JS 用 brotli 压缩',
  brJs.headers['content-encoding'] === 'br',
  `${(brJs.body.length / 1024).toFixed(0)}KB / 原始 ${(rawJs.length / 1024).toFixed(0)}KB`
);
check(
  'JS 解压后与磁盘文件逐字节一致',
  Buffer.compare(zlib.brotliDecompressSync(brJs.body), rawJs) === 0,
  `${brJs.body.length} → ${rawJs.length}`
);
check(
  'Content-Length 等于压缩后长度（不是原文件长度）',
  Number(brJs.headers['content-length']) === brJs.body.length,
  `header=${brJs.headers['content-length']} body=${brJs.body.length}`
);
check('压缩响应带 Vary: Accept-Encoding', /accept-encoding/i.test(brJs.headers.vary || ''), brJs.headers.vary);
check(
  '压缩响应声明 Accept-Ranges: none',
  brJs.headers['accept-ranges'] === 'none',
  brJs.headers['accept-ranges']
);

const brWasm = await req(bigWasm.url, { 'accept-encoding': 'br, gzip' });
check(
  'wasm 被压缩（首屏最大的可压缩载荷）',
  brWasm.headers['content-encoding'] === 'br',
  `${(brWasm.body.length / 1024).toFixed(0)}KB / 原始 ${(rawWasm.length / 1024).toFixed(0)}KB`
);
check(
  'wasm 解压后与磁盘文件逐字节一致',
  Buffer.compare(zlib.brotliDecompressSync(brWasm.body), rawWasm) === 0
);

/* ---------- 未压缩路径：Range 仍然可用 ---------- */

const plainWasm = await req(bigWasm.url, { 'accept-encoding': 'identity' });
check(
  '不压缩时 wasm 支持 Range',
  plainWasm.headers['accept-ranges'] === 'bytes' && !plainWasm.headers['content-encoding']
);
const partial = await req(bigWasm.url, { 'accept-encoding': 'identity', range: 'bytes=0-1023' });
check(
  'Range 206 且首 1024 字节正确',
  partial.status === 206 &&
    partial.body.length === 1024 &&
    Buffer.compare(partial.body, rawWasm.subarray(0, 1024)) === 0,
  `status=${partial.status} bytes=${partial.body.length}`
);
const badRange = await req(bigWasm.url, { 'accept-encoding': 'identity', range: `bytes=${rawWasm.length + 10}-` });
check('越界 Range 返回 416', badRange.status === 416, String(badRange.status));
check(
  '未压缩的可压缩资源也带 Vary（缓存不会锁死变体）',
  /accept-encoding/i.test(plainWasm.headers.vary || ''),
  plainWasm.headers.vary || '缺失'
);

/* ---------- 条件请求 ---------- */

const first = await req(bigJs.url, { 'accept-encoding': 'br' });
const again = await req(bigJs.url, { 'accept-encoding': 'br', 'if-none-match': first.headers.etag });
check('ETag 命中返回 304 且无 body', again.status === 304 && again.body.length === 0, String(again.status));

// 同一文件的不同编码是不同表示，ETag 必须不同；否则客户端拿 identity 的 ETag
// 回源校验会得到 304，然后继续用缓存里那份压缩过的字节解码。
const idReq = await req(bigJs.url, { 'accept-encoding': 'identity' });
const gzReq = await req(bigJs.url, { 'accept-encoding': 'gzip' });
check(
  '不同内容编码的 ETag 互不相同',
  new Set([idReq.headers.etag, gzReq.headers.etag, first.headers.etag]).size === 3,
  `identity=${idReq.headers.etag} gzip=${gzReq.headers.etag} br=${first.headers.etag}`
);
check(
  '跨变体 ETag 不会误命中 304（拿身份编码的 ETag 请求压缩版）',
  (await req(bigJs.url, { 'accept-encoding': 'br', 'if-none-match': idReq.headers.etag })).status === 200
);

/* ---------- 压缩缓存生效（用服务端计数器断言，不依赖计时） ---------- */

// 计时随机器负载、JIT 预热、服务是否已被别处请求过而变：
// 跑了一阵的服务「首次也很快」是正常的，断言「首次明显慢于后续」会误报；
// 用绝对阈值判「够快」则在完全没有缓存的进程上也可能偶然通过。
// 服务端把压缩次数、缓存命中、去重命中都计数在 /api/meta 里，这里用前后差值断言，
// 结果与机器快慢无关。
const metaBefore = (await req('/api/meta')).body.toString('utf8');
const compressionBefore = JSON.parse(metaBefore).compression;

// 走 gzip 通道：前面的用例只请求过 br，缓存键含编码，所以这是真正的冷路径。
const times = [];
for (let i = 0; i < 4; i++) {
  const t = process.hrtime.bigint();
  await req(bigJs.url, { 'accept-encoding': 'gzip' });
  times.push(Number(process.hrtime.bigint() - t) / 1e6);
}
console.log(`  参考: gzip 通道 4 次耗时 ${times.map((x) => x.toFixed(1)).join(' / ')} ms`);

const after = JSON.parse((await req('/api/meta')).body.toString('utf8')).compression;
const dMiss = after.cacheMiss - compressionBefore.cacheMiss;
const dCompressed = after.compressed - compressionBefore.compressed;
const dHits = after.cacheHits - compressionBefore.cacheHits;
check(
  '同一资源重复请求不会重复压缩',
  dMiss <= 1 && dCompressed <= 1 && dHits >= 3,
  `新压缩 ${dCompressed} 次 / 未命中 ${dMiss} 次 / 命中 ${dHits} 次（${
    dMiss === 0 ? '该文件此前已入缓存' : '本次冷路径'
  }）`
);

// gzip 通道本身不能被缓存逻辑写坏：解压后必须与磁盘文件逐字节一致
const gz = await req(bigJs.url, { 'accept-encoding': 'gzip' });
check(
  'gzip 解压后与磁盘文件逐字节一致',
  Buffer.compare(zlib.gunzipSync(gz.body), rawJs) === 0,
  `${(gz.body.length / 1024).toFixed(0)}KB / 原始 ${(rawJs.length / 1024).toFixed(0)}KB`
);

/* ---------- 冷启动并发去重 ---------- */

// 缓存键含编码，前面 wasm 只走过 br 与 identity，所以 gzip 通道是真正的冷路径。
// 同时并发打 16 次：去重生效的话，最多只压缩一次，其余共享同一份结果。
// 用服务端计数器断言「压缩次数 ≤ 1」，这才是去重要解决的问题（重复压缩同一大文件）；
// 整轮里的去重命中次数取决于请求到达时序，可能有 14 次也可能 0 次（压缩太快），不做断言。
const compressionBeforeBurst = JSON.parse(
  (await req('/api/meta')).body.toString('utf8')
).compression;
const burst = await Promise.all(
  Array.from({ length: 16 }, () => req(bigWasm.url, { 'accept-encoding': 'gzip' }))
);
const afterBurst = JSON.parse((await req('/api/meta')).body.toString('utf8')).compression;
const burstCompressed = afterBurst.compressed - compressionBeforeBurst.compressed;
const burstDeduped = afterBurst.deduped - compressionBeforeBurst.deduped;
check(
  '并发冷请求 16 次结果一致',
  burst.every((r) => r.status === 200 && Buffer.compare(r.body, burst[0].body) === 0),
  `${burst[0].body.length} bytes, status=${burst[0].status}`
);
check(
  '并发冷请求最多只压缩一次',
  burstCompressed <= 1,
  burstCompressed === 1
    ? `压缩 1 次 / 其余 ${burstDeduped} 个请求共享同一份结果`
    : `该通道已被预热，本轮未触发压缩（去重路径由 CI 的冷启动覆盖）`
);
check(
  '并发响应的 Content-Length 与实体一致',
  burst.every((r) => Number(r.headers['content-length']) === r.body.length) &&
    Buffer.compare(zlib.gunzipSync(burst[0].body), rawWasm) === 0,
  `解压后 ${zlib.gunzipSync(burst[0].body).length} vs 磁盘 ${rawWasm.length}`
);

/* ---------- 头与路由 ---------- */

const html = await req('/', { 'accept-encoding': 'br' });
check('index.html 压缩且需每次校验', html.headers['content-encoding'] === 'br' && /max-age=0/.test(html.headers['cache-control'] || ''));
const head = await req(bigWasm.url, { 'accept-encoding': 'br' }, 'HEAD');
check(
  'HEAD 带长度无 body',
  Number(head.headers['content-length']) > 0 && head.body.length === 0,
  `len=${head.headers['content-length']}`
);
const health = await req('/healthz');
check('healthz 不压缩（小于 1KB 阈值）', !health.headers['content-encoding']);
check('所有响应带 COOP', (await req('/')).headers['cross-origin-opener-policy'] === 'same-origin');
check('所有响应带 COEP', (await req('/')).headers['cross-origin-embedder-policy'] === 'credentialless');
const miss = await req('/assets/definitely-missing.js');
check('缺失资源 404', miss.status === 404, String(miss.status));
const trav = await req('/../../package.json');
check('目录穿越未泄露 package.json', !trav.body.toString('utf8').includes('colortrue-gif-studio'), `status=${trav.status}`);

const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} / ${results.length}`);
if (failed.length) {
  console.error('失败：' + failed.map((f) => f.name).join('、'));
  process.exit(1);
}
