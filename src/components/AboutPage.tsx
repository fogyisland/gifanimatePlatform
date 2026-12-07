import { useEffect, useState } from 'react';
import { AUTHOR, CAPABILITIES, HIGHLIGHTS, PROJECT, STACK } from '../lib/about';
import { DRAWER_HINT, FONT_LICENSES, GPL_NOTICE } from '../lib/licenses';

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
        <div className="brand" onClick={onBack} title="返回首页">
          <span className="brand-mark" />
          <span className="brand-name">{PROJECT.name}</span>
          <span className="brand-badge">{PROJECT.code}</span>
        </div>
        <div className="row" style={{ gap: 20 }}>
          <button className="nav-link as-btn" onClick={onBack}>
            返回首页
          </button>
          <button className="btn primary" onClick={onEnter}>
            进入工作台
          </button>
        </div>
      </nav>

      <header className="about-hero">
        <div className="eyebrow">About the project</div>
        <h1>关于这个项目</h1>
        <p className="hero-sub">{PROJECT.summary}</p>
        <div className="about-stats">
          {HIGHLIGHTS.map((h) => (
            <div key={h.value}>
              <div className="stat-big">{h.value}</div>
              <div className="stat-cap">{h.caption}</div>
            </div>
          ))}
        </div>
      </header>

      <section className="section about-sec">
        <div className="about-cards">
          <article className="about-sec-card">
            <h3>作者</h3>
            <dl className="about-kv">
              <dt>姓名</dt>
              <dd>{AUTHOR.name}</dd>
              <dt>邮箱</dt>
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
            <h3>项目仓库</h3>
            <dl className="about-kv">
              <dt>地址</dt>
              <dd>
                <a href={PROJECT.repo} target="_blank" rel="noreferrer">
                  {PROJECT.repoLabel}
                </a>
              </dd>
              <dt>反馈</dt>
              <dd>
                <a href={`${PROJECT.repo}/issues`} target="_blank" rel="noreferrer">
                  提交 Issue
                </a>
              </dd>
              <dt>版本</dt>
              <dd className="mono">v{PROJECT.version}</dd>
              {meta.buildId && (
                <>
                  <dt>构建</dt>
                  <dd className="mono">{meta.buildId}</dd>
                </>
              )}
              {meta.runtime && (
                <>
                  <dt>运行时</dt>
                  <dd className="mono">{meta.runtime}</dd>
                </>
              )}
            </dl>
          </article>
        </div>
      </section>

      <section className="section about-sec">
        <h2>主要能力</h2>
        <ul className="about-list about-list-wide">
          {CAPABILITIES.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      <section className="section about-sec">
        <h2>技术栈</h2>
        <div className="about-chips">
          {STACK.map((s) => (
            <span key={s} className="tag">
              {s}
            </span>
          ))}
        </div>
      </section>

      <section className="section about-sec">
        <h2>许可与致谢</h2>
        <div className="about-notes">
          <p className="about-note">{GPL_NOTICE}</p>
          <p className="about-note">{FONT_LICENSES}</p>
          <p className="about-note">{DRAWER_HINT}</p>
        </div>
      </section>

      <section className="cta">
        <h2>开始做一个动图</h2>
        <p>
          图层、关键帧、时间轴都在浏览器里完成；导入 GIF、视频或整个图片文件夹，
          叠加文字与小物件后按平台规范导出。
        </p>
        <button className="btn primary lg" onClick={onEnter}>
          进入工作台
        </button>
      </section>

      <footer className="landing-foot">
        <span>
          {PROJECT.name} · {PROJECT.code}
          <span className="foot-sep">·</span>
          <a href={PROJECT.repo} target="_blank" rel="noreferrer">
            {PROJECT.repoLabel}
          </a>
          <span className="foot-sep">·</span>
          作者 {AUTHOR.name}
          <a href={`mailto:${AUTHOR.email}`} className="foot-mail">
            {AUTHOR.email}
          </a>
        </span>
        <span className="hint">由 Node.js 直接承载运行 · 图像处理全程在浏览器本地完成</span>
      </footer>
    </div>
  );
}