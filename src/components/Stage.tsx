import { useEffect, useRef, useState } from 'react';
import { useEditor, assetStore } from '../store/editor';
import { drawScene } from '../lib/renderer';
import { resolveTransform } from '../lib/anim';
import type { Layer } from '../lib/types';
import { DEFAULT_STICKER_ID, makeStickerLayer, makeTextLayer } from '../lib/layerFactory';
import { fixed } from '../lib/format';

interface Props {
  onDropFiles: (files: FileList) => void;
  onOpenTemplates: () => void;
  onOpenImport: () => void;
}

export default function Stage({ onDropFiles, onOpenTemplates, onOpenImport }: Props) {
  const scene = useEditor((s) => s.scene);
  const time = useEditor((s) => s.time);
  const playing = useEditor((s) => s.playing);
  const zoom = useEditor((s) => s.zoom);
  const selectedId = useEditor((s) => s.selectedLayerId);
  const setTime = useEditor((s) => s.setTime);
  const selectLayer = useEditor((s) => s.selectLayer);
  const setBase = useEditor((s) => s.setBase);
  const assetsVersion = useEditor((s) => s.assetsVersion);
  const presetId = useEditor((s) => s.presetId);
  const setZoom = useEditor((s) => s.setZoom);
  const addLayer = useEditor((s) => s.addLayer);

  // 空画布引导按钮：和左侧面板用同一套默认值，避免两处各写一份
  const addQuick = (kind: 'text' | 'sticker') => {
    const layer =
      kind === 'text'
        ? makeTextLayer(scene.width)
        : makeStickerLayer(scene.width, DEFAULT_STICKER_ID);
    if (layer) addLayer(layer);
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; bx: number; by: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const lastFitRef = useRef('');

  // 画布尺寸变化（切换预设 / 套用模板）时自动适应窗口，避免小画布显示成一个小点
  useEffect(() => {
    const key = `${scene.width}x${scene.height}`;
    if (lastFitRef.current === key) return;
    lastFitRef.current = key;

    const el = wrapRef.current;
    if (!el) return;
    const availW = el.clientWidth - 80;
    const availH = el.clientHeight - 130;
    if (availW <= 0 || availH <= 0) return;
    setZoom(Math.min(availW / scene.width, availH / scene.height, 2));
  }, [scene.width, scene.height, setZoom]);

  // 主渲染
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = scene.width;
    canvas.height = scene.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;
    drawScene(ctx, scene, { time, assets: assetStore });
  }, [scene, time, assetsVersion]);

  // 播放循环
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let acc = useEditor.getState().time;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      acc += dt;
      if (acc >= scene.duration) acc = acc % scene.duration;
      setTime(acc);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, scene.duration, setTime]);

  // 触控板/滚轮缩放
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const z = useEditor.getState().zoom;
      useEditor.getState().setZoom(z * (e.deltaY > 0 ? 0.92 : 1.08));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const sceneToClient = (cx: number, cy: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((cx - rect.left) / rect.width) * scene.width,
      y: ((cy - rect.top) / rect.height) * scene.height,
    };
  };

  const hitTest = (px: number, py: number): Layer | null => {
    for (let i = scene.layers.length - 1; i >= 0; i--) {
      const l = scene.layers[i];
      if (!l.visible) continue;
      const tr = resolveTransform(l, time);
      if (tr.opacity < 0.02) continue;

      // 以中心点 + 平移计算局部坐标（忽略旋转缩放的精确命中，够用）
      const lx = (px - scene.width / 2 - tr.x) / tr.scale;
      const ly = (py - scene.height / 2 - tr.y) / tr.scale;

      let w = 0;
      let h = 0;
      if (l.type === 'image') {
        const asset = assetStore.get(l.assetId);
        w = l.width;
        h = asset ? (asset.height / asset.width) * w : w;
      } else if (l.type === 'shape') {
        w = l.width;
        h = l.height;
      } else if (l.type === 'sequence') {
        w = l.width;
        h = (l.srcHeight / l.srcWidth) * w;
      } else if (l.type === 'sticker') {
        w = l.size;
        h = l.size;
      } else {
        w = Math.max(80, l.text.length * l.fontSize * 0.6);
        h = l.fontSize * l.lineHeight * l.text.split('\n').length + 20;
      }
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return l;
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const { x, y } = sceneToClient(e.clientX, e.clientY);
    const hit = hitTest(x, y);
    if (!hit) {
      selectLayer(null);
      return;
    }
    selectLayer(hit.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    // 按下时就把「改动前」的状态推入历史。
    // 放到松手时提交的话，setBase 已经把位置改掉了，历史栈顶等于现状，
    // 用户按第一次撤销会没反应。
    useEditor.getState().commit();
    dragRef.current = {
      id: hit.id,
      startX: e.clientX,
      startY: e.clientY,
      bx: hit.base.x,
      by: hit.base.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const scaleX = scene.width / rect.width;
    const scaleY = scene.height / rect.height;
    const layer = scene.layers.find((l) => l.id === d.id);
    if (!layer) return;

    let nx = d.bx + (e.clientX - d.startX) * scaleX;
    let ny = d.by + (e.clientY - d.startY) * scaleY;
    if (e.shiftKey) {
      if (Math.abs(nx) < 12) nx = 0;
      if (Math.abs(ny) < 12) ny = 0;
    }
    setBase(d.id, { x: Math.round(nx), y: Math.round(ny) });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const displayW = scene.width * zoom;
  const selectedIndex = scene.layers.findIndex((l) => l.id === selectedId);

  return (
    <div className="stage-wrap" ref={wrapRef}>
      <div className="stage-toolbar">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn ghost icon" title="缩小" onClick={() => useEditor.getState().setZoom(zoom * 0.85)}>
            −
          </button>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)', minWidth: 40, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button className="btn ghost icon" title="放大" onClick={() => useEditor.getState().setZoom(zoom * 1.18)}>
            +
          </button>
          <button
            className="btn ghost sm"
            title="适应窗口"
            onClick={() => {
              const el = wrapRef.current;
              if (!el) return;
              const availW = el.clientWidth - 80;
              const availH = el.clientHeight - 120;
              useEditor.getState().setZoom(Math.min(availW / scene.width, availH / scene.height, 2));
            }}
          >
            适应
          </button>
        </div>

        <div className="row" style={{ gap: 6 }}>
          <span className="tag">{scene.width}×{scene.height}</span>
          <span className="tag">{scene.layers.length} 图层</span>
          <button
            className={`btn ghost sm ${showGuides ? 'active' : ''}`}
            onClick={() => setShowGuides((v) => !v)}
            title="显示安全区参考线"
          >
            参考线
          </button>
        </div>
      </div>

      <div
        className={`stage-viewport ${dragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) onDropFiles(e.dataTransfer.files);
        }}
      >
        <div
          className="stage-canvas-frame"
          style={{ width: displayW, height: scene.height * zoom }}
        >
          <canvas
            ref={canvasRef}
            className={scene.background.type === 'transparent' ? 'checker' : ''}
            style={{ width: displayW, height: scene.height * zoom, display: 'block', borderRadius: 2 }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          />

          {showGuides && (
            <div className="guides">
              <div className="guide safe" />
              <div className="guide v" />
              <div className="guide h" />
            </div>
          )}

          {selectedId && selectedIndex >= 0 && (
            <div className="selection-badge">
              已选 · {scene.layers[selectedIndex].name}
            </div>
          )}
        </div>

        {scene.layers.length === 0 && (
          <div className="stage-empty">
            <div className="stage-empty-inner">
              <div style={{ fontSize: 26, marginBottom: 8 }}>🎨</div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>画布是空的</div>
              <div className="hint" style={{ maxWidth: 280, textAlign: 'center' }}>
                从下面任选一个起点，或把图片、视频、GIF 直接拖到这里
              </div>
              {/* 光有文字提示的话，用户还得自己去左侧找对应按钮。
                  把最常用的三个动作直接摆在这里，少一次视线跳转。 */}
              <div className="stage-empty-actions">
                <button className="btn sm primary" onClick={() => addQuick('text')}>
                  加文字
                </button>
                <button className="btn sm" onClick={() => addQuick('sticker')}>
                  加小物件
                </button>
                <button className="btn sm" onClick={onOpenTemplates}>
                  套用模板
                </button>
                <button className="btn sm" onClick={onOpenImport}>
                  导入素材
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="stage-status">
        <span className="mono">
          t = {fixed(time, 2)}s / {fixed(scene.duration, 2)}s
        </span>
        <span className="mono" style={{ marginLeft: 12 }}>
          {presetId}
        </span>
        <span className="grow" />
        <span className="hint">拖动画布移动图层 · Shift 吸附中线 · Ctrl+滚轮缩放</span>
      </div>
    </div>
  );
}
