/**
 * 原色 GIF 工坊 —— Node.js 服务入口
 *
 * 为什么需要一个 Node 进程而不是纯静态托管：
 * 多线程 gifski（wasm-bindgen-rayon）依赖 SharedArrayBuffer，
 * 而浏览器只在「跨源隔离」的页面上开放 SharedArrayBuffer。
 * 这要求响应头同时带上 COOP/COEP —— 多数静态托管平台无法自定义响应头，
 * 所以这里用 Node 自己发。
 *
 * 职责很收敛：
 *   1. 托管 dist/ 静态资源（带内容哈希的 assets 走长缓存）
 *   2. 注入 COOP/COEP 响应头
 *   3. 提供 /healthz 与 /api/meta（给运维和前端展示运行时信息）
 *   4. 压缩传输、ETag、Range 请求
 *
 * 不承担图像处理：GIF 编解码全部发生在浏览器里，素材不出本机。
 */
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import {
  brotliCompress,
  gzip,
  constants as zlibConstants,
} from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  createCompressionCache,
  makeEtag,
  pickEncoding as pickEncodingFor,
  shouldVary,
} from './cache.mjs';

const brAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

/**
 * 解析监听端口。
 *
 * 部署平台（Railway / Render / Cloud Run / Heroku）会在运行时注入 PORT，
 * 所以默认值只在本地开发时生效。这里把非法值拦下来并给出可操作的提示：
 * 否则 PORT 写错时 Node 会抛 `options.port should be >= 0 and < 65536. Received NaN`，
 * 一大段堆栈，运维很难一眼看出是配置问题。
 *
 * 允许 0：语义是「由系统分配空闲端口」，容器编排里有时会这么用。
 */
function resolvePort(raw) {
  if (raw === undefined || raw === '') return { port: 3000, source: '默认' };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 65535) {
    console.error(
      `PORT 环境变量的值无效：${JSON.stringify(raw)}\n` +
        `应为 0~65535 的整数（例如 PORT=8080）。已改用默认端口 3000。`
    );
    return { port: 3000, source: '默认（PORT 无效）' };
  }
  return { port: n, source: 'PORT 环境变量' };
}

const { port: PORT, source: PORT_SOURCE } = resolvePort(process.env.PORT);
const HOST = process.env.HOST || '0.0.0.0';

/** 跨源隔离头：SharedArrayBuffer 的前提，也是 gifski 多线程的前提 */
const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** MIME 表：只列站点真正会用到的类型，避免引入依赖 */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/**
 * 压缩结果缓存 + 并发去重 + 协商规则，逻辑在 server/cache.mjs，单测可直接覆盖。
 *
 * 为什么值得缓存：`dist/assets/*` 的文件名带内容哈希，内容永不变化，
 * 「同一文件同一编码」的结果可以永久复用。不做缓存时，518KB 的入口 bundle
 * 每次请求都要重新 brotli：实测单次 29ms CPU，8 并发下吞吐只有 47 req/s，
 * 而纯静态读取能到 277 req/s。压缩是全站唯一的 CPU 热点。
 */
const zcache = createCompressionCache({ maxBytes: 200 * 1024 * 1024 });

/** 用缓存取压缩结果；未命中时真正执行压缩 */
async function compressWithCache(key, abs, encoding) {
  return zcache.getOrCompress(key, async () => {
    const raw = await readFile(abs);
    return encoding === 'br'
      ? brAsync(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 } })
      : gzipAsync(raw, { level: 6 });
  });
}

/** 版本标识：用 dist 里入口 bundle 的哈希，重启即变，方便确认部署是否生效 */
let buildId = 'dev';
async function resolveBuildId() {
  try {
    const html = await stat(join(DIST, 'index.html'));
    buildId = createHash('sha256')
      .update(`${html.size}-${html.mtimeMs}`)
      .digest('hex')
      .slice(0, 8);
  } catch {
    buildId = 'unbuilt';
  }
}

/* ---------------- 静态文件 ---------------- */

