/**
 * 交互层验收：弹窗语义、全局快捷键隔离、编码取消、导入提示、手机布局、
 * 语义色对比度与触控热区。这些都是「界面行为」层面的回归，和画质/体积无关，
 * 所以单独一个脚本，跑得快（不编大文件）。
 */
import { chromium } from 'playwright-core';
import { useProMode } from './lib-mode.mjs';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const say = (s) => console.log(s);

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await useProMode(ctx);
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text().slice(0, 160)));

const wait = (ms) => page.waitForTimeout(ms);
const dialogRole = (sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    return {
      role: el.getAttribute('role'),
      modal: el.getAttribute('aria-modal'),
      labelledby: el.getAttribute('aria-labelledby'),
      title: el.getAttribute('aria-labelledby')
        ? document.getElementById(el.getAttribute('aria-labelledby'))?.textContent
        : null,
    };
  }, sel);

await page.goto('http://localhost:3000/#editor', { waitUntil: 'networkidle' });
await wait(700);

/* ============ 1. 弹窗语义 / Escape / 焦点还原 ============ */
say('===== 1. 弹窗语义 + Escape + 焦点还原 =====');
const exportBtn = page.locator('.appbar button', { hasText: '导出 GIF' });
await exportBtn.click();
await wait(350);
say(`  导出弹窗：${JSON.stringify(await dialogRole('.export-modal'))}`);
const focusedInDialog = await page.evaluate(() => !!document.activeElement?.closest('.modal'));
say(`  打开后焦点在弹窗内：${focusedInDialog ? '✅' : '❌'}`);
await page.keyboard.press('Escape');
await wait(350);
say(`  Escape 后弹窗关闭：${(await page.locator('.export-modal').count()) === 0 ? '✅' : '❌'}`);
const focusBack = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 12));
say(`  焦点回到触发按钮：${focusBack?.includes('导出 GIF') ? '✅ ' + focusBack : '❌ ' + focusBack}`);

for (const [name, open, sel] of [
  ['模板', () => page.locator('.appbar button', { hasText: '模板' }).click(), '.template-modal'],
  ['导入素材', () => page.locator('.appbar button', { hasText: '导入素材' }).click(), '.import-modal'],
  ['快捷键', () => page.locator('.appbar button[aria-label="键盘快捷键"]').click(), '.shortcut-modal'],
]) {
  await open();
  await wait(300);
  const info = await dialogRole(sel);
  say(`  ${name}弹窗：role=${info?.role} modal=${info?.modal} title=${info?.title}`);
  await page.keyboard.press('Escape');
  await wait(300);
}

/* ============ 2. 快捷键不穿透弹窗 ============ */
say('');
say('===== 2. 弹窗打开时 Delete / 空格不作用于画布 =====');
await page.locator('.add-btn', { hasText: '文字' }).click();
await wait(350);
const layersBefore = await page.locator('.layer-item').count();
await page.locator('.appbar button', { hasText: '导出 GIF' }).click();
await wait(350);
await page.keyboard.press('Delete');
await wait(250);
await page.keyboard.press('Space');
await wait(250);
const layersInModal = await page.locator('.layer-item').count();
const playState = await page.locator('.timeline-controls button').first().getAttribute('aria-label');
await page.keyboard.press('Escape');
await wait(300);
say(`  弹窗内按 Delete：图层 ${layersBefore} → ${layersInModal} ${layersInModal === layersBefore ? '✅' : '❌ 被删了'}`);
say(`  弹窗内按空格：播放按钮 aria-label = ${playState} ${playState === '播放' ? '✅ 没开始播' : '❌ 穿透了'}`);

/* ============ 3. 取消编码 ============ */
say('');
say('===== 3. 编码可取消，取消后能重新编码 =====');
await page.locator('.appbar button', { hasText: '导出 GIF' }).click();
await wait(350);
await page.locator('.export-modal button', { hasText: '开始编码' }).click();
// 等到真的进入 running
await page.waitForSelector('.export-modal .progress-bar', { timeout: 15000 });
say('  已进入编码中（进度条出现）');
say(`  编码中关闭按钮文案：${await page.locator('.export-modal .modal-head button').innerText()}`);
const t0 = Date.now();
await page.locator('.export-modal button', { hasText: '取消编码' }).first().click();
await page.waitForSelector('.export-modal button:has-text("开始编码")', { timeout: 8000 });
say(`  点取消后 ${((Date.now() - t0) / 1000).toFixed(2)}s 回到「开始编码」 ✅`);
say(`  取消后有无错误框：${(await page.locator('.export-modal .error-box').count()) ? '❌ 有' : '✅ 无'}`);

