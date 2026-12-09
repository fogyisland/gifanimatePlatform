/**
 * 单测跑法：npm test
 *
 * 为什么不用 vitest / jest：
 * 项目里已经装了 esbuild（Vite 的依赖），它能把 TS + ESM 打成 Node 可执行的单文件。
 * 再引一套测试框架只为跑纯函数，装包体积和配置成本都不划算；Node 自带的
 * `node --test` 已经提供断言、子进程隔离和 TAP 输出。
 *
 * 流程：每个 tests/*.test.ts 各自打成一个 .mjs（各自独立进程运行，
 * 模块级状态不会互相污染），再交给 node --test。
 */
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const testsDir = join(root, 'scripts/unit/tests');
const outDir = join(root, 'tmp/unit');

if (!existsSync(testsDir)) {
  console.error(`没有找到测试目录：${testsDir}`);
  process.exit(1);
}

const files = readdirSync(testsDir).filter((f) => f.endsWith('.test.ts'));
if (!files.length) {
  console.error('没有找到 *.test.ts');
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

let built;
try {
  built = await build({
    entryPoints: files.map((f) => join(testsDir, f)),
    outdir: outDir,
    outExtension: { '.js': '.mjs' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    // React / zustand 留在外部，由 Node 直接解析：和真实运行环境一致，
    // 打包它们反而拖慢每轮构建（单测只用到 store，不渲染组件）
    external: ['react', 'react-dom', 'zustand'],
    define: { 'import.meta.env.DEV': 'false' },
    logLevel: 'warning',
    sourcemap: 'inline',
  });
} catch (e) {
  console.error('构建测试失败：', e instanceof Error ? e.message : e);
  process.exit(1);
}

if (built.warnings.length) console.warn(built.warnings.map((w) => w.text).join('\n'));

const outFiles = files.map((f) => join(outDir, f.replace(/\.ts$/, '.mjs')));
const run = spawnSync(process.execPath, ['--test', ...outFiles], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: '' },
});

process.exit(run.status ?? 1);
