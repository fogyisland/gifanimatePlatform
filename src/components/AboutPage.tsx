import { useEffect, useState } from 'react';
import { AUTHOR, CAPABILITIES, HIGHLIGHTS, PROJECT, STACK } from '../lib/about';
import { DRAWER_HINT, FONT_LICENSES, GPL_NOTICE } from '../lib/licenses';
import { tr } from '../lib/i18n';
import LangToggle from './LangToggle';

type Meta = { buildId?: string; runtime?: string };

/**
 * 关于页：独立一整页，而不是弹窗。
 *
 * 这里的内容偏「阅读」性质——项目介绍、作者、许可，一次性看完比拼在弹窗里滚动舒服，
 * 而且能被直接分享（切到 #about 再刷新就落在这页）。
 */
export default function AboutPage({ onBack, onEnter }: { onBack: () => void; onEnter: () => void }) {
  const [meta, setMeta] = useState<Meta>({});

  useEffect(() => {
    let alive = true;
    fetch('/api/meta')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d) setMeta({ buildId: d.buildId, runtime: d.runtime });
      })
      .catch(() => {
        /* 静态托管或离线时只是不显示构建信息，页面其余部分不受影响 */
      });
    return () => {
      alive = false;
    };
  }, []);

  // 独立页面自己滚，body 在编辑器里是 overflow:hidden
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'auto';
    window.scrollTo(0, 0);
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="about-page">
      <div className="landing-bg" />

      <nav className="landing-nav">
        <div className="brand" onClick={onBack} title={tr('返回首页')}>
          <span className="brand-mark" />
          <span className="brand-name">{tr(PROJECT.name)}</span>
          <span className="brand-badge">{PROJECT.code}</span>
        </div>
        <div className="row" style={{ gap: 20 }}>
          <LangToggle className="nav-link as-btn" />
          <button className="nav-link as-btn" onClick={onBack}>{tr('返回首页')}</button>
          <button className="btn primary" onClick={onEnter}>{tr('进入工作台')}</button>
        </div>
      </nav>

      <header className="about-hero">
        <div className="eyebrow">About the project</div>
        <h1>{tr('关于这个项目')}</h1>
        <p className="hero-sub">{tr(PROJECT.summary)}</p>
        <div className="about-stats">
          {HIGHLIGHTS.map((h) => (
            <div key={h.value}>
              <div className="stat-big">{tr(h.value)}</div>
              <div className="stat-cap">{tr(h.caption)}</div>
            </div>
          ))}
        </div>
      </header>

      <section className="section about-sec">
        <div className="about-cards">
          <article className="about-sec-card">
            <h3>{tr('作者')}</h3>
            <dl className="about-kv">
              <dt>{tr('姓名')}</dt>
              <dd>{tr(AUTHOR.name)}</dd>
              <dt>{tr('邮箱')}</dt>
              <dd>
                <a href={`mailto:${AUTHOR.email}`}>{AUTHOR.email}</a>
              </dd>
              <dt>GitHub</dt>
              <dd>
                <a href={AUTHOR.github} target="_blank" rel="noreferrer">
                  {AUTHOR.github.replace('https://', '')}
                </a>
              </dd>
            </dl>
          </article>

          <article className="about-sec-card">
            <h3>{tr('项目仓库')}</h3>
            <dl className="about-kv">
              <dt>{tr('地址')}</dt>
              <dd>
                <a href={PROJECT.repo} target="_blank" rel="noreferrer">
                  {PROJECT.repoLabel}
                </a>
              </dd>
              <dt>{tr('反馈')}</dt>
              <dd>
                <a href={`${PROJECT.repo}/issues`} target="_blank" rel="noreferrer">{tr('提交 Issue')}</a>
              </dd>
              <dt>{tr('版本')}</dt>
              <dd className="mono">v{PROJECT.version}</dd>
              {meta.buildId && (
                <>
                  <dt>{tr('构建')}</dt>
                  <dd className="mono">{meta.buildId}</dd>
                </>
              )}
              {meta.runtime && (
                <>
                  <dt>{tr('运行时')}</dt>
                  <dd className="mono">{meta.runtime}</dd>
                </>
              )}
            </dl>
          </article>
        </div>
      </section>

      {/* 支持作者：Star 是零成本的认可，打赏是可选的 */}
      <section className="section about-sec">
        <h2>{tr('支持这个项目')}</h2>
        <p className="about-lead">
          {tr('如果觉得对你有帮助，记得在 GitHub 仓库点个 Star；如果你还想赞助作者，欢迎小额打赏。')}
        </p>
        <div className="about-donate">
          <a className="donate-star" href={PROJECT.repo} target="_blank" rel="noreferrer">
            <span className="donate-star-icon">★</span>
            <span>
              <strong>{tr('去 GitHub 点 Star')}</strong>
              <small>{PROJECT.repoLabel}</small>
            </span>
          </a>
          <figure className="donate-qr">
            <img src="/receive-mark.jpg" alt={tr('微信支付收款码')} width={200} height={272} />
            <figcaption>{tr('微信扫码，小额打赏')}</figcaption>
          </figure>
        </div>
      </section>

      <section className="section about-sec">
        <h2>{tr('主要能力')}</h2>
        <ul className="about-list about-list-wide">
          {CAPABILITIES.map((c) => (
            <li key={c}>{tr(c)}</li>
          ))}
        </ul>
      </section>

      <section className="section about-sec">
        <h2>{tr('技术栈')}</h2>
        <div className="about-chips">
          {STACK.map((s) => (
            <span key={s} className="tag">
              {s}
            </span>
          ))}
        </div>
      </section>

      <section className="section about-sec">
        <h2>{tr('许可与致谢')}</h2>
        <div className="about-notes">
          <p className="about-note">{tr(GPL_NOTICE)}</p>
          <p className="about-note">{tr(FONT_LICENSES)}</p>
          <p className="about-note">{tr(DRAWER_HINT)}</p>
        </div>
      </section>

      <section className="cta">
        <h2>{tr('开始做一个动图')}</h2>
        <p>{tr('图层、关键帧、时间轴都在浏览器里完成；导入 GIF、视频或整个图片文件夹， 叠加文字与小物件后按平台规范导出。')}</p>
        <button className="btn primary lg" onClick={onEnter}>{tr('进入工作台')}</button>
      </section>

      <footer className="landing-foot">
        <span>
          {tr(PROJECT.name)} · {PROJECT.code}
          <span className="foot-sep">·</span>
          <a href={PROJECT.repo} target="_blank" rel="noreferrer">
            {PROJECT.repoLabel}
          </a>
          <span className="foot-sep">·</span>
          {tr('作者')} {tr(AUTHOR.name)}
          <a href={`mailto:${AUTHOR.email}`} className="foot-mail">
            {AUTHOR.email}
          </a>
        </span>
        <span className="hint">{tr('由 Node.js 直接承载运行 · 图像处理全程在浏览器本地完成')}</span>
      </footer>
    </div>
  );
}