// 取消后立刻重新编码：验证 Worker 被重建、还能正常出结果
await page.locator('.export-modal button', { hasText: '开始编码' }).click();
await page.waitForSelector('.export-modal .report-row', { timeout: 90000 });
const report = await page.locator('.export-modal .report').innerText();
say(`  重新编码成功：${report.replace(/\s+/g, ' ').slice(0, 90)}`);
const previewSrc = await page.locator('.export-modal .gif-preview img').getAttribute('src').catch(() => null);
say(`  预览图已生成：${previewSrc ? '✅' : '❌'}`);
await page.keyboard.press('Escape');
await wait(300);

/* ============ 4. 导入不改写画布时长 ============ */
say('');
say('===== 4. 导入短素材不截断原画布时长 =====');
const beforeDur = (await page.locator('.time-readout').innerText()).replace(/\s+/g, ' ');
say(`  导入前时间轴：${beforeDur}`);
await page.locator('.appbar button', { hasText: '导入素材' }).click();
await wait(400);
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
await page.locator('.import-modal input[type=file]').first().setInputFiles({
  name: 'tiny.gif',
  mimeType: 'image/gif',
  buffer: gif,
});
await wait(2000);
const durationNote = await page.locator('.import-modal .note-box').allInnerTexts();
say(`  导入面板时长提示：${durationNote.join(' | ') || '(无)'}`);
await page.locator('.import-modal button', { hasText: '导入到画布' }).click();
await wait(800);
const afterDur = (await page.locator('.time-readout').innerText()).replace(/\s+/g, ' ');
say(`  导入后时间轴：${afterDur} ${afterDur.includes('/ 3.00s') ? '✅ 未被截短' : '❌ 被改写'}`);

/* ============ 5. 图片导入失败不静默 + 单张失败不中断 ============ */
say('');
say('===== 5. 图片导入失败有提示、不中断整批 =====');
// 1x1 透明 PNG
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);
const layerBeforeImg = await page.locator('.layer-item').count();
const chooserPromise = page.waitForEvent('filechooser');
await page.locator('.add-btn', { hasText: '图片' }).click();
const chooser = await chooserPromise;
await chooser.setFiles([
  { name: 'good.png', mimeType: 'image/png', buffer: png },
  { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
]);
await wait(1200);
const toast = await page.locator('.toast').innerText().catch(() => '(无)');
const layerAfterImg = await page.locator('.layer-item').count();
say(`  提示：${toast}`);
say(`  图层：${layerBeforeImg} → ${layerAfterImg} ${layerAfterImg === layerBeforeImg + 1 ? '✅ 好图仍导入' : '❌'}`);
say(`  是否说明失败：${/失败/.test(toast) ? '✅' : '❌'}`);

/* ============ 6. 手机端三栏改面板切换 ============ */
say('');
say('===== 6. 手机端：内容 / 画布 / 属性 切换 =====');
const mob = await ctx.newPage();
await mob.setViewportSize({ width: 430, height: 900 });
await mob.goto('http://localhost:3000/#editor', { waitUntil: 'networkidle' });
await mob.waitForTimeout(700);
const tabsVisible = await mob.locator('.mobile-tabs').isVisible();
say(`  面板切换条可见：${tabsVisible ? '✅' : '❌'}`);
const panelState = async () =>
  mob.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      content: !!q('.left-panel')?.getClientRects().length,
      canvas: !!q('.center-col')?.getClientRects().length,
      props: !!q('.right-panel')?.getClientRects().length,
      docW: document.documentElement.scrollWidth,
      winW: window.innerWidth,
    };
  });
say(`  默认：${JSON.stringify(await panelState())}`);
await mob.locator('.mobile-tab', { hasText: '画布' }).click();
await mob.waitForTimeout(300);
say(`  点画布：${JSON.stringify(await panelState())}`);
await mob.locator('.mobile-tab', { hasText: '属性' }).click();
await mob.waitForTimeout(300);
const ps = await panelState();
say(`  点属性：${JSON.stringify(ps)}`);
say(`  无横向溢出：${ps.docW <= ps.winW + 1 ? '✅' : '❌'}`);
await mob.close();

