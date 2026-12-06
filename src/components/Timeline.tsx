import { useEffect, useRef } from 'react';
import { useEditor } from '../store/editor';

export default function Timeline() {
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
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        setTime(Math.max(0, time - 1 / scene.fps));
      } else if (e.key === 'ArrowRight') {
        setTime(Math.min(scene.duration, time + 1 / scene.fps));
      } else if (e.key === 'k' && selectedId) {
        addKeyframe(selectedId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [time, scene.fps, scene.duration, togglePlay, setTime, selectedId, addKeyframe]);

  const pct = (time / scene.duration) * 100;
  const frameCount = Math.max(2, Math.round(scene.duration * scene.fps));

  // 关键帧标记
  const allKfs = scene.layers.flatMap((l) =>
    l.keyframes.map((k) => ({ t: k.t, lid: l.id, name: l.name, sel: l.id === selectedId }))
  );

  return (
    <div className="timeline">
      <div className="timeline-controls">
        <button className="btn primary icon" onClick={togglePlay} title="播放/暂停 (空格)">
          {playing ? '❚❚' : '▶'}
        </button>
        <button className="btn ghost icon" onClick={() => setTime(0)} title="回到开头">
          ⏮
        </button>
        <div className="time-readout mono">
          {time.toFixed(2)}
          <span style={{ color: 'var(--text-faint)' }}> / {scene.duration.toFixed(2)}s</span>
        </div>
        <span className="tag">{frameCount} 帧</span>
        <span className="tag">{scene.fps} fps</span>
        <button
          className="btn sm"
          onClick={() => selectedId && addKeyframe(selectedId)}
          disabled={!selectedId}
          title="在当前位置插入关键帧 (K)"
        >
          ◆ 插帧
        </button>
      </div>

      <div className="timeline-body">
        <div
          className="track"
          ref={trackRef}
          onPointerDown={(e) => {
            scrubbing.current = true;
            seek(e.clientX);
          }}
        >
          {/* 帧刻度 */}
          <div className="track-ticks">
            {Array.from({ length: Math.min(20, frameCount) + 1 }).map((_, i) => {
              const t = (i / Math.min(20, frameCount)) * scene.duration;
              return (
                <span key={i} className="tick" style={{ left: `${(t / scene.duration) * 100}%` }}>
                  {t.toFixed(1)}
                </span>
              );
            })}
          </div>

          <div className="track-rail">
            <div className="track-fill" style={{ width: `${pct}%` }} />
          </div>

          {allKfs.map((k, i) => (
            <button
              key={i}
              className={`kf-mark ${k.sel ? 'sel' : ''}`}
              style={{ left: `${(k.t / scene.duration) * 100}%` }}
              title={`${k.name} @ ${k.t.toFixed(2)}s`}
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