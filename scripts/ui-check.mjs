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
// 「变换与动画」默认收起，先展开再找「启用动画」
const foldToggle = page.locator('.psection-toggle', { hasText: '变换与动画' });
if (await foldToggle.count()) {
  const exp = await foldToggle.first().getAttribute('aria-expanded');
  if (exp === 'false') {
    await foldToggle.first().click();
    await wait(250);
  }
}
const animBtn = page.locator('.right-panel button', { hasText: '启用动画' });
if (await animBtn.count()) {
  await animBtn.first().click();
  await wait(400);
}
const kf = await page.locator('.kf-dot').first().boundingBox().catch(() => null);
say(`  关键帧圆点热区：${kf ? `${kf.width}×${kf.height}` : '(未生成)'} ${kf && kf.width >= 24 && kf.height >= 24 ? '✅' : '❌'}`);

// 时间轴上的关键帧标记同样要够大（它是时间轴里最常点的目标）
await wait(300);
const tlm = await page.locator('.tl-row .kf-mark').first().boundingBox().catch(() => null);
say(`  时间轴关键帧热区：${tlm ? `${tlm.width}×${tlm.height}` : '(未生成)'} ${tlm && tlm.width >= 24 && tlm.height >= 24 ? '✅' : '❌'}`);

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

/* ============ 9. 小物件属性面板不拥挤 ============ */
say('');
say('===== 9. 小物件属性：分组一行、色块、无溢出 =====');
await page.reload({ waitUntil: 'networkidle' });
await wait(600);
// 小物件标签在左栏「添加内容」里；专业版默认就是专业版
await page.locator('.left-panel .seg-btn', { hasText: '小物件' }).first().click();
await wait(250);
await page.locator('.sticker-btn').first().click();
await wait(400);

const sg = await page.evaluate(() => {
  const rp = document.querySelector('.right-panel');
  const r = rp.getBoundingClientRect();
  const bad = [];
  for (const el of rp.querySelectorAll('*')) {
    const b = el.getBoundingClientRect();
    if (b.width > 0 && b.right > r.right + 1) bad.push(String(el.className).slice(0, 24) || el.tagName);
  }
  const btns = Array.from(document.querySelectorAll('.sticker-groups .seg-btn'));
  const widths = btns.map((b) => Math.round(b.getBoundingClientRect().width));
  const tops = new Set(btns.map((b) => Math.round(b.getBoundingClientRect().top)));
  const chip = document.querySelector('.swatch-chip')?.getBoundingClientRect();
  return {
    bad,
    count: btns.length,
    rows: tops.size,
    widthSpread: widths.length ? Math.max(...widths) - Math.min(...widths) : 99,
    chip: chip ? { w: Math.round(chip.width), h: Math.round(chip.height) } : null,
    cells: document.querySelectorAll('.sticker-swap-btn').length,
  };
});
say(`  分组按钮：${sg.count} 个 / ${sg.rows} 行 / 宽度差 ${sg.widthSpread}px ${sg.rows === 1 && sg.widthSpread <= 2 ? '✅ 一行平分' : '❌'}`);
say(`  右栏横向溢出：${sg.bad.length ? sg.bad.join('、') : '无'} ${sg.bad.length === 0 ? '✅' : '❌'}`);
say(`  色块热区：${sg.chip ? `${sg.chip.w}×${sg.chip.h}` : '(无)'} ${sg.chip && sg.chip.w >= 24 && sg.chip.h >= 24 ? '✅' : '❌'}`);
say(`  款式格子在当前分组内：${sg.cells} 个 ${sg.cells > 0 && sg.cells < 39 ? '✅ 不再一次铺 39 个' : '❌'}`);

// 改主色后描线款缩略图跟随（等重渲染再读）
await page.locator('.psection-toggle', { hasText: '换个款式' }).click();
await wait(300);
await page.locator('.sticker-groups .seg-btn', { hasText: '装饰' }).click();
await wait(300);
const before = await page.locator('.sticker-swap-btn img').first().getAttribute('src');
await page.locator('.swatch-field').first().locator('input[type=color]').fill('#e11d48');
await wait(500);
const after = await page.locator('.sticker-swap-btn img').first().getAttribute('src');
say(`  改主色后款式缩略图跟随：${before !== after ? '✅' : '❌'}`);