/** 把 URL 路径安全地映射到 dist 内的真实文件；越界一律拒绝 */
function resolvePath(urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null; // 非法百分号编码
  }
  if (rel.endsWith('/')) rel += 'index.html';

  const abs = join(DIST, normalize(rel).replace(/^([/\\])+/, ''));
  // 目录穿越防护：落点必须仍在 dist 之内
  if (abs !== DIST && !abs.startsWith(DIST + sep)) return null;
  return abs;
}

async function sendFile(req, res, abs, { spaFallback = false } = {}) {
  let info;
  try {
    info = await stat(abs);
    if (info.isDirectory()) {
      abs = join(abs, 'index.html');
      info = await stat(abs);
    }
  } catch {
    if (spaFallback) return sendFile(req, res, join(DIST, 'index.html'));
    return sendText(res, 404, 'Not Found');
  }

  const ext = extname(abs).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  // Vite 产物带内容哈希，可以长缓存；index.html 必须每次校验
  const immutable = abs.includes(`${sep}assets${sep}`) && /-[A-Za-z0-9_-]{8,}\./.test(abs);
  // 编码必须先于 ETag 决定：同一个文件在 br / gzip / identity 下是三种不同的「表示」，
  // 按 RFC 7232 必须各有各的 ETag。若共用同一个 ETag，客户端用 identity 的 ETag
  // 回源校验时，服务端会回 304 让它接着用缓存——但缓存里存的可能是压缩过的字节，
  // 解码时就对不上了。加编码后缀后，跨变体的 304 不可能发生。
  const encoding = pickEncoding(req, ext, info.size);
  const etag = makeEtag(info.size, info.mtimeMs, encoding);
  const vary = shouldVary(ext, info.size);

  const headers = {
    ...ISOLATION_HEADERS,
    'Content-Type': type,
    'Cache-Control': immutable
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=0, must-revalidate',
    ETag: etag,
    'Last-Modified': new Date(info.mtimeMs).toUTCString(),
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  if (vary) headers.Vary = 'Accept-Encoding';
  if (encoding) {
    headers['Content-Encoding'] = encoding;
    // 压缩后的响应不能按字节范围请求：Range 的偏移是相对原文件的，
    // 这里如实声明不支持，避免客户端按 Accept-Ranges: bytes 发起注定失败的续传。
    headers['Accept-Ranges'] = 'none';
    // 压缩前长度未知，不能沿用原文件 Content-Length（会让响应被截断）
    delete headers['Content-Length'];
  }

  // 条件请求：ETag 命中直接 304，省掉传输。此时 headers 已带上正确编码，
  // 304 与原 200 表示一致，客户端拿缓存补体不会串变体。
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }

  if (encoding) {
    // 带内容哈希的资源内容永不变化，压缩结果可以长期复用；其余（index.html）也缓存，
    // 靠 size+mtime 组成的 key 在文件更新时自然失效。
    const key = `${abs}:${encoding}:${info.size}:${Math.floor(info.mtimeMs)}`;
    const body = await compressWithCache(key, abs, encoding);
    headers['Content-Length'] = String(body.length);
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    return res.end(body);
  }

  // Range：非压缩路径才处理。wasm 首屏较大，断点续传对弱网部署有帮助。
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (m) {
      let start = m[1] === '' ? null : Number(m[1]);
      let end = m[2] === '' ? null : Number(m[2]);
      if (start === null && end !== null) {
        start = Math.max(0, info.size - end);
        end = info.size - 1;
      }
      start = start ?? 0;
      end = end === null ? info.size - 1 : Math.min(end, info.size - 1);
      if (start > end || start >= info.size) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` });
        return res.end();
      }
      res.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${info.size}`,
        'Content-Length': String(end - start + 1),
      });
      if (req.method === 'HEAD') return res.end();
      return pipeline(createReadStream(abs, { start, end }), res).catch(() => {});
    }
  }

  headers['Content-Length'] = String(info.size);
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  return pipeline(createReadStream(abs), res).catch(() => {});
}

function pickEncoding(req, ext, size) {
  return pickEncodingFor(req.headers['accept-encoding'], ext, size);
}

