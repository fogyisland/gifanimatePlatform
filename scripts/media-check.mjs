/**
 * 新能力验收：小物件库 / 视频导入 / 图片文件夹序列帧 / 抖音群聊预设导出
 */
import { chromium } from 'playwright-core';
import { mkdir, rm } from 'node:fs/promises';
import { useProMode } from './lib-mode.mjs';

const shots = 'C:\\Users\\Administrator\\AppData\\Local\\Temp\\colortrue-media';
await rm(shots, { recursive: true, force: true });
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
// 要给小物件套动画预设，只有专业版有
await useProMode(page);
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errs.push('console: ' + m.text());
});

await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${shots}/1-landing.png`, fullPage: true });

/* ---------- 生成测试素材 ---------- */

const videoPath = `${process.env.TEMP}\\colortrue-sample\\flower.mp4`;
const framesDir = `${process.env.TEMP}\\colortrue-frames\\frames`;
console.log('素材: 视频', videoPath, '· 序列帧', framesDir);

/* ---------- 小物件库 ---------- */

await page.getByRole('button', { name: '进入工作台' }).first().click();
await page.waitForTimeout(500);
// 空画布的引导按钮里也有「加小物件」，和左侧标签页重名，这里限定为标签页
await page.locator('.left-panel .seg-btn', { hasText: '小物件' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/2-stickers.png` });

const stickerCount = await page.locator('.sticker-btn').count();
for (const name of ['星芒', '爱心', '礼花', '取景角框']) {
  await page.locator('.sticker-btn').filter({ hasText: name }).first().click();
  await page.waitForTimeout(150);
}
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/3-stickers-added.png` });
console.log('小物件:', stickerCount, '件可选，已添加 4 件');

// 给一个装饰件套上动画预设，确认矢量图层也能走关键帧
await page.locator('.layer-item').first().click();
await page.waitForTimeout(200);
await page.locator('.motion-btn').filter({ hasText: '呼吸' }).first().click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/4-sticker-motion.png` });

/* ---------- 视频导入 ---------- */

await page.getByRole('button', { name: '导入素材' }).first().click();
await page.waitForTimeout(300);
const fileInput = page.locator('.import-modal input[type=file]').first();
await fileInput.setInputFiles(videoPath);
await page.waitForSelector('.import-modal .import-stats', { timeout: 90000 });
const videoStat = await page.locator('.import-modal .stat-val').allTextContents();
await page.screenshot({ path: `${shots}/5-video-import.png` });
console.log('视频抽帧:', videoStat.join(' | '));

await page.locator('.import-modal button', { hasText: '导入到画布' }).first().click();
await page.waitForTimeout(700);
await page.screenshot({ path: `${shots}/6-video-on-canvas.png` });

const layersAfterVideo = await page.locator('.layer-item').allTextContents();
console.log('图层:', layersAfterVideo.map((s) => s.replace(/\s+/g, '')).join(' / '));

/* ---------- 图片文件夹序列帧 ---------- */

await page.getByRole('button', { name: '导入素材' }).first().click();
await page.waitForTimeout(300);
const folderInput = page.locator('.import-modal input[type=file]').nth(1);
await folderInput.setInputFiles(`${process.env.TEMP}\\colortrue-frames\\frames`);
await page.waitForSelector('.import-modal .import-stats', { timeout: 60000 });
const frameStat = await page.locator('.import-modal .stat-val').allTextContents();
await page.screenshot({ path: `${shots}/7-frames-import.png` });
console.log('序列帧:', frameStat.join(' | '));

await page.locator('.import-modal button', { hasText: '导入到画布' }).first().click();
await page.waitForTimeout(700);
await page.screenshot({ path: `${shots}/8-frames-on-canvas.png` });

/* ---------- 抖音群聊预设 + 导出 ---------- */

await page.locator('.left-panel select').selectOption({ label: '抖音群聊 · 240²' });
await page.waitForTimeout(600);
await page.screenshot({ path: `${shots}/9-douyin-preset.png` });

await page.getByRole('button', { name: /导出 GIF/ }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/10-export-panel.png` });
await page.getByRole('button', { name: '开始编码' }).click();
await page.waitForSelector('.report', { timeout: 240000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${shots}/11-export-done.png` });

const out = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.report-row')].map(
    (r) => `${r.querySelector('.report-label')?.textContent}=${r.querySelector('.report-value')?.textContent}`
  );
  const img = document.querySelector('.gif-preview img');
  return { rows, gif: img ? `${img.naturalWidth}×${img.naturalHeight}` : null };
});
console.log('导出:', JSON.stringify(out));

/* ---------- 移动端 ---------- */

await page.evaluate(() => document.querySelector('.modal-backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(400);
await page.setViewportSize({ width: 430, height: 900 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${shots}/12-mobile.png` });
const ov = await page.evaluate(() => ({ docW: document.documentElement.scrollWidth, winW: window.innerWidth }));
console.log('移动端:', JSON.stringify(ov), ov.docW > ov.winW ? '← 横向溢出' : '← 正常');

console.log('错误:', errs.length ? errs.slice(0, 6) : '无');
console.log('截图:', shots);
await browser.close();
