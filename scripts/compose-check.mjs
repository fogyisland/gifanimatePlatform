/**
 * 素材能力的组合性验收：
 * - 序列图层撤销/重做后像素不丢（历史快照不能 JSON 深拷贝 ImageData）
 * - 复制序列图层可用
 * - 工程存档/恢复能正确剔除序列素材并提示
 * - 贴纸「换款式」保留尺寸与动画
 */
import { chromium } from 'playwright-core';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { useProMode } from './lib-mode.mjs';

const shots = join(tmpdir(), 'colortrue-compose');
await rm(shots, { recursive: true, force: true });
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
// 组合性验收要覆盖动画预设与关键帧，只有专业版有
await useProMode(page);
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errs.push('console: ' + m.text());
});

await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

/** 在页面里画 8 张带序号的 PNG 并落盘成临时文件夹，供 webkitdirectory 导入 */
const framesDir = join(tmpdir(), 'colortrue-frames', 'frames');
await rm(join(tmpdir(), 'colortrue-frames'), { recursive: true, force: true });
await mkdir(framesDir, { recursive: true });
const pngs = await page.evaluate(async () => {
  const out = [];
  for (let i = 1; i <= 8; i++) {
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 200;
    const ctx = c.getContext('2d');
    ctx.fillStyle = `hsl(${205 + i * 8} 55% 42%)`;
    ctx.fillRect(0, 0, 200, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(30 + i * 18, 100, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i), 100, 172);
    const url = c.toDataURL('image/png');
    out.push(url.slice(url.indexOf(',') + 1));
  }
  return out;
});
for (let i = 0; i < pngs.length; i++) {
  await writeFile(
    join(framesDir, `frame_${String(i + 1).padStart(2, '0')}.png`),
    Buffer.from(pngs[i], 'base64')
  );
}
console.log('测试素材:', pngs.length, '张 →', framesDir);

/** 取舞台画布的像素摘要：只要画面内容变了，摘要就会变 */
const stageSig = () =>
  page.evaluate(() => {
    const c = document.querySelector('.stage-canvas-frame canvas');
    if (!c) return { sig: 'none', w: 0, h: 0 };
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    // FNV-1a，按 4 像素取样一次，够敏感且快
    let h = 0x811c9dc5;
    for (let i = 0; i < d.length; i += 16) {
      h ^= d[i];
      h = Math.imul(h, 0x01000193);
      h ^= d[i + 1];
      h = Math.imul(h, 0x01000193);
    }
    return { sig: (h >>> 0).toString(16), w: c.width, h: c.height };
  });

await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await page.getByRole('button', { name: '进入工作台' }).first().click();
await page.waitForTimeout(400);

/* ---------- 1. 导入图片文件夹序列 ---------- */
await page.getByRole('button', { name: '导入素材' }).first().click();
await page.waitForTimeout(250);
await page.locator('.import-modal input[type=file]').nth(1).setInputFiles(framesDir);
await page.waitForSelector('.import-modal .import-stats', { timeout: 60000 });
await page.locator('.import-modal button', { hasText: '导入到画布' }).first().click();
await page.waitForTimeout(600);

const cover = await stageSig();
console.log('导入后画布:', JSON.stringify(cover));

/* ---------- 2. 撤销 / 重做 ---------- */
await page.keyboard.press('Control+z');
await page.waitForTimeout(500);
const afterUndo = await stageSig();
await page.keyboard.press('Control+Shift+z');
await page.waitForTimeout(500);
const afterRedo = await stageSig();
console.log('撤销后:', JSON.stringify(afterUndo), '→ 重做后:', JSON.stringify(afterRedo));
const undoOk = afterUndo.sig !== cover.sig && afterRedo.sig === cover.sig;
console.log('撤销有变化且重做完全还原:', undoOk ? '通过' : '失败');
await page.screenshot({ path: `${shots}/1-after-redo.png` });