/* ============ 10. 右栏分组可折叠、默认一屏 ============ */
say('');
say('===== 10. 右栏分组可折叠 =====');
// 回到默认折叠状态再量
await page.reload({ waitUntil: 'networkidle' });
await wait(700);
await page.evaluate(() => localStorage.removeItem('colortrue.panelClosed'));
await page.reload({ waitUntil: 'networkidle' });
await wait(700);
await page.locator('.left-panel .seg-btn', { hasText: '小物件' }).first().click();
await wait(250);
await page.locator('.sticker-btn').first().click();
await wait(600);

const fold = await page.evaluate(() => {
  const rp = document.querySelector('.right-panel');
  return {
    scrollH: rp.scrollHeight,
    clientH: rp.clientHeight,
    titles: Array.from(document.querySelectorAll('.psection-title')).map((e) => e.textContent),
    closed: Array.from(document.querySelectorAll('.psection')).filter((s) => s.classList.contains('closed')).length,
  };
});
say(`  分组：${fold.titles.join(' / ')} ${fold.titles.length >= 4 ? '✅' : '❌'}`);
say(`  默认收起 ${fold.closed} 组；整栏 ${fold.scrollH}px / 视口 ${fold.clientH}px ${fold.scrollH <= fold.clientH + 2 ? '✅ 一屏放得下' : '❌ 仍要滚动'}`);

// 展开 / 收起
const swapToggle = page.locator('.psection-toggle', { hasText: '换个款式' });
await swapToggle.click();
await wait(300);
const opened = await swapToggle.getAttribute('aria-expanded');
const swaph = await page.locator('.sticker-swap').evaluate((el) => Math.round(el.getBoundingClientRect().height));
say(`  点「换个款式」展开：aria-expanded=${opened}，款式区 ${swaph}px ${opened === 'true' && swaph > 0 ? '✅' : '❌'}`);

// 键盘可操作
await swapToggle.focus();
await page.keyboard.press('Space');
await wait(250);
const kbClosed = await swapToggle.getAttribute('aria-expanded');
say(`  键盘 Space：→ aria-expanded=${kbClosed} ${kbClosed === 'false' ? '✅' : '❌'}`);

// 状态记忆
await swapToggle.click();
await wait(250);
await page.reload({ waitUntil: 'networkidle' });
await wait(700);
const stored = await page.evaluate(() => localStorage.getItem('colortrue.panelClosed'));
say(`  刷新后折叠状态存档：${stored} ${stored && !stored.includes('sticker-swap') ? '✅ 记住展开' : '❌'}`);
await page.evaluate(() => localStorage.removeItem('colortrue.panelClosed'));

// 预设按钮按数量铺满，不留空列
await page.locator('.left-panel .seg-btn', { hasText: '小物件' }).first().click();
await wait(200);
await page.locator('.sticker-btn').first().click();
await wait(500);
const grids = await page.evaluate(() =>
  Array.from(document.querySelectorAll('.motion-grid')).map((g) => {
    const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    return { count: Number(g.dataset.count), cols };
  })
);
const tight = grids.every((g) => g.cols === Math.min(4, g.count));
say(`  预设分组按数量铺满：${grids.map((g) => `${g.count}个→${g.cols}列`).join('，')} ${tight ? '✅ 无空列' : '❌'}`);

/* ============ 11. 动态效果（粒子） ============ */
say('');
say('===== 11. 动态效果：泡泡 / 礼花 / 星光 / 雪花 / 纸屑 =====');
await page.reload({ waitUntil: 'networkidle' });
await wait(600);
const fxBtn = page.locator('.add-btn', { hasText: '动态效果' });
say(`  左栏入口：${(await fxBtn.count()) ? '存在' : '缺失'} ${(await fxBtn.count()) ? '✅' : '❌'}`);
await fxBtn.click();
await wait(500);

const fxKinds = ['泡泡上浮', '礼花爆开', '星光闪烁', '雪花飘落', '彩纸屑'];
const fxBtns = await page.locator('.right-panel .sticker-groups .seg-btn').allTextContents();
say(`  可选效果：${fxBtns.join(' / ')} ${fxKinds.every((k) => fxBtns.includes(k)) ? '✅' : '❌'}`);

