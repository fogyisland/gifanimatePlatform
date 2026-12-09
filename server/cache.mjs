/**
 * 静态资源协商与压缩缓存的纯逻辑部分。
 *
 * 单独成模块的原因是：这段逻辑有真实的边界（LRU 淘汰、单条超上限、并发去重、
 * 编码与 ETag 的对应关系），而这些错误在浏览器里只表现为「偶发白屏 / wasm 加载失败」，
 * 极难从现象反推。抽出来之后可以直接在 `npm test` 里断言，不必起服务、不必联网。
 *
 * 模块本身不碰磁盘、不碰 HTTP：读文件与压缩由调用方注入，所以测试可以给出假的
 * compress 函数来观察「到底压了几次」。
 */

/** 压缩后体积可能反而变大的类型不在这里；小响应由 MIN_COMPRESS 挡掉 */
export const COMPRESSIBLE = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.map',
  '.wasm',
]);

/**
 * 小于这个字节数不压缩。
 * br 的固定头本身就有若干字节开销，小响应压完可能更大；1KB 是经验阈值。
 */
export const MIN_COMPRESS = 1024;

/**
 * 根据 Accept-Encoding 与文件类型挑压缩方式。
 * 返回 null 表示「按原样发送」，调用方据此决定是否走 Range。
 */
export function pickEncoding(acceptHeader, ext, size) {
  if (!COMPRESSIBLE.has(ext) || size < MIN_COMPRESS) return null;
  const accept = String(acceptHeader || '');
  if (/\bbr\b/.test(accept)) return 'br';
  if (/\bgzip\b/.test(accept)) return 'gzip';
  return null;
}

/**
 * ETag 必须区分内容编码。
 *
 * 同一个文件在 br / gzip / identity 下是三个不同的「表示」，按 RFC 7232 各有各的 ETag。
 * 若共用同一个值，客户端拿 identity 的 ETag 回源校验时服务端会回 304，
 * 让它继续用缓存——而缓存里可能是压缩过的字节，解码就对不上。
 * 这类 bug 只在「先请求未压缩版本、再请求压缩版本」时出现，很容易漏测。
 */
export function makeEtag(size, mtimeMs, encoding) {
  return `W/"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}-${encoding || 'id'}"`;
}

/**
 * 可压缩资源无论这次是否真的压缩，都要声明 Vary。
 *
 * 只在压缩响应上声明的话，共享缓存可能把「压缩版」当成唯一变体，
 * 之后发给只接受 identity 的客户端，它解不出来。
 */
export function shouldVary(ext, size) {
  return COMPRESSIBLE.has(ext) && size >= MIN_COMPRESS;
}

/**
 * 压缩结果缓存 + 进行中任务去重。
 *
 * 为什么按字节数而不是条目数限制容量：wasm 压缩后 121KB、CSS 压缩后 10KB，
 * 条目数上限会让少数大文件把大量小文件挤出去，命中率崩掉。
 *
 * @param {object} [opts]
 * @param {number} [opts.maxBytes] 容量上限
 */
export function createCompressionCache({ maxBytes = 200 * 1024 * 1024 } = {}) {
  /** key → { body, size }；Map 的插入序即 LRU 顺序 */
  const entries = new Map();
  const inflight = new Map();
  let bytes = 0;

  const stats = { cacheHits: 0, cacheMiss: 0, deduped: 0, compressed: 0 };

  function get(key) {
    const hit = entries.get(key);
    if (!hit) return null;
    // 命中即刷新顺序：删了再插，等于移到队尾
    entries.delete(key);
    entries.set(key, hit);
    return hit.body;
  }

  function set(key, body) {
    if (entries.has(key)) return;
    entries.set(key, { body, size: body.length });
    bytes += body.length;
    // 从最旧的开始淘汰，直到回到上限以下。
    // 跳过刚插入的 key：它在队尾，正常情况下轮不到；
    // 但它也可能就是「单条就超上限」的那一条，此时必须保留它——
    // 删掉它等于这次压缩白做，下一次请求又要重压。
    for (const [k, v] of entries) {
      if (bytes <= maxBytes) break;
      if (k === key) continue;
      entries.delete(k);
      bytes -= v.size;
    }
  }

  /**
   * 取压缩结果，必要时真正压缩。
   *
   * 并发去重：冷启动瞬间（新版本上线、缓存刚被清空）多个客户端会同时请求同一个
   * bundle；不去重会并行压 16 次同一份 518KB 数据。这里让首个请求真正执行
   * `compress()`，其余请求共享同一个 Promise。
   *
   * @param {string} key 缓存键，必须包含编码与文件版本
   * @param {() => Promise<Buffer> | Buffer} compress 真正执行压缩的函数
   */
  async function getOrCompress(key, compress) {
    const hit = get(key);
    if (hit) {
      stats.cacheHits++;
      return hit;
    }

    const running = inflight.get(key);
    if (running) {
      stats.deduped++;
      return running;
    }

    stats.cacheMiss++;
    // 注意：task 内部不能检查 inflight，否则首个请求会看到自己
    const task = (async () => {
      try {
        const body = await compress();
        stats.compressed++;
        set(key, body);
        return body;
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, task);
    return task;
  }

  return {
    getOrCompress,
    stats,
    get size() {
      return entries.size;
    },
    get bytes() {
      return bytes;
    },
    get inflightSize() {
      return inflight.size;
    },
    /** 仅测试用：清空 */
    clear() {
      entries.clear();
      inflight.clear();
      bytes = 0;
    },
  };
}
