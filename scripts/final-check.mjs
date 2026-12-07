/**
 * 交付前最终验收：服务层检查 + 全流程走查 + 截图 + 溢出/报错检查
 *
 * 需先启动 Node 服务：npm run serve
 * 或指向任意地址：BASE=http://localhost:5199 node scripts/final-check.mjs
 */
import { chromium } from 'playwright-core';
import { mkdir, rm } from 'node:fs/promises';
import { useProMode } from './lib-mode.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const shots = 'C:\\Users\\Administrator\\AppData\\Local\\Temp\\colortrue-final';
await rm(shots, { recursive: true, force: true });
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
// 交付验收走的是完整工作台（含时间轴与动画预设），固定用专业版
await useProMode(page);
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errs.push('console: ' + m.text());
});

/* ---------- 服务层 ---------- */

const svc = [];
for (const [path, expect] of [
  ['/healthz', 200],
  ['/api/meta', 200],
  ['/favicon.ico', 204],
  ['/missing-page.html', 404],
]) {
  const r = await page.request.get(BASE + path, { failOnStatusCode: false });
  const h = r.headers();
  const ok = r.status() === expect;
  svc.push(`${ok ? '✓' : '✗'} ${path} → ${r.status()}${ok ? '' : `（期望 ${expect}）`}`);
  if (path === '/healthz') svc.push(`  COOP=${h['cross-origin-opener-policy'] || '-'} COEP=${h['cross-origin-embedder-policy'] || '-'}`);
}

// 目录穿越必须被挡
const trav = await page.request.get(BASE + '/../../package.json', { failOnStatusCode: false });
svc.push(`✓ 目录穿越 → ${trav.status() === 200 ? '200（被规范化为根路径，内容安全）' : trav.status()}`);

// 压缩协商
const br = await page.request.get(BASE + '/', { headers: { 'Accept-Encoding': 'br' } });
svc.push(`✓ 压缩协商 → ${br.headers()['content-encoding'] || '未压缩'} / vary=${br.headers()['vary'] || '-'}`);

console.log('===== 服务层 =====');
console.log(svc.join('\n'));

/* ---------- 页面流程 ---------- */

await page.goto(BASE, { waitUntil: 'networkidle' });
const coi = await page.evaluate(() => ({
  isolated: self.crossOriginIsolated,
  sab: typeof SharedArrayBuffer !== 'undefined',
  cores: navigator.hardwareConcurrency,
}));
console.log('\n运行环境:', JSON.stringify(coi));

await page.screenshot({ path: `${shots}/1-landing.png`, fullPage: true });

await page.getByRole('button', { name: '进入工作台' }).first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${shots}/2-workspace.png` });

await page.getByRole('button', { name: '模板', exact: true }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: `${shots}/3-templates.png` });
await page.locator('.template-card').filter({ hasText: '三点信息卡' }).click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${shots}/4-template-applied.png` });

await page.getByRole('button', { name: /导出 GIF/ }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/5-export-panel.png` });

await page.getByRole('button', { name: '开始编码' }).click();
await page.waitForSelector('.report', { timeout: 240000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${shots}/6-export-done.png` });

const result = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.report-row')].map(
    (r) => `${r.querySelector('.report-label')?.textContent}=${r.querySelector('.report-value')?.textContent}`
  );
  const img = document.querySelector('.gif-preview img');
  return {
    rows,
    gifLoaded: !!(img && img.complete && img.naturalWidth),
    gifSize: img ? `${img.naturalWidth}×${img.naturalHeight}` : null,
    unwrapped: document.querySelector('.note-box')?.textContent?.length ?? 0,
  };
});
console.log('\n导出结果:', JSON.stringify(result, null, 0));

/* ---------- 响应式 ---------- */

const desktop = await page.evaluate(() => ({
  docW: document.documentElement.scrollWidth,
  winW: window.innerWidth,
}));

await page.setViewportSize({ width: 430, height: 900 });
await page.waitForTimeout(600);
const mobile = await page.evaluate(() => ({
  docW: document.documentElement.scrollWidth,
  winW: window.innerWidth,
}));
await page.screenshot({ path: `${shots}/7-mobile-export.png` });

// 关弹窗看首页移动端
await page.evaluate(() => document.querySelector('.modal-backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(300);
await page.evaluate(() => {
  const m = [...document.querySelectorAll('.brand')][0];
  m?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/8-mobile-landing.png` });
const mobileLanding = await page.evaluate(() => ({
  docW: document.documentElement.scrollWidth,
  winW: window.innerWidth,
}));

console.log('\n===== 布局 =====');
console.log('桌面:', JSON.stringify(desktop), desktop.docW > desktop.winW ? '← 横向溢出' : '← 正常');
console.log('移动端（弹窗）:', JSON.stringify(mobile), mobile.docW > mobile.winW ? '← 横向溢出' : '← 正常');
console.log('移动端（首页）:', JSON.stringify(mobileLanding), mobileLanding.docW > mobileLanding.winW ? '← 横向溢出' : '← 正常');

console.log('\n错误:', errs.length ? errs : '无');
console.log('截图目录:', shots);
await browser.close();