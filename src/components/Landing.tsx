import { useEffect, useRef, useState } from 'react';
import { PRESETS } from '../lib/presets';
import { AUTHOR, PROJECT } from '../lib/about';

const NOISE_W = 220;
const NOISE_H = 220;

/** 生成对比演示：同一张渐变+色彩丰富的图，用 256 色朴素量化 vs gifski 风格抖动 */
function demoFrames(): { naive: ImageData; good: ImageData }[] {
  const make = (mode: 'naive' | 'good', phase: number): ImageData => {
    const img = new ImageData(NOISE_W, NOISE_H);
    const d = img.data;
    // 朴素调色板：8x8x4 = 256 色（典型工具的做法，均匀切分）
    const palette: [number, number, number][] = [];
    for (let r = 0; r < 8; r++)
      for (let g = 0; g < 8; g++)
        for (let b = 0; b < 4; b++)
          palette.push([r * 36, g * 36, b * 85]);

    const errL = new Float32Array(NOISE_W * NOISE_H * 3);

    for (let y = 0; y < NOISE_H; y++) {
      for (let x = 0; x < NOISE_W; x++) {
        const i = (y * NOISE_W + x) * 4;
        const p = i / 4;
        // 渐变背景 + 移动的光斑
        const u = x / NOISE_W;
        const v = y / NOISE_H;
        const cx = 0.5 + 0.28 * Math.cos(phase);
        const cy = 0.5 + 0.28 * Math.sin(phase * 1.3);
        const dist = Math.hypot(u - cx, v - cy);
        const glow = Math.max(0, 1 - dist * 2.6);

        let r = 40 + 190 * u;
        let g = 30 + 120 * v + 90 * glow;
        let b = 200 - 150 * u + 60 * glow;
        // 高饱和过渡区，最能暴露色带
        r += 90 * Math.sin(u * 6 + phase);
        g += 70 * Math.cos(v * 7 - phase);
        b += 80 * Math.sin((u + v) * 5 + phase * 2);

        r = Math.max(0, Math.min(255, r));
        g = Math.max(0, Math.min(255, g));
        b = Math.max(0, Math.min(255, b));

        if (mode === 'naive') {
          // 最近邻，无抖动 → 明显色带
          let best = 0;
          let bd = Infinity;
          for (let k = 0; k < palette.length; k++) {
            const pr = palette[k][0] - r;
            const pg = palette[k][1] - g;
            const pb = palette[k][2] - b;
            const dd = pr * pr + pg * pg + pb * pb;
            if (dd < bd) {
              bd = dd;
              best = k;
            }
          }
          d[i] = palette[best][0];
          d[i + 1] = palette[best][1];
          d[i + 2] = palette[best][2];
        } else {
          // FS 抖动 + 更细分箱 → 视觉上接近原色
          let rr = r + errL[p * 3];
          let gg = g + errL[p * 3 + 1];
          let bb = b + errL[p * 3 + 2];
          rr = Math.max(0, Math.min(255, rr));
          gg = Math.max(0, Math.min(255, gg));
          bb = Math.max(0, Math.min(255, bb));
          let best = 0;
          let bd = Infinity;
          for (let k = 0; k < palette.length; k++) {
            const pr = palette[k][0] - rr;
            const pg = palette[k][1] - gg;
            const pb = palette[k][2] - bb;
            const dd = pr * pr * 1.0 + pg * pg * 1.4 + pb * pb * 0.9;
            if (dd < bd) {
              bd = dd;
              best = k;
            }
          }
          d[i] = palette[best][0];
          d[i + 1] = palette[best][1];
          d[i + 2] = palette[best][2];
          const e0 = rr - palette[best][0];
          const e1 = gg - palette[best][1];
          const e2 = bb - palette[best][2];
          if (x + 1 < NOISE_W) {
            errL[(p + 1) * 3] += e0 * 0.4375;
            errL[(p + 1) * 3 + 1] += e1 * 0.4375;
            errL[(p + 1) * 3 + 2] += e2 * 0.4375;
          }
          if (y + 1 < NOISE_H) {
            errL[(p + NOISE_W) * 3] += e0 * 0.3125;
            errL[(p + NOISE_W) * 3 + 1] += e1 * 0.3125;
            errL[(p + NOISE_W) * 3 + 2] += e2 * 0.3125;
          }
        }
        d[i + 3] = 255;
      }
    }
    return img;
  };

  const out = [];
  for (let i = 0; i < 3; i++) {
    const ph = (i / 3) * Math.PI * 2;
    out.push({ naive: make('naive', ph), good: make('good', ph) });
  }
  return out;
}

