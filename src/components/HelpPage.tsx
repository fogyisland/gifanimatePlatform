import { useEffect, useState } from 'react';
import { HELP_SECTIONS, type HelpBlock } from '../lib/help';
import { tr } from '../lib/i18n';
import LangToggle from './LangToggle';

/**
 * 使用手册：独立一页（`#help`），和关于页同构。
 *
 * 为什么做成整页而不是弹窗：手册有 18 节，弹窗里要滚三屏还带一层遮罩，
 * 而且没法直接分享链接。独立页面能挂锚点、能被浏览器前进后退、能刷新停在原处。
 *
 * 左侧是随滚动高亮的目录（桌面端吸顶），右侧是正文。窄屏下目录收成一排
 * 横向滚动的标签，正文单列——手册在手机上最常被查，不能只做桌面版。
 */
export default function HelpPage({ onBack, onEnter }: { onBack: () => void; onEnter: () => void }) {
  /** 当前读到的节，用来给目录加高亮；只做视觉提示，不影响导航 */
  const [active, setActive] = useState(HELP_SECTIONS[0].id);

  // 独立页面自己滚：编辑器里 body 是 overflow:hidden
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'auto';
    // 从目录链接直接进来（如 /#help-import）时别再跳回顶部，否则锚点白点了
    if (window.location.hash.startsWith('#help-')) {
      // 锚点元素是挂载后才存在的，浏览器这时不会自动滚过去，手动补一次
      const id = window.location.hash.slice(1);
      requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ block: 'start' });
      });
    } else {
      window.scrollTo(0, 0);
    }
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // 用 IntersectionObserver 而不是监听 scroll 算 offsetTop：
  // 手册里的表格高度差很大，scroll 事件里读 offsetTop 会因布局抖动反复改高亮。
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const nodes = HELP_SECTIONS.map((s) => document.getElementById(`help-${s.id}`)).filter(
      (n): n is HTMLElement => !!n
    );
    if (!nodes.length) return;

    // 顶部留 90px（吸顶导航 + 间距），底部留 55%：让「正在读的那节」是
    // 视口上半部的那一节，而不是刚露头就被判定为当前
    const seen = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = e.target.id.replace('help-', '');
          if (e.isIntersecting) seen.set(id, e.intersectionRatio);
          else seen.delete(id);
        }
        // 命中多节时取文档顺序里最靠前的一节，避免高亮在两节之间来回跳
        const order = HELP_SECTIONS.map((s) => s.id);
        const first = order.find((id) => seen.has(id));
        if (first) setActive(first);
      },
      { rootMargin: '-90px 0px -55% 0px', threshold: [0, 0.2, 0.6] }
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  return (
    <div className="help-page">
      <div className="landing-bg" />

      <nav className="landing-nav">
        <div className="brand" onClick={onBack} title={tr('返回首页')}>
          <span className="brand-mark" />
          <span className="brand-name">{tr('原色 GIF 工坊')}</span>
          <span className="brand-badge">ColorTrue</span>
        </div>
        <div className="row" style={{ gap: 20 }}>
          <LangToggle />
          <button className="nav-link as-btn nav-keep" onClick={onBack}>{tr('返回首页')}</button>
          <button className="btn primary" onClick={onEnter}>{tr('进入工作台')}</button>
        </div>
      </nav>

      <header className="help-hero">
        <div className="eyebrow">{tr('使用手册')}</div>
        <h1>{tr('照着做就能出片')}</h1>
        <p className="hero-sub">
          {tr('从选预设到发布到群聊，这份手册覆盖工作台里每一个入口。急着用就从第一节的五步开始，遇到具体问题直接跳「常见问题」。')}
        </p>
        <div className="help-hero-actions">
          <button className="btn primary" onClick={onEnter}>{tr('直接去工作台')}</button>
          <a className="btn" href="#help-start">{tr('从第一步开始')}</a>
        </div>
      </header>

      <div className="help-layout">
        {/* 目录：桌面吸顶，窄屏是一排可横滑的标签 */}
        <aside className="help-toc" aria-label={tr('手册目录')}>
          <div className="help-toc-title">{tr('目录')}</div>
          <ol>
            {HELP_SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a
                  href={`#help-${s.id}`}
                  className={active === s.id ? 'on' : ''}
                  aria-current={active === s.id ? 'true' : undefined}
                >
                  <span className="help-toc-num">{String(i + 1).padStart(2, '0')}</span>
                  <span>{tr(s.title)}</span>
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <main className="help-main">
          {HELP_SECTIONS.map((s, i) => (
            <section key={s.id} id={`help-${s.id}`} className="help-sec">
              <div className="help-sec-head">
                <span className="help-num">{String(i + 1).padStart(2, '0')}</span>
                <h2>{tr(s.title)}</h2>
              </div>
              {s.lead && <p className="help-lead">{tr(s.lead)}</p>}
              {s.blocks.map((b, j) => (
                <Block key={j} block={b} />
              ))}
            </section>
          ))}

          <section className="cta help-cta">
            <h2>{tr('现在开工')}</h2>
            <p>{tr('选个预设、加两行字、套个动效，三十秒就有一个能发的 GIF。')}</p>
            <button className="btn primary lg" onClick={onEnter}>{tr('进入工作台')}</button>
          </section>
        </main>
      </div>

      <footer className="landing-foot">
        <span>{tr('原色 GIF 工坊 · ColorTrue')}</span>
        <span className="hint">
          <button className="nav-link as-btn" onClick={onBack}>{tr('返回首页')}</button>
        </span>
      </footer>
    </div>
  );
}

function Block({ block }: { block: HelpBlock }) {
  switch (block.kind) {
    case 'p':
      return <p className="help-p">{tr(block.text)}</p>;

    case 'list':
      return (
        <ul className="help-list">
          {block.items.map((it) => (
            <li key={it}>{tr(it)}</li>
          ))}
        </ul>
      );

    case 'steps':
      return (
        <ol className="help-steps">
          {block.items.map((it) => (
            <li key={it.title}>
              <b>{tr(it.title)}</b>
              <span>{tr(it.text)}</span>
            </li>
          ))}
        </ol>
      );

    case 'table':
      return (
        // 表格横向可能超宽（预设那张 6 列），窄屏让它自己横滑，不撑破正文
        <div className="help-table-wrap">
          <table className="help-table">
            <thead>
              <tr>
                {block.head.map((h) => (
                  <th key={h}>{tr(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, k) => (
                    <td key={k}>{tr(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case 'keys':
      return (
        <dl className="help-keys">
          {block.items.map((it) => (
            <div key={it.desc}>
              <dt>
                {it.keys.map((k, i) => (
                  <span key={k}>
                    {i > 0 && <span className="kbd-plus">+</span>}
                    <kbd>{tr(k)}</kbd>
                  </span>
                ))}
              </dt>
              <dd>{tr(it.desc)}</dd>
            </div>
          ))}
        </dl>
      );
  }
}