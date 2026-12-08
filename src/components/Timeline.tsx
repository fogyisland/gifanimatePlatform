import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../store/editor';
import { fixed, tidy } from '../lib/format';
import { tr } from '../lib/i18n';
import { isOverlayOpen } from '../lib/overlay';

export default function Timeline({ simple = false }: { simple?: boolean }) {
  const scene = useEditor((s) => s.scene);
  const time = useEditor((s) => s.time);
  const playing = useEditor((s) => s.playing);
  const setTime = useEditor((s) => s.setTime);
  const togglePlay = useEditor((s) => s.togglePlay);
  const selectedId = useEditor((s) => s.selectedLayerId);
  const selectLayer = useEditor((s) => s.selectLayer);
  const addKeyframe = useEditor((s) => s.addKeyframe);

  const trackRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);
  // 悬停时显示该位置的时间和帧号，拖动前就能预判落点
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);

  const seek = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setTime(p * scene.duration);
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
  }, [scene.duration]);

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
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [time, scene.fps, scene.duration, togglePlay, setTime, selectedId, addKeyframe, simple]);

  const pct = (time / scene.duration) * 100;
  const frameCount = Math.max(2, Math.round(scene.duration * scene.fps));

  // 关键帧标记
  const allKfs = scene.layers.flatMap((l) =>
    l.keyframes.map((k) => ({ t: k.t, lid: l.id, name: l.name, sel: l.id === selectedId }))
  );

  return (
    <div className="timeline">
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
          {fixed(time, 2)}
          <span style={{ color: 'var(--text-faint)' }}> / {fixed(scene.duration, 2)}s</span>
        </div>
        <span className="tag">{frameCount} {tr('帧')}</span>
        {!simple && <span className="tag">{scene.fps} fps</span>}
        {/* 简单版只留「播放 + 进度」：关键帧是专业版的东西，
            但用户仍然需要看到动画动起来，所以轨道保留、插帧和关键帧标记藏掉 */}
        {!simple && (
          <button
            className="btn sm"
            onClick={() => selectedId && addKeyframe(selectedId)}
            disabled={!selectedId}
            title={selectedId ? tr('在当前位置插入关键帧 (K)') : tr('先选中一个图层')}
          >{tr('◆ 插帧')}</button>
        )}
      </div>

      <div className="timeline-body">
        <div
          className="track"
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={tr('时间轴')}
          aria-valuemin={0}
          aria-valuemax={scene.duration}
          aria-valuenow={Math.round(time * 100) / 100}
          aria-valuetext={tr('{0} 秒，第 {1} 帧', (fixed(time, 2)), (Math.round(time * scene.fps) + 1))}
          onPointerDown={(e) => {
            scrubbing.current = true;
            seek(e.clientX);
          }}
          onPointerMove={(e) => {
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
          {/* 帧刻度 */}
          <div className="track-ticks">
            {Array.from({ length: Math.min(20, frameCount) + 1 }).map((_, i) => {
              const t = (i / Math.min(20, frameCount)) * scene.duration;
              return (
                <span key={i} className="tick" style={{ left: `${(t / scene.duration) * 100}%` }}>
                  {tidy(t, 1)}
                </span>
              );
            })}
          </div>

          <div className="track-rail">
            <div className="track-fill" style={{ width: `${pct}%` }} />
          </div>

          {hover && !scrubbing.current && (
            <div className="track-hover" style={{ left: `${hover.x * 100}%` }}>
              <span className="mono">
                {fixed(hover.t, 2)}{tr('s · 帧')} {Math.round(hover.t * scene.fps) + 1}
              </span>
            </div>
          )}

          {!simple && allKfs.map((k, i) => (
            <button
              key={i}
              className={`kf-mark ${k.sel ? 'sel' : ''}`}
              style={{ left: `${(k.t / scene.duration) * 100}%` }}
              title={`${k.name} @ ${fixed(k.t, 2)}s`}
              aria-label={tr('跳到 {0} 的关键帧，{1} 秒', (k.name), (fixed(k.t, 2)))}
              onClick={(e) => {
                e.stopPropagation();
                setTime(k.t);
                selectLayer(k.lid);
              }}
            />
          ))}

          <div className="playhead" style={{ left: `${pct}%` }}>
            <div className="playhead-grip" />
          </div>
        </div>
      </div>
    </div>
  );
}