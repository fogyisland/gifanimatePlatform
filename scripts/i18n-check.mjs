/**
 * 双语验证：切到英文后，全站（含各面板）不得残留中文；
 * 切回中文后界面必须完全还原。
 */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const shots = join(tmpdir(), 'colortrue-i18n');
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text().slice(0, 140)));

const CJK = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;

/** 收集页面上所有用户可见的中文：文本节点 + 常用属性 */
const scan = () =>
  page.evaluate(() => {
    const re = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;
    const hits = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest('script,style,svg')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const t = n.nodeValue.trim();
      if (t && re.test(t)) hits.push({ kind: 'text', where: el.className || el.tagName, text: t.slice(0, 60) });
    }
    for (const el of document.querySelectorAll('*')) {
      for (const a of ['title', 'aria-label', 'placeholder', 'alt']) {
        const v = el.getAttribute(a);
        if (v && re.test(v)) hits.push({ kind: a, where: el.className || el.tagName, text: v.slice(0, 60) });
      }
    }
    // 输入框的值也是用户可见的：图层名这类字段会直接显示存储的中文
    for (const el of document.querySelectorAll('input,textarea,select')) {
      const v = el.value;
      if (v && re.test(v)) hits.push({ kind: 'value', where: el.className || el.tagName, text: v.slice(0, 60) });
      const opt = el.selectedOptions?.[0];
      if (opt && re.test(opt.textContent || '')) {
        hits.push({ kind: 'option', where: el.className || el.tagName, text: (opt.textContent || '').slice(0, 60) });
      }
    }
    return hits;
  });

const report = [];
/** 英文界面下不该有中文；允许的例外：语言按钮本身要显示另一种语言的名字 */
const ALLOW = new Set(['中文', 'Switch language / 切换语言']);
const filter = (hits) => hits.filter((h) => !ALLOW.has(h.text));
const check = (name, hits, extra = '') =>
  report.push(`${hits.length === 0 ? '通过' : '失败'} · ${name}${extra ? ` · ${extra}` : ''}`);
const checkZh = (name, n) => report.push(`${n > 5 ? '通过' : '失败'} · ${name} · 中文命中 ${n} 处`);
const detail = (hits) => hits.slice(0, 8).map((h) => `    [${h.kind}] ${h.where}: ${h.text}`).join('\n');

await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

/* ---------- 中文界面：先确认默认是中文 ---------- */
const zhHome = await scan();
checkZh('默认界面为中文', zhHome.length);

/* ---------- 切到英文 ---------- */
// 按钮有 aria-label（切换语言），无障碍名不是 EN，所以按可见文本定位
await page.locator('button:has-text("EN")').first().click();
await page.waitForTimeout(500);

let hits = filter(await scan());
check('英文 · 首页', hits);
if (hits.length) report.push(detail(hits));
await page.screenshot({ path: join(shots, '1-landing-en.png') });

const title = await page.title();
check('英文 · 页面标题', CJK.test(title) ? [{ text: title }] : [], title);

/* ---------- 工作台 ---------- */
await page.getByRole('button', { name: 'Open the studio' }).first().click();
await page.waitForTimeout(600);
// 默认是简单版：先在简单版下扫一遍，再切到专业版扫一遍。
// 两个模式共用同一份工程数据，但可见文案不同，必须都验证。
hits = filter(await scan());
check('英文 · 工作台 · 简单版', hits);
if (hits.length) report.push(detail(hits));
await page.screenshot({ path: join(shots, '2a-editor-simple-en.png') });

await page.locator('.appbar .mode-seg .seg-btn', { hasText: 'Pro' }).click();
await page.waitForTimeout(500);
hits = filter(await scan());
check('英文 · 工作台 · 专业版', hits);
if (hits.length) report.push(detail(hits));

// 小物件标签页 + 选中一个图层，让右侧面板出全部属性。
// 必须限定在 .left-panel 内：语言按钮也用 .seg-btn，不限定会点到顶栏的语言切换
await page.locator('.left-panel .seg-btn').nth(1).click();
await page.waitForTimeout(300);
await page.locator('.sticker-btn').first().click();
await page.waitForTimeout(500);
hits = filter(await scan());
check('英文 · 小物件 + 右侧属性', hits);
if (hits.length) report.push(detail(hits));
await page.screenshot({ path: join(shots, '2-editor-en.png') });

