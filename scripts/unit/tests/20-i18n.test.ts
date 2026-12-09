/**
 * 双语词典完整性。
 *
 * 约定是「中文原文当键，英文词典负责翻译」。缺词条不会崩（回退中文），
 * 但英文界面会出现中英混排，这是验收里明确不允许的。
 *
 * 这里用静态扫描源码的方式找出所有 tr() 调用，逐个核对是否在 EN 里有词条。
 * 比运行时抓 warn 更可靠：运行时要真的点到那个界面才会触发。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EN } from '../../../src/lib/dict-en';

const root = findRoot(resolve(import.meta.dirname));
const srcDir = join(root, 'src');

/** 从测试产物所在的 tmp/unit 往上找 package.json，别硬编码层数 */
function findRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 6; i++) {
    try {
      if (existsSync(join(dir, 'package.json'))) return dir;
    } catch {
      /* 继续往上找 */
    }
    const up = resolve(dir, '..');
    if (up === dir) break;
    dir = up;
  }
  throw new Error(`从 ${start} 往上找不到项目根目录`);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(p) && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** 把源码里的转义序列还原成真正的字符（词典里存的是真实换行，不是 \n 两个字符） */
function unescape(lit: string): string {
  return lit.replace(/\\(n|r|t|\\|'|"|`)/g, (_, c: string) =>
    c === 'n' ? '\n' : c === 'r' ? '\r' : c === 't' ? '\t' : c
  );
}
function trKeysOf(code: string): string[] {
  const keys: string[] = [];
  // 逐个 tr( 调用向后扫，取出第一个实参若是字符串字面量
  let i = 0;
  while ((i = code.indexOf('tr(', i)) >= 0) {
    // 排除 mytr( / attr( 之类
    const prev = code[i - 1];
    if (prev && /[A-Za-z0-9_$.]/.test(prev)) {
      i += 3;
      continue;
    }
    let j = i + 3;
    while (code[j] === ' ' || code[j] === '\n') j++;
    const q = code[j];
    if (q === "'" || q === '"') {
      let k = j + 1;
      let s = '';
      while (k < code.length && code[k] !== q) {
        if (code[k] === '\\') {
          s += code[k] + code[k + 1];
          k += 2;
          continue;
        }
        s += code[k];
        k++;
      }
      keys.push(unescape(s));
    } else if (q === '`') {
      // 模板字符串：取静态前缀（到第一个 ${ 为止），以及含插值的整段
      let k = j + 1;
      let s = '';
      const holes: string[] = [];
      while (k < code.length && code[k] !== '`') {
        if (code[k] === '\\') {
          s += code[k] + code[k + 1];
          k += 2;
          continue;
        }
        if (code[k] === '$' && code[k + 1] === '{') {
          let depth = 1;
          let h = '';
          k += 2;
          while (k < code.length && depth > 0) {
            if (code[k] === '{') depth++;
            else if (code[k] === '}') depth--;
            if (depth > 0) h += code[k];
            k++;
          }
          holes.push(h);
          s += '{0}';
          continue;
        }
        s += code[k];
        k++;
      }
      void holes;
      keys.push(unescape(s));
    }
    i += 3;
  }
  return keys;
}

/** 收集源码里以中文原文出现在 EN 里查不到的键 */
function missingKeys(): Array<{ file: string; key: string }> {
  const dict = EN as Record<string, string>;
  const missing: Array<{ file: string; key: string }> = [];
  for (const file of walk(srcDir)) {
    if (file.endsWith('dict-en.ts')) continue;
    const code = readFileSync(file, 'utf8');
    for (const raw of trKeysOf(code)) {
      const key = raw;
      if (!/[^\x00-\x7F]/.test(key) && !(key in dict)) {
        // 纯 ASCII 的键多半是变量名误抓（如 tr(name)），跳过
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(dict, key)) continue;
      missing.push({ file: file.slice(root.length + 1), key });
    }
  }
  return missing;
}

test('源码里每个 tr() 字面量键都在英文词典里（英文界面不会中英混排）', () => {
  const missing = missingKeys();
  const uniq = [...new Set(missing.map((m) => `${m.file} :: ${m.key}`))];
  assert.equal(
    uniq.length,
    0,
    `缺 ${uniq.length} 条英文词条：\n${uniq.slice(0, 30).join('\n')}`
  );
});

test('词典里没有空译文（空串会让界面出现空白标签）', () => {
  const empty = Object.entries(EN).filter(([, v]) => !String(v).trim());
  assert.equal(empty.length, 0, `空译文: ${empty.map(([k]) => k).join(' / ')}`);
});

test('词典键都非空，且译文不是原样中文（漏译检测）', () => {
  const bad: string[] = [];
  for (const [k, v] of Object.entries(EN)) {
    assert.ok(k.length > 0, '存在空键');
    // 译文里若含中文，基本就是漏译（专有名词除外，白名单见下）
    if (/[\u4e00-\u9fff]/.test(String(v)) && !k.includes('原色 GIF 工坊')) {
      bad.push(`${k} → ${v}`);
    }
  }
  assert.equal(bad.length, 0, `疑似漏译 ${bad.length} 条:\n${bad.slice(0, 20).join('\n')}`);
});

test('占位符数量一致：译文里的 {n} 与原文一一对应', () => {
  const problems: string[] = [];
  for (const [k, v] of Object.entries(EN)) {
    const src = [...k.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort();
    const dst = [...String(v).matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort();
    if (src.length !== dst.length) {
      problems.push(`${k}: 原文 ${src.length} 个占位符，译文 ${dst.length} 个`);
      continue;
    }
    for (let i = 0; i < src.length; i++) {
      if (src[i] !== dst[i]) {
        problems.push(`${k}: 占位符编号不一致 {${src.join(',')}} vs {${dst.join(',')}}`);
        break;
      }
    }
  }
  assert.equal(problems.length, 0, problems.slice(0, 20).join('\n'));
});

test('词典规模：至少 600 条（覆盖率兜底）', () => {
  assert.ok(Object.keys(EN).length >= 600, `只有 ${Object.keys(EN).length} 条`);
});