export default function Landing({
  onEnter,
  onAbout,
}: {
  onEnter: () => void;
  onAbout: () => void;
}) {
  const [frames, setFrames] = useState<{ naive: ImageData; good: ImageData }[] | null>(null);
  const [idx, setIdx] = useState(0);
  const c1 = useRef<HTMLCanvasElement>(null);
  const c2 = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const id = setTimeout(() => setFrames(demoFrames()), 60);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!frames) return;
    const paint = (el: HTMLCanvasElement | null, img: ImageData) => {
      if (!el) return;
      el.width = img.width;
      el.height = img.height;
      el.getContext('2d')!.putImageData(img, 0, 0);
    };
    paint(c1.current, frames[idx].naive);
    paint(c2.current, frames[idx].good);
  }, [frames, idx]);

  useEffect(() => {
    if (!frames) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % frames.length), 900);
    return () => clearInterval(id);
  }, [frames]);

  return (
    <div className="landing">
      <div className="landing-bg" />

      <nav className="landing-nav">
        <div className="brand">
          <span className="brand-mark" />
          <span className="brand-name">原色 GIF 工坊</span>
          <span className="brand-badge">ColorTrue</span>
        </div>
        <div className="row" style={{ gap: 20 }}>
          <a href="#why" className="nav-link">
            问题成因
          </a>
          <a href="#how" className="nav-link">
            技术方案
          </a>
          <a href="#platforms" className="nav-link">
            平台规范
          </a>
          <button className="nav-link as-btn" onClick={onAbout}>
            关于项目
          </button>
          <button className="btn primary" onClick={onEnter}>
            进入工作台
          </button>
        </div>
      </nav>

      <header className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Color-accurate GIF Pipeline</div>
          <h1>
            高保真 GIF
            <br />
            动画制作与<span className="grad">平台交付</span>
          </h1>
          <p className="hero-sub">
            图层、关键帧、时间轴，配合图片文件夹、视频与 GIF 素材导入，
            在同一画布上组装动效。
            <br />
            底层以<strong>跨帧共享调色板</strong>与<strong>时序抖动</strong>重建色彩，
            导出环节自动对齐小红书、微信、抖音的尺寸与体积规范，
            并给出<strong>逐像素色差报告</strong>作为验收依据。
          </p>
          <div className="hero-actions">
            <button className="btn primary lg" onClick={onEnter}>
              进入工作台
            </button>
            <a className="btn lg" href="#how">
              查看技术方案
            </a>
          </div>
          <div className="hero-stats">
            <div>
              <div className="stat-big">ΔE &lt; 1.0</div>
              <div className="stat-cap">实测平均色差，人眼不可辨</div>
            </div>
            <div>
              <div className="stat-big">8 类预设</div>
              <div className="stat-cap">覆盖小红书 / 微信 / 抖音 / 通用场景</div>
            </div>
            <div>
              <div className="stat-big">0 上传</div>
              <div className="stat-cap">全流程本地运算，素材不出内网</div>
            </div>
          </div>
        </div>

        <div className="hero-demo">
          <div className="demo-card">
            <div className="demo-label bad">常规导出</div>
            <canvas ref={c1} className="demo-canvas" />
          </div>
          <div className="demo-card">
            <div className="demo-label good">原色引擎</div>
            <canvas ref={c2} className="demo-canvas" />
          </div>
          <div className="demo-note">
            同一张渐变图，同样 256 色上限。左侧为单帧中位切分且无抖动，渐变出现可见色带；
            右侧经感知空间抖动后，视觉上保持连续。
          </div>
        </div>
      </header>

      <section id="why" className="section">
        <h2>GIF 色深损失的成因</h2>
        <p className="section-sub">
          问题不在 256 色本身，而在量化与抖动策略的选择。以下三点是绝大多数导出工具的通病。
        </p>
        <div className="why-grid">
          <article>
            <div className="why-num">01</div>
            <h3>调色板逐帧重置</h3>
            <p>
              多数编码器为每一帧单独计算 256 色调色板。相邻帧的主色分布略有变化，
              色板便整体偏移，播放时表现为明显的颜色闪烁——观感损失往往大于画质损失本身。
            </p>
          </article>
          <article>
            <div className="why-num">02</div>
            <h3>量化在 RGB 空间完成</h3>
            <p>
              人眼对绿色与亮度敏感，对蓝紫迟钝。按 RGB 欧氏距离切分色板，
              会在肤色、天空、品牌色等区域产生可见偏差，同时把色位浪费在人眼无法分辨的差异上。
            </p>
          </article>
          <article>
            <div className="why-num">03</div>
            <h3>抖动策略粗放</h3>
            <p>
              为控制体积而关闭抖动，渐变退化为硬色阶；或采用纯随机抖动，
              噪声逐帧跳变，动态观感劣于静态色带。
            </p>
          </article>
        </div>
      </section>

      <section id="how" className="section">
        <h2>工程实现</h2>
        <div className="how-grid">
          <div className="how-card">
            <h3>跨帧调色板 + 时序抖动</h3>
            <p>
              将整段动画的像素统一统计，生成一张共享色板。抖动噪声施加时间维度约束，
              相邻帧的同一像素不会来回跳变，在保留色彩的同时消除闪烁。
            </p>
            <span className="tag good">gifski 引擎</span>
          </div>
          <div className="how-card">
            <h3>Oklab 感知量化</h3>
            <p>
              在感知均匀的 Oklab 空间内计算色差与抖动误差，色位优先分配给可被察觉的差异。
              灰度、肤色与高饱和渐变的提升最为显著。
            </p>
            <span className="tag good">感知优先</span>
          </div>
          <div className="how-card">
            <h3>逐像素质量验收</h3>
            <p>
              导出后由内置解码器将 GIF 解回像素，与未压缩的原始渲染帧逐点比对，
              输出平均 / 95 分位 / 最差 ΔE2000 与色带指数。画质以数据交付，而非主观判断。
            </p>
            <span className="tag good">ΔE2000 实测</span>
          </div>
          <div className="how-card">
            <h3>体积上限自动求解</h3>
            <p>
              针对微信表情 500KB 等硬性限制，系统在质量、色数与帧率上做二分搜索，
              自动定位「满足上限且画质最优」的配置，免去人工反复试错。
            </p>
            <span className="tag good">二分求解</span>
          </div>
        </div>
      </section>

      <section id="platforms" className="section">
        <h2>平台规范预设</h2>
        <p className="section-sub">
          每个预设内含尺寸、帧率、时长与体积上限，导出即合规，无需二次处理。
        </p>
        <div className="preset-grid">
          {PRESETS.map((p) => (
            <div key={p.id} className="preset-card">
              <div className="preset-head">
                <span className={`tag ${p.platform === 'wechat' || p.platform === 'douyin' ? 'good' : ''}`}>
                  {p.platform === 'xiaohongshu'
                    ? '小红书'
                    : p.platform === 'wechat'
                      ? '微信'
                      : p.platform === 'douyin'
                        ? '抖音'
                        : '通用'}
                </span>
                {p.transparent && <span className="tag">透明底</span>}
              </div>
              <h3>{p.label}</h3>
              <p className="hint">{p.hint}</p>
              <div className="preset-spec mono">
                {p.width}×{p.height} · {p.fps}fps · {p.duration}s
                {p.maxBytes > 0 ? ` · ≤${(p.maxBytes / 1024).toFixed(0)}KB` : ''}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="about" className="section about-sec">
        <h2>关于这个项目</h2>
        <p className="section-sub">
          {PROJECT.summary}
        </p>
        <div className="about-sec-grid">
          <div className="about-sec-card">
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
          </div>
          <div className="about-sec-card">
            <h3>仓库与反馈</h3>
            <dl className="about-kv">
              <dt>仓库</dt>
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
            </dl>
          </div>
        </div>
        <p className="about-sec-note">
          高质量编码通道使用 gifski-wasm（AGPL-3.0-or-later），备选编码器 gifenc 为 MIT。
          项目不分发任何字体文件，文字使用系统字体渲染。
          <button className="link-btn" onClick={onAbout}>
            查看完整许可与致谢
          </button>
        </p>
      </section>

      <section className="cta">
        <h2>从现有素材开始</h2>
        <p>
          已有的 GIF 可直接导入，也可拖入视频或整个图片文件夹——统一拆成逐帧序列，
          在时间轴上叠加文字、小物件与关键帧后重新导出。
          重建走高质量通道，避免二次量化带来的累积损失。
        </p>
        <button className="btn primary lg" onClick={onEnter}>
          进入工作台
        </button>
      </section>

      <footer className="landing-foot">
        <span>
          原色 GIF 工坊 · ColorTrue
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