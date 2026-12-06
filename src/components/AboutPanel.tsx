import { useEffect, useState } from 'react';
import { AUTHOR, CAPABILITIES, HIGHLIGHTS, PROJECT, STACK } from '../lib/about';
import { DRAWER_HINT, FONT_LICENSES, GPL_NOTICE } from '../lib/licenses';

type Meta = { buildId?: string; runtime?: string };

/**
 * 关于面板：项目介绍、作者与仓库信息。
 *
 * 选抽屉而不是居中弹窗，是因为这里的信息是「读」而不是「操作」，
 * 从右侧滑出不会遮住画布，边看介绍边能对照左边的工作台。
 */
export default function AboutPanel({ onClose }: { onClose: () => void }) {
  const [meta, setMeta] = useState<Meta>({});

  // 构建标识与运行时从服务端拿，这样「关于」里显示的版本能和部署对得上
  useEffect(() => {
    let alive = true;
    fetch('/api/meta')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d) setMeta({ buildId: d.buildId, runtime: d.runtime });
      })
      .catch(() => {
        /* 静态托管或离线时不显示构建信息，不影响面板本身 */
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <aside
        className="modal about-modal"
        role="dialog"
        aria-modal="true"
        aria-label="关于原色 GIF 工坊"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div className="about-id">
            <span className="brand-mark" />
            <div>
              <div className="modal-title">
                {PROJECT.name}
                <span className="brand-badge">{PROJECT.code}</span>
              </div>
              <div className="hint">
                v{PROJECT.version} · {PROJECT.tagline}
              </div>
            </div>
          </div>
          <button className="btn ghost icon" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="about-body">
          <p className="about-summary">{PROJECT.summary}</p>

          <div className="about-stats">
            {HIGHLIGHTS.map((h) => (
              <div key={h.value}>
                <div className="stat-big">{h.value}</div>
                <div className="stat-cap">{h.caption}</div>
              </div>
            ))}
          </div>

          <section className="about-section">
            <h4>主要能力</h4>
            <ul className="about-list">
              {CAPABILITIES.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>

          <section className="about-section">
            <h4>技术栈</h4>
            <div className="about-chips">
              {STACK.map((s) => (
                <span key={s} className="tag">
                  {s}
                </span>
              ))}
            </div>
          </section>

          <section className="about-section">
            <h4>作者</h4>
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
              {AUTHOR.homepage && (
                <>
                  <dt>主页</dt>
                  <dd>
                    <a href={AUTHOR.homepage} target="_blank" rel="noreferrer">
                      {AUTHOR.homepage.replace('https://', '')}
                    </a>
                  </dd>
                </>
              )}
            </dl>
          </section>

          <section className="about-section">
            <h4>项目仓库</h4>
            <dl className="about-kv">
              <dt>地址</dt>
              <dd>
                <a href={PROJECT.repo} target="_blank" rel="noreferrer">
                  {PROJECT.repoLabel}
                </a>
              </dd>
              <dt>问题反馈</dt>
              <dd>
                <a href={`${PROJECT.repo}/issues`} target="_blank" rel="noreferrer">
                  提交 Issue
                </a>
              </dd>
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
          </section>

          <section className="about-section">
            <h4>许可与致谢</h4>
            <p className="about-note">{GPL_NOTICE}</p>
            <p className="about-note">{FONT_LICENSES}</p>
            <p className="about-note">{DRAWER_HINT}</p>
          </section>
        </div>

        <footer className="about-foot">
          <span className="hint">图像处理全程在浏览器本地完成 · 由 Node.js 直接承载运行</span>
          <button className="btn sm" onClick={onClose}>
            关闭
          </button>
        </footer>
      </aside>
    </div>
  );
}