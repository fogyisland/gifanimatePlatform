/**
 * 全流程回归：实用尺寸下的编码速度、体积、画质
 */
import { chromium } from 'playwright-core';
import { stat, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { useProMode } from './lib-mode.mjs';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 960 }, acceptDownloads: true });
// 回归要覆盖时间轴、关键帧、动画预设，这些只有专业版有
await useProMode(ctx);
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('404')) errs.push('console: ' + m.text());
});

await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.getByRole('button', { name: '进入工作台' }).first().click();
await page.waitForTimeout(500);

const cases = [
  { preset: 'wechat-sticker', template: '挥手表情', label: '微信表情 240' },
  { preset: 'chat-320', template: '等待中的三个点', label: '聊天表情 320' },
  { preset: 'xhs-chat', template: '等待中的三个点', label: '小红书群聊 300' },
  { preset: 'douyin-chat', template: '等待中的三个点', label: '抖音群聊 240' },
  { preset: 'xhs-3x4', template: '封面大字', label: '小红书 3:4 540×720' },
  { preset: 'xhs-1x1', template: '三点信息卡', label: '小红书 1:1 540' },
];

for (const c of cases) {
  console.log(`\n===== ${c.label} =====`);
  await page.getByRole('button', { name: '模板', exact: true }).click();
  await page.waitForTimeout(250);
  await page.locator('.template-card').filter({ hasText: c.template }).first().click();
  await page.waitForTimeout(600);

  // 模板自带 presetId，套用后会把画布切回模板自己的预设，
  // 这里显式切到本次要验证的预设（用 value 而不是标签，避免文案改动影响脚本）
  await page.locator('.left-panel select').selectOption(c.preset);
  await page.waitForTimeout(500);

  const size = await page.evaluate(() => {
    const t = document.querySelectorAll('.stage-toolbar .tag');
    return t[0] ? t[0].textContent : '';
  });

  await page.getByRole('button', { name: /导出 GIF/ }).click();
  await page.waitForTimeout(300);
  const t0 = Date.now();
  await page.getByRole('button', { name: '开始编码' }).click();
  // 等结果或错误：失败时 .report 永远不会出现，只等它会把超时误报成卡死
  await page
    .locator('.report, .export-modal .error-box')
    .first()
    .waitFor({ state: 'visible', timeout: 240000 });
  const ms = Date.now() - t0;

  const failed = await page.locator('.export-modal .error-box').count();
  if (failed) {
    console.log('编码失败:', (await page.locator('.export-modal .error-box').first().innerText()).slice(0, 300));
    await page.locator('.modal-head button').first().click();
    await page.waitForTimeout(300);
    continue;
  }

  const rep = (await page.locator('.report').innerText()).replace(/\n/g, ' | ');
  console.log('画布:', size, '| 端到端', (ms / 1000).toFixed(1) + 's');
  console.log(rep);

  const dp = page.waitForEvent('download', { timeout: 120000 });
  await page.getByRole('button', { name: '下载 GIF' }).click();
  const d = await dp;
  // 存到临时目录：项目目录里放 gif 会让 dev server 的文件监听炸掉（EBUSY）
  const path = join(tmpdir(), `colortrue-${c.preset}.gif`);
  await d.saveAs(path);
  const s = await stat(path);
  const head = await readFile(path);
  console.log(`文件 ${(s.size / 1024).toFixed(0)} KB · GIF ${head.readUInt16LE(6)}×${head.readUInt16LE(8)} · ${path}`);

  await page.locator('.modal-head button').first().click();
  await page.waitForTimeout(300);
}

console.log('\n错误:', errs.length ? errs : '无');
await browser.close();