/* ---------- 各弹窗 ---------- */
const modals = [
  ['模板', 'Templates'],
  ['导入素材', 'Import media'],
  ['导出 GIF', 'Export GIF'],
];
for (const [zh, en] of modals) {
  try {
    await page.locator('button', { hasText: en }).first().click();
    await page.waitForTimeout(500);
    hits = filter(await scan());
    check(`英文 · ${zh}面板`, hits);
    if (hits.length) report.push(detail(hits));
  } catch (e) {
    report.push(`失败 · 英文 · ${zh}面板 · 打不开：${String(e).slice(0, 80)}`);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  // 有的面板不吃 Escape，退回点关闭按钮
  if (await page.locator('.modal-backdrop').count()) {
    await page.locator('.modal-backdrop').first().click({ position: { x: 5, y: 5 } });
    await page.waitForTimeout(250);
  }
}

await page.locator('.appbar button', { hasText: '?' }).first().click();
await page.waitForTimeout(400);
hits = filter(await scan());
check('英文 · 快捷键面板', hits);
if (hits.length) report.push(detail(hits));
await page.keyboard.press('Escape');
await page.waitForTimeout(250);

/* ---------- 关于页 ---------- */
await page.getByRole('button', { name: 'About', exact: true }).first().click();
await page.waitForTimeout(600);
hits = filter(await scan());
check('英文 · 关于页', hits);
if (hits.length) report.push(detail(hits));
await page.screenshot({ path: join(shots, '3-about-en.png'), fullPage: true });

// 收款码图片必须真的加载出来
const qr = await page.evaluate(() => {
  const img = document.querySelector('.donate-qr img');
  return img ? { ok: img.complete && img.naturalWidth > 0, w: img.naturalWidth } : null;
});
check('收款码图片已加载', qr && qr.ok ? [] : [{ text: '收款码未加载' }], qr ? `naturalWidth=${qr.w}` : '未找到');

/* ---------- 使用手册页（独立整页，16 节） ---------- */
// 手册是整站文案最密集的一页（6 张表、13 个步骤、12 条快捷键），
// 词条漏一条就是整段中文留在英文界面里，必须单独扫。
await page.goto('http://localhost:3000/#help', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
hits = filter(await scan());
check('英文 · 使用手册页', hits);
if (hits.length) report.push(detail(hits));
const helpSections = await page.evaluate(() => document.querySelectorAll('.help-sec').length);
check('手册节数', helpSections >= 16 ? [] : [{ text: `只有 ${helpSections} 节` }], `${helpSections} 节`);
await page.screenshot({ path: join(shots, '3b-help-en.png'), fullPage: false });

/* ---------- 语言持久化 ---------- */
await page.reload({ waitUntil: 'networkidle' });
const afterReload = await page.title();
check('刷新后仍是英文', CJK.test(afterReload) ? [{ text: afterReload }] : [], afterReload);

/* ---------- 切回中文 ---------- */
await page.locator('button:has-text("中文")').first().click();
await page.waitForTimeout(500);
const zhBack = await scan();
checkZh('切回中文后界面还原', zhBack.length);

// 中文是主语言，打赏区块也要在中文下确认一遍。
// 刷新后 hash 还停在 #about，直接 goto 最稳，不依赖当前视图
await page.goto('http://localhost:3000/#about', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const zhDonate = await page.evaluate(() => {
  const sec = document.querySelector('.about-donate');
  const img = sec?.querySelector('img');
  const rect = img?.getBoundingClientRect();
  return {
    text: sec?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) ?? '',
    // 竖版收款码（1118×1524）必须保持比例，强制正方形会压扁到扫不出来
    ratio: rect ? Math.round((rect.width / rect.height) * 1000) / 1000 : 0,
  };
});
check(
  '中文 · 打赏区块比例正确',
  zhDonate.ratio > 0.7 && zhDonate.ratio < 0.77 ? [] : [{ text: `比例 ${zhDonate.ratio}` }],
  `${zhDonate.ratio}（原图 0.734）· ${zhDonate.text}`
);
await page.screenshot({ path: join(shots, '4-about-zh.png'), fullPage: true });

/* ---------- 手机宽度：首页语言按钮不能被移动端样式藏掉 ---------- */
// 移动端有 `.nav-link { display: none }`（为首页锚点导航写的），
// 语言按钮如果也挂 nav-link 就会被一起藏掉——而它是整站语言的唯一入口。
const mobile = await browser.newPage({ viewport: { width: 430, height: 900 } });
await mobile.goto('http://localhost:3000', { waitUntil: 'networkidle' });
await mobile.waitForTimeout(400);
const toggle = mobile.locator('.landing-nav .seg').first();
const visible = await toggle.isVisible();
const box = await toggle.boundingBox();
check(
  '手机宽度 · 首页语言按钮可见',
  visible ? [] : [{ text: '按钮被隐藏' }],
  box ? `x=${Math.round(box.x)} 宽 ${Math.round(box.width)}px` : '未找到'
);
if (visible) {
  await mobile.locator('.landing-nav .seg-btn', { hasText: 'EN' }).click();
  await mobile.waitForTimeout(400);
  const hero = await mobile.locator('.hero h1').innerText();
  check('手机宽度 · 点首页按钮整站切英文', /Color-accurate/.test(hero) ? [] : [{ text: hero }], hero.replace(/\s+/g, ' '));
}
await mobile.screenshot({ path: join(shots, '5-home-mobile-en.png') });
await mobile.close();

console.log(report.join('\n'));
console.log('错误:', errs.length ? errs.join(' | ') : '无');
console.log('截图:', shots);
await browser.close();