/* ---------- 3. 选中序列图层 → 复制 ---------- */
await page.locator('.layer-item').first().click();
await page.waitForTimeout(150);
await page.locator('.left-panel .btn.sm', { hasText: '复制' }).first().click();
await page.waitForTimeout(500);
const layerNames = await page.locator('.layer-item .layer-name').allTextContents();
const dup = layerNames.filter((n) => n.includes('副本')).length;
console.log('图层:', layerNames.join(' / '), '| 副本数', dup);
const dupSig = await stageSig();
console.log('复制后画布:', JSON.stringify(dupSig), dupSig.sig !== cover.sig ? '(画面变化 ✓)' : '(画面未变 ✗)');
await page.screenshot({ path: `${shots}/2-duplicated.png` });

/* ---------- 4. 贴纸 + 换款式 ---------- */
// 空画布的引导按钮里也有「加小物件」，和左侧标签页重名，这里限定为标签页
await page.locator('.left-panel .seg-btn', { hasText: '小物件' }).click();
await page.waitForTimeout(300);
await page.locator('.sticker-btn').filter({ hasText: '星芒' }).first().click();
await page.waitForTimeout(400);
await page.locator('.layer-item').first().click();
await page.waitForTimeout(250);

const sizeBefore = await page.locator('.right-panel .field label .val').first().textContent();
// 「动画预设」可能被用户收起来了（状态记在 localStorage），展开后再点
const motionToggle = page.locator('.psection-toggle', { hasText: '动画预设' });
if ((await motionToggle.getAttribute('aria-expanded')) === 'false') {
  await motionToggle.click();
  await page.waitForTimeout(250);
}
await page.locator('.motion-btn').filter({ hasText: '呼吸' }).first().click();
await page.waitForTimeout(400);
// 「换个款式」默认收起，先展开才能换。
// 按名称点「对话气泡」而不是序号：款式列表按分组展示，序号会随分组变化
const swapToggle = page.locator('.psection-toggle', { hasText: '换个款式' });
if ((await swapToggle.getAttribute('aria-expanded')) === 'false') {
  await swapToggle.click();
  await page.waitForTimeout(300);
}
await page.locator('.sticker-groups .seg-btn', { hasText: '装饰' }).click();
await page.waitForTimeout(300);
await page.locator('.sticker-swap-btn[title="对话气泡"]').click();
await page.waitForTimeout(400);
const sizeAfter = await page.locator('.right-panel .field label .val').first().textContent();
const nameAfter = await page.locator('.right-panel input.input').first().inputValue();
const kf = await page.locator('.layer-item').first().textContent();
console.log(`换款式: 尺寸 ${sizeBefore} → ${sizeAfter} · 名称 ${nameAfter} · 图层 ${kf?.replace(/\s+/g, '')}`);
console.log('尺寸保留:', sizeBefore === sizeAfter ? '通过' : '失败');
console.log('名称跟随款式:', nameAfter === '对话气泡' ? '通过' : `失败（${nameAfter}）`);
await page.screenshot({ path: `${shots}/3-sticker-swapped.png` });

/* ---------- 5. 工程存档：序列素材应被剔除并提示 ---------- */
const toastText = await page.evaluate(async () => {
  const btn = [...document.querySelectorAll('button')].find((b) => /保存|存档/.test(b.textContent ?? ''));
  if (!btn) return 'no-button';
  btn.click();
  await new Promise((r) => setTimeout(r, 400));
  return document.querySelector('.toast')?.textContent ?? '';
});
console.log('存档提示:', toastText);
console.log('存档提示含序列说明:', /序列|重新导入|不入档/.test(toastText) ? '通过' : '失败');

/* ---------- 6. 导出（应用全部叠加内容） ---------- */
await page.getByRole('button', { name: /导出 GIF/ }).click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: '开始编码' }).click();
await page.waitForSelector('.report', { timeout: 240000 });
await page.waitForTimeout(800);
const rows = await page.locator('.report-row').allTextContents();
console.log('导出报告:', rows.map((r) => r.replace(/\s+/g, ' ')).join(' | '));
await page.screenshot({ path: `${shots}/4-export.png` });

console.log('\n错误:', errs.length ? errs.slice(0, 5) : '无');
await browser.close();