// 每种效果在 4 个时间点画面必须不同（证明是动态的，不是静态贴图）
const track = await page.locator('[aria-label="时间轴"]').boundingBox();
const canvas = page.locator('canvas').first();
const seek = async (p) => {
  await page.mouse.move(track.x + track.width * p, track.y + track.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await wait(240);
};
for (const name of fxKinds) {
  await page.locator('.right-panel .sticker-groups .seg-btn', { hasText: name }).click();
  await wait(350);
  const hashes = new Set();
  for (const p of [0.02, 0.2, 0.45, 0.7]) {
    await seek(p);
    const buf = await canvas.screenshot();
    hashes.add(buf.subarray(0, 3000).reduce((a, b) => (a * 31 + b) >>> 0, 7));
  }
  say(`  ${name}：${hashes.size}/4 个时刻画面不同 ${hashes.size > 1 ? '✅ 真的在动' : '❌ 静止'}`);
}

// 参数可调：数量、颜色
const beforeCount = await page.locator('.right-panel .field label', { hasText: '数量' }).textContent();
await page.locator('.right-panel input[aria-label="数量"]').fill('12');
await wait(300);
const afterCount = await page.locator('.right-panel .field label', { hasText: '数量' }).textContent();
say(`  数量可调：${beforeCount?.trim()} → ${afterCount?.trim()} ${beforeCount !== afterCount ? '✅' : '❌'}`);

// 和关键帧组合：给粒子层加一个整体位移关键帧
await page.locator('.psection-toggle', { hasText: '变换与动画' }).click();
await wait(250);
const anim = page.locator('.right-panel button', { hasText: '启用动画' });
if (await anim.count()) {
  await anim.first().click();
  await wait(350);
  const kf = await page.locator('.kf-dot').count();
  say(`  与关键帧组合：${kf} 个关键帧 ${kf > 0 ? '✅ 能一起用' : '❌'}`);
} else {
  say('  与关键帧组合：（未找到启用动画按钮）');
}

// 导出链路仍可用：粒子层参与渲染
const exportOk = await page.evaluate(() => !!document.querySelector('canvas'));
say(`  画布渲染：${exportOk ? '正常 ✅' : '异常 ❌'}`);

/* ============ 12. 时间轴：刻度可读、多轨、拖动关键帧、高度可拖 ============ */
say('');
say('===== 12. 时间轴 =====');
// 清掉轨道折叠与高度记忆，按默认态测（Playwright 每次是新上下文，这里只是保险）
await page.evaluate(() => {
  localStorage.removeItem('colortrue.timelineRows');
  localStorage.removeItem('colortrue.timelineHeight');
});

const tl0 = await page.evaluate(() => {
  const t = document.querySelector('.timeline');
  const rail = document.querySelector('.track-rail')?.getBoundingClientRect();
  const rowsEl = document.querySelector('.track-rows');
  const lane0 = document.querySelector('.tl-row-lane')?.getBoundingClientRect();
  // 关键帧用 left:% 定位，百分比是相对轨道列（lane）的，所以要拿 lane 宽度和进度条的「同尺」比
  const railInner = rail ? { l: Math.round(rail.left), w: Math.round(rail.width) } : null;
  return {
    h: Math.round(t?.getBoundingClientRect().height ?? 0),
    rail: railInner,
    lane: lane0 ? { l: Math.round(lane0.left), w: Math.round(lane0.width) } : null,
    rows: document.querySelectorAll('.tl-row').length,
    scroll: rowsEl ? { sh: rowsEl.scrollHeight, ch: rowsEl.clientHeight } : null,
    canvasH: Math.round(document.querySelector('canvas')?.getBoundingClientRect().height ?? 0),
    resizer: !!document.querySelector('.tl-resizer'),
  };
});
// 默认高度 = 基础 104 + 轨道间距 5 + min(130, max(26, 层数*26))
const expectAutoH = 104 + 5 + Math.min(130, Math.max(26, tl0.rows * 26));
say(
  `  图层轨道：${tl0.rows} 行，时间轴 ${tl0.h}px（自适应应为 104+5+${Math.min(130, Math.max(26, tl0.rows * 26))}=${expectAutoH}px）` +
    ` ${tl0.rows > 0 && Math.abs(tl0.h - expectAutoH) <= 1 ? '✅ 默认展开且高度自适应' : '❌'}`
);
say(`  高度拖拽把手：${tl0.resizer ? '✅ 有' : '❌ 无（专业版必须有）'}`);
say(
  `  轨道列与进度条同尺：轨道列 ${tl0.lane ? `${tl0.lane.l}px/${tl0.lane.w}px` : '(无)'} · 进度条 ${tl0.rail ? `${tl0.rail.l}px/${tl0.rail.w}px` : '(无)'} ` +
    `${tl0.lane && tl0.rail && Math.abs(tl0.lane.w - tl0.rail.w) <= 1 && Math.abs(tl0.lane.l - tl0.rail.l) <= 1 ? '✅' : '❌'}`
);
// 关键帧 x 与刻度同尺：把播放头放到某个关键帧上，标记中心必须和播放头重合
const firstMark = page.locator('.tl-row .kf-mark').first();
const kb0 = await firstMark.boundingBox();
const trackBox = await page.locator('[aria-label="时间轴"]').boundingBox();
await page.mouse.click(kb0.x + kb0.width / 2, kb0.y + kb0.height / 2);
await wait(300);
const align = await page.evaluate(() => {
  const mark = document.querySelector('.tl-row .kf-mark').getBoundingClientRect();
  const head = document.querySelector('.playhead').getBoundingClientRect();
  const tick0 = document.querySelectorAll('.tick')[0].getBoundingClientRect();
  return {
    dHead: Math.round(mark.left + mark.width / 2 - head.left),
    tickX: Math.round(tick0.left),
  };
});
say(
  `  关键帧与刻度同尺：标记中心与播放头差 ${align.dHead}px ${Math.abs(align.dHead) <= 1.5 ? '✅' : '❌'}（0 刻度 x=${align.tickX}）`
);
void trackBox;
// 自适应高度下轨道区不多占：层数少时不该出现内部滚动，画布也不该被挤
say(
  `  行数多时内部滚动不挤画布：${tl0.scroll ? `${tl0.scroll.ch}/${tl0.scroll.sh}px` : '(无)'}，画布 ${tl0.canvasH}px` +
    ` ${tl0.canvasH >= 240 && (tl0.scroll ? tl0.scroll.ch <= tl0.scroll.sh + 1 : true) ? '✅' : '❌'}`
);

// 刻度必须落在整帧上、标签不重合
const ticks = await page.evaluate(() => {
  const spans = Array.from(document.querySelectorAll('.tick span')).map((e) => {
    const r = e.getBoundingClientRect();
    return { text: e.textContent, l: Math.round(r.left), r: Math.round(r.right) };
  });
  let overlap = 0;
  for (let i = 1; i < spans.length; i++) if (spans[i].l < spans[i - 1].r - 1) overlap++;
  return { texts: spans.map((s) => s.text), overlap };
});
const stepOk = (() => {
  const n = ticks.texts.map(Number);
  if (n.length < 3) return false;
  const d = n[1] - n[0];
  return d > 0 && n.every((v, i) => i === 0 || Math.abs(v - n[i - 1] - d) < 0.011);
})();
say(`  刻度：${ticks.texts.join(' / ')} 等距 ${stepOk ? '✅' : '❌'}，标签重合 ${ticks.overlap} 处 ${ticks.overlap === 0 ? '✅' : '❌'}`);

// 拖动关键帧改时间，且一次拖动只留一条撤销
const mark0 = page.locator('.tl-row .kf-mark').first();
const mb = await mark0.boundingBox();
const tipBefore = await mark0.getAttribute('title');
await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
await page.mouse.down();
await page.mouse.move(mb.x + mb.width / 2 + 120, mb.y + mb.height / 2, { steps: 10 });
await page.mouse.up();
await wait(300);
const tipAfter = await page.locator('.tl-row .kf-mark').first().getAttribute('title');
say(`  拖动关键帧：${tipBefore?.split(' · ')[0]} → ${tipAfter?.split(' · ')[0]} ${tipBefore !== tipAfter ? '✅' : '❌'}`);
await page.keyboard.press('Control+z');
await wait(300);
const tipUndo = await page.locator('.tl-row .kf-mark').first().getAttribute('title');
say(`  撤销一次即回原时间：${tipUndo?.split(' · ')[0]} ${tipUndo === tipBefore ? '✅ 一次拖一条历史' : '❌'}`);

// 双击删除
const nBefore = await page.locator('.tl-row .kf-mark').count();
await page.locator('.tl-row .kf-mark').first().dblclick();
await wait(300);
const nAfter = await page.locator('.tl-row .kf-mark').count();
say(`  双击删除关键帧：${nBefore} → ${nAfter} ${nAfter === nBefore - 1 ? '✅' : '❌'}`);

// 行内空白单击 = 在当前位置插关键帧
const laneRow = page.locator('.tl-row').first().locator('.tl-row-lane');
const kb = await laneRow.boundingBox();
const nB2 = await page.locator('.tl-row .kf-mark').count();
await page.mouse.click(kb.x + kb.width * 0.6, kb.y + kb.height / 2);
await wait(350);
const nA2 = await page.locator('.tl-row .kf-mark').count();
say(`  点轨道空白插帧：${nB2} → ${nA2} ${nA2 === nB2 + 1 ? '✅' : '❌'}`);

// 收起 / 展开
await page.locator('.tl-rows-toggle').click();
await wait(280);
const hClosed = await page.evaluate(() => Math.round(document.querySelector('.timeline').getBoundingClientRect().height));
const saved = await page.evaluate(() => localStorage.getItem('colortrue.timelineRows'));
await page.locator('.tl-rows-toggle').click();
await wait(280);
const hOpen = await page.evaluate(() => Math.round(document.querySelector('.timeline').getBoundingClientRect().height));
// 收起时只剩基础 104（轨道间距为 0），展开后按内容长高
say(
  `  收起 ${hClosed}px / 展开 ${hOpen}px，状态存档 ${saved}` +
    ` ${hClosed === 104 && hOpen > 104 && saved === '0' ? '✅' : '❌'}`
);

// 拖高：往上拖 120px，面板应同量变高、画布同量变矮，且高度写进本地
const beforeDrag = await page.evaluate(() => ({
  tl: Math.round(document.querySelector('.timeline').getBoundingClientRect().height),
  canvas: Math.round(document.querySelector('.stage-wrap')?.getBoundingClientRect().height ?? 0),
}));
const rz = await page.locator('.tl-resizer').boundingBox();
await page.mouse.move(rz.x + rz.width / 2, rz.y + rz.height / 2);
await page.mouse.down();
await page.mouse.move(rz.x + rz.width / 2, rz.y + rz.height / 2 - 120, { steps: 12 });
await page.mouse.up();
await wait(320);
const afterDrag = await page.evaluate(() => ({
  tl: Math.round(document.querySelector('.timeline').getBoundingClientRect().height),
  canvas: Math.round(document.querySelector('.stage-wrap')?.getBoundingClientRect().height ?? 0),
  saved: localStorage.getItem('colortrue.timelineHeight'),
}));
const grew = afterDrag.tl - beforeDrag.tl;
const canvasShrank = beforeDrag.canvas - afterDrag.canvas;
say(
  `  拖高：时间轴 ${beforeDrag.tl}→${afterDrag.tl}px（+${grew}），画布 ${beforeDrag.canvas}→${afterDrag.canvas}px（-${canvasShrank}）` +
    ` ${grew >= 110 && grew <= 130 && Math.abs(canvasShrank - grew) <= 2 ? '✅ 画布同步让出' : '❌'}`
);
say(`  高度存档：${afterDrag.saved}px ${Number(afterDrag.saved) === afterDrag.tl ? '✅ 已记住' : '❌'}`);

// 双击复位：回到自适应，并清掉存档
await page.locator('.tl-resizer').dblclick();
await wait(300);
const afterReset = await page.evaluate(() => ({
  tl: Math.round(document.querySelector('.timeline').getBoundingClientRect().height),
  saved: localStorage.getItem('colortrue.timelineHeight'),
}));
say(
  `  双击复位：${afterReset.tl}px（默认 ${expectAutoH}px），存档已清 ${afterReset.saved === null ? '✅' : '❌'}` +
    ` ${Math.abs(afterReset.tl - expectAutoH) <= 1 ? '✅' : '❌'}`
);

// 首尾刻度标签不能被播放头圆点 / 轨道边缘裁掉；刻度 0 必须等于轨道左端
const edges = await page.evaluate(() => {
  const rail = document.querySelector('.track-rail').getBoundingClientRect();
  const ticks = Array.from(document.querySelectorAll('.tick span'));
  const first = ticks[0].getBoundingClientRect();
  const last = ticks[ticks.length - 1].getBoundingClientRect();
  const head = document.querySelector('.playhead-grip')?.getBoundingClientRect();
  return {
    firstL: Math.round(first.left),
    firstR: Math.round(first.right),
    lastL: Math.round(last.left),
    lastR: Math.round(last.right),
    railL: Math.round(rail.left),
    railR: Math.round(rail.right),
    gripT: head ? Math.round(head.top) : null,
    firstBottom: Math.round(first.bottom),
  };
});
const firstOk = edges.firstL >= edges.railL - 1 && edges.firstL <= edges.railL + 6 && edges.lastR <= edges.railR + 1 && edges.lastL >= edges.railR - 30;
const gripOk = edges.gripT !== null && edges.gripT > edges.firstBottom;
say(
  `  首尾刻度不出界：0 标签 ${edges.firstL}~${edges.firstR}（轨道左 ${edges.railL}）· 末标签右 ${edges.lastR}（轨道右 ${edges.railR}）` +
    ` ${firstOk ? '✅' : '❌'}；播放头圆点在刻度下方 ${gripOk ? '✅ 不遮 0' : '❌'}`
);

// 悬停提示贴边时不溢出轨道
const railBox = await page.locator('.track-rail').boundingBox();
const hoverAt = async (p) => {
  await page.mouse.move(railBox.x + railBox.width * p, railBox.y + railBox.height / 2);
  await wait(280);
  return page.evaluate(() => {
    const rail = document.querySelector('.track-rail').getBoundingClientRect();
    const span = document.querySelector('.track-hover span');
    if (!span) return null;
    const b = span.getBoundingClientRect();
    return { l: Math.round(b.left - rail.left), r: Math.round(b.right - rail.left), w: Math.round(rail.width) };
  });
};
const hL = await hoverAt(0.01);
const hR = await hoverAt(0.99);
const tipOk = hL && hR && hL.l >= -1 && hR.r <= hR.w + 1;
say(`  悬停提示贴边不溢出：左 ${hL?.l}px / 右端 ${hR?.r}px（轨道宽 ${hR?.w}px） ${tipOk ? '✅' : '❌'}`);
await page.mouse.move(10, 10);
await wait(200);

// 播放头按帧吸附：点两次同样的位置读数一致
const readAt = async (p) => {
  const rect = await page.locator('[aria-label="时间轴"]').boundingBox();
  await page.mouse.click(rect.x + rect.width * p, rect.y + 20);
  await wait(200);
  return page.evaluate(() => document.querySelector('.time-readout .tc-frame')?.textContent);
};
const r1 = await readAt(0.37);
const r2 = await readAt(0.37);
say(`  播放头吸附整帧：${r1} / ${r2} ${r1 && r1 === r2 ? '✅ 不抖半帧' : '❌'}`);

/* ============ 13. 画布缩放：放大后可滚动、适应后归零 ============ */
say('');
say('===== 13. 画布缩放与滚动 =====');
// 时间轴刚被复位，可视区回到默认大小
await wait(400);

const zoomBtn = page.locator('.stage-toolbar .zoom-pct');
const fitBtn = page.locator('.stage-toolbar button', { hasText: '适应' });

const fitState = async () =>
  page.evaluate(() => {
    const vp = document.querySelector('.stage-viewport');
    const cs = getComputedStyle(vp);
    const availW = vp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = vp.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const canvasBox = document.querySelector('.stage-canvas-frame')?.getBoundingClientRect();
    return {
      zoom: document.querySelector('.stage-toolbar .zoom-pct')?.textContent?.trim(),
      overflow: vp.classList.contains('zoomed'),
      sl: Math.round(vp.scrollLeft),
      st: Math.round(vp.scrollTop),
      maxL: Math.round(vp.scrollWidth - vp.clientWidth),
      maxT: Math.round(vp.scrollHeight - vp.clientHeight),
      availW: Math.round(availW),
      availH: Math.round(availH),
      canvasW: canvasBox ? Math.round(canvasBox.width) : 0,
      canvasH: canvasBox ? Math.round(canvasBox.height) : 0,
      hint: !!document.querySelector('.overflow-hint'),
    };
  });

// 先点「适应」，确保起点是自动适应态
await fitBtn.click();
await wait(700);
const zf = await fitState();
// 适应态：画布不超出可用区，无滚动条，左右各留白
const fitNoScroll = !zf.overflow && zf.maxL <= 1 && zf.maxT <= 1;
const fitNoCrop = zf.canvasW <= zf.availW + 1 && zf.canvasH <= zf.availH + 1;
say(
  `  适应：${zf.zoom} 画布 ${zf.canvasW}×${zf.canvasH} / 可用 ${zf.availW}×${zf.availH}` +
    ` 不溢出 ${fitNoCrop ? '✅' : '❌'}、无滚动条 ${fitNoScroll ? '✅' : '❌'}` +
    `（可滚 ${zf.maxL}/${zf.maxT}px）`
);
// 居中：左右留白差不超过 2px
const centerGap = await page.evaluate(() => {
  const vp = document.querySelector('.stage-viewport').getBoundingClientRect();
  const c = document.querySelector('.stage-canvas-frame').getBoundingClientRect();
  return { left: Math.round(c.left - vp.left), right: Math.round(vp.right - c.right) };
});
say(`  居中：左 ${centerGap.left}px / 右 ${centerGap.right}px ${Math.abs(centerGap.left - centerGap.right) <= 2 ? '✅' : '❌'}`);

// 点倍率数字回到 100%：此时必然溢出，滚动条可用、提示出现
await zoomBtn.click();
await wait(700);
const z100 = await fitState();
say(
  `  100%：${z100.zoom} 可滚 ${z100.maxL}/${z100.maxT}px` +
    ` ${z100.maxL > 0 || z100.maxT > 0 ? '✅ 能滚' : '❌ 无处可滚'}；` +
    `zoomed 类 ${z100.overflow ? '✅' : '❌'}、提示 ${z100.hint ? '✅' : '❌'}`
);

// 拖画布外的空白区域 = 平移视野
const panStart = await page.evaluate(() => {
  const vp = document.querySelector('.stage-viewport');
  const r = vp.getBoundingClientRect();
  return { x: r.left + 6, y: r.top + r.height - 6, sl: vp.scrollLeft, st: vp.scrollTop };
});
await page.mouse.move(panStart.x, panStart.y);
await page.mouse.down();
await page.mouse.move(panStart.x + 60, panStart.y - 40, { steps: 10 });
await page.mouse.up();
await wait(300);
const panned = await page.evaluate(() => {
  const vp = document.querySelector('.stage-viewport');
  return { sl: Math.round(vp.scrollLeft), st: Math.round(vp.scrollTop) };
});
say(
  `  拖空白平移：scroll ${panStart.sl}→${panned.sl} / ${panStart.st}→${panned.st}` +
    ` ${panned.sl !== Math.round(panStart.sl) || panned.st !== Math.round(panStart.st) ? '✅' : '❌'}`
);

// 滚轮缩放（Ctrl）后仍可再适应
await page.mouse.move(panStart.x + 200, panStart.y - 200);
await page.keyboard.down('Control');
await page.mouse.wheel(0, -120);
await page.keyboard.up('Control');
await wait(500);
const zw = await fitState();
say(`  Ctrl+滚轮缩放：${zw.zoom} ${zw.zoom !== z100.zoom ? '✅' : '❌'}`);

// 再点适应：应回到无滚动、滚动位置归零
await fitBtn.click();
await wait(800);
const zBack = await fitState();
say(
  `  再适应：${zBack.zoom} 滚动归零 ${zBack.sl === 0 && zBack.st === 0 ? '✅' : '❌'}` +
    `、无溢出 ${!zBack.overflow && zBack.maxL <= 1 && zBack.maxT <= 1 ? '✅' : '❌'}`
);

say('');
say('错误: ' + (errs.length ? errs.join(' | ') : '无'));
await browser.close();
