import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../store/editor';
import { fixed, tickLabel, tickStep } from '../lib/format';
import { tr } from '../lib/i18n';
import { isOverlayOpen } from '../lib/overlay';
import type { Layer } from '../lib/types';

/** 每个图层一条轨道的配色：和左栏图层图标同一套，扫一眼就知道是哪一层 */
function layerIcon(l: Layer): string {
  switch (l.type) {
    case 'text':
      return 'T';
    case 'image':
      return '▣';
    case 'sequence':
      return '▶';
    case 'sticker':
      return '✦';
    case 'particles':
      return '✧';
    default:
      return l.shape === 'ellipse' ? '◯' : l.shape === 'triangle' ? '△' : '▭';
  }
}

/** 轨道行高：关键帧和该层「有动画的时间段」都要看得清 */
const ROW_H = 26;

export default function Timeline({ simple = false }: { simple?: boolean }) {
  const scene = useEditor((s) => s.scene);
  const time = useEditor((s) => s.time);
  const playing = useEditor((s) => s.playing);
  const setTime = useEditor((s) => s.setTime);
  const togglePlay = useEditor((s) => s.togglePlay);
  const selectedId = useEditor((s) => s.selectedLayerId);
  const selectLayer = useEditor((s) => s.selectLayer);
  const addKeyframe = useEditor((s) => s.addKeyframe);
  const removeKeyframe = useEditor((s) => s.removeKeyframe);

  const trackRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);
  // 悬停时显示该位置的时间和帧号，拖动前就能预判落点
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  // 用户手动折叠轨道区：宽屏默认展开，一旦手动收起就记在本地
  const [rowsOpen, setRowsOpen] = useState(() => {
    if (typeof localStorage === 'undefined') return true;
    const v = localStorage.getItem('colortrue.timelineRows');
    // 窄屏（≤760px）时间轴整块被隐藏，宽度判断只作兜底，不影响桌面
    if (v !== null) return v !== '0';
    return !(typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches);
  });
  const toggleRows = () => {
    setRowsOpen((v) => {
      localStorage.setItem('colortrue.timelineRows', v ? '0' : '1');
      return !v;
    });
  };

  // 刻度步长依赖可用宽度：手机上和电脑上格数不同，但都落在整帧边界
  const [trackW, setTrackW] = useState(900);
  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setTrackW(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [rowsOpen, simple]);

  const step = tickStep(scene.duration, scene.fps, Math.max(240, trackW));
  const ticks = useMemo(() => {
    const out: { t: number; label: string }[] = [];
    const n = Math.floor(scene.duration / step + 1e-6);
    for (let i = 0; i <= n; i++) out.push({ t: i * step, label: tickLabel(step, i) });
    // 末尾补一个总时长标签，否则「3s 的工程」右边缺口看着像没用满
    if (out.length && scene.duration - out[out.length - 1].t > step * 0.35) {
      out.push({ t: scene.duration, label: tickLabel(scene.duration / scene.fps, scene.fps) });
    }
    return out;
  }, [step, scene.duration, scene.fps]);

  const seek = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    // 吸附到整帧：导出是按帧取的，停在半帧位置上画面和关键帧都对不上
    const snapped = Math.round((p * scene.duration) * scene.fps) / scene.fps;
    setTime(Math.min(scene.duration, snapped));
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (scrubbing.current) seek(e.clientX);
    };
    const onUp = () => {
      scrubbing.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [scene.duration, scene.fps]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      // 弹窗打开时时间轴快捷键全部让路：导出面板里按空格不该让背后开始播放
      if (isOverlayOpen()) return;
      // 焦点在按钮/链接上时，空格是「激活这个控件」，不能拿去播放/暂停。
      // 不排除的话，键盘用户 Tab 到任何按钮按空格都只会让动画开始播，
      // 按钮永远点不中（WCAG 2.1.1）。
      if (target.closest('button, a[href], [role="button"], [role="radio"], summary')) return;
      // 时间轴自身是 slider，方向键由它的 onKeyDown 处理，这里不重复响应
      if (target.getAttribute('role') === 'slider') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        setTime(Math.max(0, time - 1 / scene.fps));
      } else if (e.key === 'ArrowRight') {
        setTime(Math.min(scene.duration, time + 1 / scene.fps));
      } else if (e.key === 'k' && selectedId && !simple) {
        // 简单版没有插帧入口，快捷键也不该偷偷生效
        addKeyframe(selectedId);
      }
      // Delete 不在这里接管：它的语义是删图层（见 App 的全局键位），
      // 关键帧的删除走双击标记和右栏列表，避免同一个键两种含义
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [time, scene.fps, scene.duration, togglePlay, setTime, selectedId, addKeyframe, simple]);

  const pct = (time / scene.duration) * 100;
  const frameCount = Math.max(2, Math.round(scene.duration * scene.fps));
  const frameNow = Math.round(time * scene.fps);

  /** 悬停提示（约 110px 宽）贴到时间轴两端时向内让位，避免被裁掉 */
  const tipOffset = (x: number) => {
    const half = 56;
    const w = Math.max(240, trackW);
    const px = x * w;
    if (px < half) return half - px;
    if (px > w - half) return w - half - px;
    return 0;
  };


  // 图层从下往上排（画在最底下的图层在最上面），和左栏图层列表顺序一致。
  // 有动画的层排前面，没动画的不白占位置（导出时它们只是静态画面）
  const rows = [...scene.layers]
    .reverse()
    .sort((a, b) => Number(b.keyframes.length > 0) - Number(a.keyframes.length > 0));
  const selected = scene.layers.find((l) => l.id === selectedId) ?? null;
  const showRows = !simple && rowsOpen;
  const rowAreaH = showRows ? Math.min(130, rows.length * ROW_H) : 0;
  /** 拖动关键帧改时间：一次拖动只留一条撤销 */
  const dragKf = (e: React.PointerEvent, lid: string, index: number) => {
    e.stopPropagation();
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const id = lid;
    let idx = index;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const p = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      const t = Math.round(p * scene.duration * scene.fps) / scene.fps;
      if (!moved) {
        useEditor.getState().commit();
        moved = true;
      }
      // 越过邻居后数组会重排，下标跟着新位置走，否则拖过头会反复跳
      idx = useEditor.getState().moveKeyframe(id, idx, t);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      className={`timeline ${showRows ? 'tall' : ''} ${simple ? 'compact' : ''}`}
      style={{ ['--row-area' as string]: `${rowAreaH}px` }}
    >
      <div className="timeline-controls">
        <button
          className="btn primary icon"
          onClick={togglePlay}
          title={tr('播放/暂停 (空格)')}
          aria-label={playing ? tr('暂停') : tr('播放')}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        {!simple && (
          <button className="btn ghost icon" onClick={() => setTime(0)} title={tr('回到开头')} aria-label={tr('回到开头')}>
            ⏮
          </button>
        )}
        <div className="time-readout mono" aria-live="off">
          {/* 读数和当前帧放一起：调动画时最常看的是「第几帧」，秒数只是辅助 */}
          <span className="tc">{fixed(time, 2)}</span>
          <span className="tc-dim"> / {fixed(scene.duration, 2)}s</span>
          <span className="tc-frame">{tr('第 {0} / {1} 帧', (frameNow + 1), (frameCount))}</span>
        </div>
        {!simple && <span className="tag">{scene.fps} fps</span>}
        {!simple && selected && selected.keyframes.length > 0 && (
          <span className="tag kf-count">
            {tr('{0} 个关键帧', selected.keyframes.length)}
          </span>
        )}
        {/* 简单版只留「播放 + 进度」：关键帧是专业版的东西，
            但用户仍然需要看到动画动起来，所以轨道保留、插帧和关键帧标记藏掉 */}
        {!simple && (
          <button
            className="btn sm tl-addkf"
            onClick={() => selectedId && addKeyframe(selectedId)}
            disabled={!selectedId}
            title={selectedId ? tr('在当前位置插入关键帧 (K)') : tr('先选中一个图层')}
          >{tr('◆ 插帧')}</button>
        )}
        {!simple && (
          <button
            className="btn ghost icon tl-rows-toggle"
            onClick={toggleRows}
            aria-expanded={rowsOpen}
            title={rowsOpen ? tr('收起图层轨道') : tr('展开图层轨道')}
            aria-label={rowsOpen ? tr('收起图层轨道') : tr('展开图层轨道')}
          >
            {rowsOpen ? '⌃' : '⌄'}
          </button>
        )}
      </div>

      {/* 刻度、进度条、关键帧、播放头都放在 .track 里，而 .track 自己让出
          --name-w 给图层名浮板 —— 于是它们共用 0%~100% 这一套坐标，
          关键帧的 x 和刻度永远对得上，播放头的 0 也不会落到进度条外面。 */}
      <div className="timeline-body">
        <div
          className="track"
          role="slider"
          tabIndex={0}
          aria-label={tr('时间轴')}
          aria-valuemin={0}
          aria-valuemax={scene.duration}
          aria-valuenow={Math.round(time * 100) / 100}
          aria-valuetext={tr('{0} 秒，第 {1} 帧', (fixed(time, 2)), (frameNow + 1))}
          onPointerDown={(e) => {
            const t = e.target as HTMLElement;
            // 关键帧标记自己处理拖动；轨道区里各行（名称 / 轨道）各自处理
            if (t.closest('.kf-mark') || t.closest('.track-rows')) return;
            scrubbing.current = true;
            seek(e.clientX);
          }}
          onPointerMove={(e) => {
            if ((e.target as HTMLElement).closest('.track-rows')) {
              setHover(null);
              return;
            }
            const el = trackRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const p = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            setHover({ x: p, t: p * scene.duration });
          }}
          onPointerLeave={() => setHover(null)}
          onKeyDown={(e) => {
            // 键盘可操作：滑块角色要求能直接用方向键调
            if (e.key === 'Home') {
              e.preventDefault();
              setTime(0);
            } else if (e.key === 'End') {
              e.preventDefault();
              setTime(scene.duration);
            }
          }}
        >
          {/* 刻度 / 进度条 / 轨道行 / 播放头都以 --name-w 为同一左边界：
              前三个在流内自带 margin-left，播放头挂在一块同宽的覆盖层上，
              于是四者的 0%~100% 是同一把尺子。图层名不在坐标区里，
              它是每行最左边 78px 的独立列（行本身 padding-left 让出这段）。 */}
          <div className="track-ticks">
            {ticks.map((tk, i) => (
              <div
                key={i}
                className={`tick ${i === 0 ? 'first' : ''} ${i === ticks.length - 1 ? 'last' : ''}`}
                style={{ left: `${(tk.t / scene.duration) * 100}%` }}
              >
                <span>{tk.label}</span>
                <i />
              </div>
            ))}
          </div>

          <div className="track-rail">
            <div className="track-fill" style={{ width: `${pct}%` }} />
          </div>

          {showRows && (
            <div className="track-rows" style={{ maxHeight: rowAreaH }}>
              {rows.length === 0 && (
                <div className="tl-empty">{tr('还没有图层：从左栏「添加内容」开始')}</div>
              )}
              {rows.map((l) => {
                const ks = l.keyframes;
                const on = l.id === selectedId;
                // 该层「有动画」的区间：第一个到最后一个关键帧之间用实色底
                const span = ks.length > 1
                  ? { left: `${(ks[0].t / scene.duration) * 100}%`, width: `${((ks[ks.length - 1].t - ks[0].t) / scene.duration) * 100}%` }
                  : null;
                return (
                  <div
                    key={l.id}
                    className={`tl-row ${on ? 'on' : ''}`}
                    style={{ height: ROW_H }}
                  >
                    {/* 名称列：行内最左边固定的 78px，和代号区的左边界一致 */}
                    <button
                      className="tl-row-pick"
                      aria-label={tr('选中{0}', (l.name))}
                      onClick={() => selectLayer(l.id)}
                    >
                      <span className="tl-row-icon">{layerIcon(l)}</span>
                      <span className="tl-row-name">{l.name}</span>
                    </button>
                    <div
                      className="tl-row-lane"
                      title={l.name}
                      onPointerDown={(e) => {
                        // 点到关键帧时交给标记自己，不要在空白处再插一个
                        if ((e.target as HTMLElement).closest('.kf-mark')) return;
                        selectLayer(l.id);
                        addKeyframe(l.id, time);
                      }}
                    >
                      {span && <div className="tl-row-span" style={span} />}
                      {ks.map((k, i) => (
                        <button
                          key={`${l.id}-${i}-${k.t.toFixed(3)}`}
                          className={`kf-mark ${on ? 'sel' : ''}`}
                          style={{ left: `${(k.t / scene.duration) * 100}%` }}
                          title={tr('{0} 秒 · 拖动可改时间，双击删除', (fixed(k.t, 2)))}
                          aria-label={tr('{0} 的关键帧，{1} 秒', (l.name), (fixed(k.t, 2)))}
                          onPointerDown={(e) => dragKf(e, l.id, i)}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            removeKeyframe(l.id, i);
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            selectLayer(l.id);
                            setTime(k.t);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 覆盖层：只放播放头和悬停线，左边界与刻度 / 进度条 / 轨道列对齐 */}
          <div className="track-scale" ref={trackRef}>
            {hover && !scrubbing.current && (
              <div className="track-hover" style={{ left: `${hover.x * 100}%` }}>
                <span className="mono" style={{ transform: `translate(calc(-50% + ${tipOffset(hover.x)}px), -4px)` }}>
                  {fixed(hover.t, 2)}{tr('s · 帧')} {Math.round(hover.t * scene.fps) + 1}
                </span>
              </div>
            )}

            <div className="playhead" style={{ left: `${pct}%` }}>
              <div className="playhead-grip" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