function sendText(res, status, body, type = 'text/plain; charset=utf-8') {
  const buf = Buffer.from(body);
  res.writeHead(status, {
    ...ISOLATION_HEADERS,
    'Content-Type': type,
    'Content-Length': String(buf.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(buf);
}

function sendJson(res, status, data) {
  sendText(res, status, JSON.stringify(data), 'application/json; charset=utf-8');
}

/* ---------------- 路由 ---------------- */

async function handle(req, res) {
  const started = process.hrtime.bigint();
  const url = req.url || '/';
  const pathName = url.split('?')[0];

  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const log = `${req.method} ${url} → ${res.statusCode} ${ms.toFixed(1)}ms`;
    if (res.statusCode >= 500) console.error(log);
    else if (res.statusCode >= 400) console.warn(log);
    else console.log(log);
  });

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...ISOLATION_HEADERS, Allow: 'GET, HEAD' });
    return res.end();
  }

  // 运维探针
  if (pathName === '/healthz') {
    return sendJson(res, 200, {
      ok: true,
      buildId,
      uptimeSec: Math.round(process.uptime()),
      node: process.version,
    });
  }

  // 前端启动时可读取的运行时元信息（不暴露任何内部路径）
  if (pathName === '/api/meta') {
    return sendJson(res, 200, {
      name: '原色 GIF 工坊',
      code: 'ColorTrue',
      buildId,
      coi: true,
      runtime: `Node.js ${process.version}`,
      // 压缩缓存与去重的累计计数：便于脚本断言「同一资源只压一次」，
      // 而不是靠测耗时猜测（耗时受机器负载影响，冷热混杂时不可作为依据）。
      compression: { ...zcache.stats, cachedBytes: zcache.bytes, entries: zcache.size },
    });
  }

  // 站点图标以内联 SVG 声明在 index.html 里，这里对浏览器的兜底请求直接回 204
  if (pathName === '/favicon.ico') {
    res.writeHead(204, { ...ISOLATION_HEADERS, 'Cache-Control': 'public, max-age=86400' });
    return res.end();
  }

  const abs = resolvePath(pathName);
  if (!abs) return sendText(res, 400, 'Bad Request');

  // 带扩展名的按文件找；无扩展名的路径交给 SPA 回落到 index.html
  const hasExt = extname(pathName) !== '';
  return sendFile(req, res, abs, { spaFallback: !hasExt });
}

/* ---------------- 启动 ---------------- */

async function main() {
  try {
    const s = await stat(join(DIST, 'index.html'));
    if (!s.isFile()) throw new Error('not a file');
  } catch {
    console.error('✗ 未找到 dist/index.html，请先执行：npm run build');
    process.exit(1);
  }

  await resolveBuildId();

  const server = createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error('请求处理失败:', err);
      if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
      else res.end();
    });
  });

  // 端口被占用是最常见的启动失败原因。原样抛堆栈的话，运维看到的是
  // `Error: listen EADDRINUSE`，很难立刻联想到是上一个实例还没退干净。
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `端口 ${PORT} 已被占用。\n` +
          `请先停掉占用该端口的进程，或换一个端口：PORT=8080 npm start\n` +
          `Windows 查占用：Get-NetTCPConnection -LocalPort ${PORT} | Select-Object OwningProcess`
      );
    } else if (err.code === 'EACCES') {
      console.error(`没有权限监听端口 ${PORT}（1024 以下需要管理员权限）。请换用更高的端口。`);
    } else {
      console.error('服务启动失败:', err.message);
    }
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    // 0.0.0.0 与 :: 都是「所有网卡」，展示时换成 localhost 才好点开
    const shown = HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
    const actual = server.address();
    const realPort = typeof actual === 'object' && actual ? actual.port : PORT;
    console.log(`原色 GIF 工坊已启动  http://${shown}:${realPort}`);
    console.log(`监听 ${HOST}:${realPort}（${PORT_SOURCE}）· 构建标识 ${buildId}`);
    console.log(`${process.version} · 跨源隔离已开启`);
  });

  // 容器/进程管理器发来的退出信号，给在途请求一点时间收尾
  const shutdown = (sig) => {
    console.log(`\n收到 ${sig}，正在关闭…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void main();