/* ============ 7. 对比度 / 热区 / 减少动态 ============ */
say('');
say('===== 7. 语义色对比度 / 控件热区 / 减少动态 =====');
const contrast = await page.evaluate(() => {
  const read = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const lum = (hex) => {
    const n = hex.replace('#', '');
    const c = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
    const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const bg = read('--bg');
  return {
    accent2: { v: read('--accent-2'), onWhite: ratio(read('--accent-2'), '#ffffff') },
    good: { v: read('--good'), onWhite: ratio(read('--good'), '#ffffff') },
    warn: { v: read('--warn'), onWhite: ratio(read('--warn'), '#ffffff') },
    line: { v: read('--line-strong'), onBg: ratio(read('--line-strong'), bg), onWhite: ratio(read('--line-strong'), '#ffffff') },
  };
});
say(`  accent-2 ${contrast.accent2.v} 对白底 ${contrast.accent2.onWhite.toFixed(2)}:1 ${contrast.accent2.onWhite >= 4.5 ? '✅' : '❌'}`);
say(`  good     ${contrast.good.v} 对白底 ${contrast.good.onWhite.toFixed(2)}:1 ${contrast.good.onWhite >= 4.5 ? '✅' : '❌'}`);
say(`  warn     ${contrast.warn.v} 对白底 ${contrast.warn.onWhite.toFixed(2)}:1 ${contrast.warn.onWhite >= 4.5 ? '✅' : '❌'}`);
say(`  line     ${contrast.line.v} 对 bg ${contrast.line.onBg.toFixed(2)}:1 / 对白 ${contrast.line.onWhite.toFixed(2)}:1 ${contrast.line.onBg >= 3 ? '✅' : '❌'}`);

const cb = await (async () => {
  // 复选框只在导出面板里（自动压到上限）出现
  await page.locator('.appbar button', { hasText: '导出 GIF' }).click();
  await wait(350);
  const box = await page.locator('input[type=checkbox]').first().boundingBox().catch(() => null);
  await page.keyboard.press('Escape');
  await wait(250);
  return box;
})();
say(`  复选框热区：${cb ? `${cb.width}×${cb.height}` : '(本页无)'} ${cb && cb.width >= 24 && cb.height >= 24 ? '✅' : '❌'}`);

// 打开动画，检查关键帧圆点热区
const textLayer = page.locator('.layer-item').filter({ hasText: '文字' }).first();
if (await textLayer.count()) await textLayer.click();
const animBtn = page.locator('.right-panel button', { hasText: '启用动画' });
if (await animBtn.count()) {
  await animBtn.first().click();
  await wait(400);
}
const kf = await page.locator('.kf-dot').first().boundingBox().catch(() => null);
say(`  关键帧圆点热区：${kf ? `${kf.width}×${kf.height}` : '(未生成)'} ${kf && kf.width >= 24 && kf.height >= 24 ? '✅' : '❌'}`);

await page.emulateMedia({ reducedMotion: 'reduce' });
await wait(200);
const trans = await page.evaluate(() => {
  const el = document.querySelector('.btn');
  return el ? getComputedStyle(el).transitionDuration : null;
});
const secs = String(trans).split(',').map((s) => parseFloat(s));
say(`  prefers-reduced-motion 下 transition：${trans} ${secs.every((n) => !Number.isFinite(n) || n <= 0.01) ? '✅' : '❌'}`);
await page.emulateMedia({ reducedMotion: 'no-preference' });

/* ============ 8. 属性面板可拖宽 ============ */
say('');
say('===== 8. 属性面板宽度可拖、可记住、有上限 =====');
const panelW = () =>
  page.locator('.right-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));
const w0 = await panelW();
say(`  默认宽度：${w0}px ${w0 >= 300 ? '✅ 不再是 268px 的挤压宽度' : '❌'}`);

const handle = await page.locator('.col-resizer').boundingBox();
say(`  拖拽条热区：${handle ? `${Math.round(handle.width)}×${Math.round(handle.height)}` : '(无)'} ${handle && handle.width >= 6 ? '✅' : '❌'}`);
await page.mouse.move(handle.x + handle.width / 2, handle.y + 200);
await page.mouse.down();
await page.mouse.move(handle.x + handle.width / 2 - 60, handle.y + 200, { steps: 6 });
await page.mouse.up();
await wait(200);
const w1 = await panelW();
say(`  向左拖 60px：${w0} → ${w1}px ${w1 > w0 + 40 ? '✅ 变宽' : '❌'}`);

await page.reload({ waitUntil: 'networkidle' });
await wait(600);
const w2 = await panelW();
say(`  刷新后保持：${w2}px ${Math.abs(w2 - w1) <= 2 ? '✅' : '❌'}`);

await page.locator('.col-resizer').dblclick();
await wait(200);
const w3 = await panelW();
say(`  双击恢复默认：${w3}px ${Math.abs(w3 - w0) <= 2 ? '✅' : '❌'}`);

// 极端拖拽不能把画布挤没
const h2 = await page.locator('.col-resizer').boundingBox();
await page.mouse.move(h2.x + h2.width / 2, h2.y + 200);
await page.mouse.down();
await page.mouse.move(120, h2.y + 200, { steps: 8 });
await page.mouse.up();
await wait(200);
const extreme = await page.evaluate(() => ({
  right: Math.round(document.querySelector('.right-panel').getBoundingClientRect().width),
  center: Math.round(document.querySelector('.center-col').getBoundingClientRect().width),
}));
say(`  拖到最左：右栏 ${extreme.right}px / 画布 ${extreme.center}px ${extreme.center > 320 ? '✅ 画布仍可用' : '❌ 画布被挤没'}`);
await page.locator('.col-resizer').click();
await page.keyboard.press('Home');
await wait(200);

say('');
say('错误: ' + (errs.length ? errs.join(' | ') : '无'));
await browser.close();
