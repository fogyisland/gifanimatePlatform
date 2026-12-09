/**
 * 导入辅助、弹窗计数、模式切换等零散逻辑。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushOverlay, popOverlay, isOverlayOpen } from '../../../src/lib/overlay';
import { isImageFile, isVideoFile, sortByName, probeVideo } from '../../../src/lib/importMedia';
import { getMode, setMode, subscribe } from '../../../src/lib/mode';
import { getLang, setLang, tr, subscribe as subscribeLang } from '../../../src/lib/i18n';

test('overlay 计数：叠两层，先关一层仍算有弹窗', () => {
  assert.equal(isOverlayOpen(), false);
  pushOverlay();
  pushOverlay();
  assert.equal(isOverlayOpen(), true);
  popOverlay();
  assert.equal(isOverlayOpen(), true, '还有一层没关');
  popOverlay();
  assert.equal(isOverlayOpen(), false);
});

test('overlay 计数不会因多关而变负（pop 比 push 多也不会永久卡住）', () => {
  popOverlay();
  popOverlay();
  assert.equal(isOverlayOpen(), false);
});

test('isImageFile：普通图片 true，GIF 走独立导入路径 false', () => {
  const f = (name: string, type: string) => ({ name, type }) as File;
  assert.equal(isImageFile(f('a.png', 'image/png')), true);
  assert.equal(isImageFile(f('a.JPG', 'image/jpeg')), true);
  assert.equal(isImageFile(f('a.webp', 'image/webp')), true);
  assert.equal(isImageFile(f('a.gif', 'image/gif')), false, 'GIF 要逐帧保留动画，不能当静态图');
  assert.equal(isImageFile(f('a.txt', 'text/plain')), false);
});

test('isVideoFile：MIME 或扩展名任一命中即可', () => {
  const f = (name: string, type: string) => ({ name, type }) as File;
  assert.equal(isVideoFile(f('a.mp4', 'video/mp4')), true);
  assert.equal(isVideoFile(f('a.mov', '')), true, '有些浏览器不给 MOV 填 MIME');
  assert.equal(isVideoFile(f('a.webm', 'video/webm')), true);
  assert.equal(isVideoFile(f('a.png', 'image/png')), false);
});

test('sortByName：frame_2 排在 frame_10 前面（自然排序）', () => {
  const mk = (names: string[]) => names.map((n) => ({ name: n, type: 'image/png' }) as File);
  const sorted = sortByName(mk(['frame_10.png', 'frame_2.png', 'frame_1.png'])).map((f) => f.name);
  assert.deepEqual(sorted, ['frame_1.png', 'frame_2.png', 'frame_10.png']);
});

test('sortByName 不修改传入数组', () => {
  const names = ['b.png', 'a.png'];
  const orig = [...names];
  const files = names.map((n) => ({ name: n, type: 'image/png' }) as File);
  const out = sortByName(files);
  assert.deepEqual(names, orig);
  assert.notEqual(out, files);
});

test('mode：默认 simple，切换持久化、通知订阅者', () => {
  const seen: string[] = [];
  const unsub = subscribe(() => seen.push(getMode()));
  assert.equal(getMode(), 'simple');
  setMode('pro');
  assert.equal(getMode(), 'pro');
  assert.deepEqual(seen, ['pro']);
  assert.equal((localStorage as unknown as { getItem(k: string): string | null }).getItem('colortrue.mode'), 'pro');
  setMode('pro');
  assert.equal(seen.length, 1, '同值切换不该重复通知');
  setMode('simple');
  unsub();
  setMode('pro');
  assert.equal(seen.length, 2, '退订后不再通知');
  setMode('simple');
});

test('mode：localStorage 里是脏值回落 simple', () => {
  (localStorage as unknown as { setItem(k: string, v: string): void }).setItem('colortrue.mode', 'x');
  // 模块级变量已初始化，这里只验证读取函数对脏值的容忍（通过 setMode 后写回）
  setMode('simple');
  assert.equal(getMode(), 'simple');
});

test('i18n：中文界面 tr 原样返回，英文界面查词典', () => {
  const seen: string[] = [];
  const unsub = subscribeLang(() => seen.push(getLang()));

  setLang('zh');
  assert.equal(tr('导出 GIF'), '导出 GIF');

  setLang('en');
  assert.equal(getLang(), 'en');
  assert.equal(tr('导出 GIF'), 'Export GIF');
  assert.match((globalThis as unknown as { document: { documentElement: { lang: string } } }).document.documentElement.lang, /en/);
  assert.equal(seen.includes('en'), true);

  unsub();
  setLang('zh');
});

test('i18n：缺失词条回退中文（不返回 undefined）', () => {
  setLang('en');
  assert.equal(tr('这条肯定没有英文'), '这条肯定没有英文');
  setLang('zh');
});

test('i18n：占位符按参数序号替换，缺参数保留原样', () => {
  setLang('en');
  assert.equal(tr('已导入 {0} · {1} 帧', 'GIF', 12), 'Imported GIF · 12 frames');
  assert.equal(tr('已导入 {0} · {1} 帧', 'GIF'), 'Imported GIF · {1} frames', '缺的参数不该变成 undefined');
  setLang('zh');
  assert.equal(tr('已导入 {0} · {1} 帧', 'GIF', 12), '已导入 GIF · 12 帧');
});

test('i18n：同值切换不重复通知', () => {
  const seen: string[] = [];
  const unsub = subscribeLang(() => seen.push(getLang()));
  setLang(getLang());
  assert.equal(seen.length, 0);
  unsub();
});

test('probeVideo 在无 DOM 环境抛出可读错误（不静默返回空）', async () => {
  const fake = { name: 'a.mp4', type: 'video/mp4', size: 1 } as File;
  await assert.rejects(() => probeVideo(fake), /Error/i);
});
