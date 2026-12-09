import { useEffect, useRef, useState } from 'react';
import { useEditor, assetStore } from '../store/editor';
import { drawScene } from '../lib/renderer';
import { resolveTransform } from '../lib/anim';
import { hitTest } from '../lib/hitTest';
import { DEFAULT_STICKER_ID, makeStickerLayer, makeTextLayer } from '../lib/layerFactory';
import { fixed } from '../lib/format';
import { tr } from '../lib/i18n';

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
  const nudgeLayer = useEditor((s) => s.nudgeLayer);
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
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; bx: number; by: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  /** 画布是否超出可视区（放大后需要滚动条才能看全） */
  const [overflow, setOverflow] = useState(false);
  /**
   * 是否处于「自动适应」状态。默认自适应，用户一旦手动缩放（按钮 / 滚轮 / 100%）
   * 就关掉；点「适应」再打开。关掉之后拖时间轴改高度也不该偷偷改倍率。
   */
  const autoFitRef = useRef(true);
  const lastFitRef = useRef('');

  /** 按可视区算「刚好装得下」的倍率：内边距 28px 两侧各留一份 */
  const fitZoom = () => {
    const el = viewportRef.current ?? wrapRef.current;
    if (!el) return null;
    // 内边距要按真实值扣：上下是 36/28，写死 56 会让「适应」算出偏大的倍率，
    // 结果一进工作台就挂着滚动条
    const cs = getComputedStyle(el);
    const availW = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (availW <= 0 || availH <= 0) return null;
    return Math.min(availW / scene.width, availH / scene.height, 2);
  };

  // 画布尺寸变化（切换预设 / 套用模板）时自动适应窗口，避免小画布显示成一个小点
  useEffect(() => {
    const key = `${scene.width}x${scene.height}`;
    if (lastFitRef.current === key) return;
    lastFitRef.current = key;
    autoFitRef.current = true;
    const z = fitZoom();
    if (z) setZoom(z);
  }, [scene.width, scene.height, setZoom]);

  // 视口尺寸稳定后再校准一次：首次挂载时时间轴还没展开，
  // 可视区比最终高度高，直接用会算出偏大的倍率、一进来就挂着滚动条
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let init = true;
    const ro = new ResizeObserver(() => {
      if (!autoFitRef.current) return;
      const z = fitZoom();
      if (!z) return;
      const cur = useEditor.getState().zoom;
      // 只在「差得明显」时改：滚动条出现 / 消失会来回触发 ResizeObserver，
      // 每次都跟手调倍率会变成持续的抖动
      if (init || Math.abs(z - cur) / cur > 0.02) {
        init = false;
        setZoom(z);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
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
      autoFitRef.current = false;
      const z = useEditor.getState().zoom;
      useEditor.getState().setZoom(z * (e.deltaY > 0 ? 0.92 : 1.08));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* 缩放、窗口尺寸、时间轴拖高都会改变可用高度，所以三件事都要重算 */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      // 量真实可用高：可视区高度减去内边距。滚动条是悬浮的（覆盖式），
      // 不占布局，所以在可视区内等比放大时不会突然把画布缩回去。
      const cs = getComputedStyle(el);
      const availW = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      setOverflow(scene.width * zoom > availW + 1 || scene.height * zoom > availH + 1);
    };    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scene.width, scene.height, zoom]);

  const sceneToClient = (cx: number, cy: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((cx - rect.left) / rect.width) * scene.width,
      y: ((cy - rect.top) / rect.height) * scene.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const { x, y } = sceneToClient(e.clientX, e.clientY);
    const hit = hitTest(scene, time, x, y, assetStore);
    if (!hit) {
      selectLayer(null);
      return;
    }
    selectLayer(hit.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    // 标记「一次新交互开始」：真正推历史是在第一次移动时（touch），
    // 这样点一下没拖动就不会在撤销栈里留空记录
    useEditor.getState().beginInteraction();
    // 起点必须取**当前渲染出来的位置**而不是 hit.base：
    // 有关键帧时 resolveTransform 完全忽略 base，按 base 起算会跳一下
    const start = resolveTransform(hit, time);
    dragRef.current = {
      id: hit.id,
      startX: e.clientX,
      startY: e.clientY,
      bx: start.x,
      by: start.y,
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
    // 走 nudgeLayer 而不是 setBase：有关键帧时要写最近的关键帧，
    // 否则图层纹丝不动（渲染只认关键帧）
    useEditor.getState().touch();
    nudgeLayer(d.id, { x: Math.round(nx), y: Math.round(ny) });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const displayW = scene.width * zoom;
  const selectedIndex = scene.layers.findIndex((l) => l.id === selectedId);

  /** 缩放到指定倍率后，把可视区滚到画布中心，放大时不会只看到左上角 */
  const zoomAroundCenter = (next: number) => {
    autoFitRef.current = false;
    const el = viewportRef.current;
    setZoom(next);
    if (!el) return;
    // 两帧之后才滚：第一帧 React 还没把新尺寸提交到 DOM，
    // 这时读到的 scrollWidth 还是旧的，滚到「中心」等于没滚
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
        el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
      });
    });
  };

  /** 100% = 一个画布像素对屏幕一个像素：看细节（描边、字重、颗粒）时最有用 */
  const zoomActual = () => {
    zoomAroundCenter(1);
  };

  /* ---------- 放大后：拖空白处平移画布 ---------- */
  // 画布比可视区大时，只能靠滚动条或鼠标拖空白处移动视野。
  // 直接拖画布意味着拖动图层，所以「平移」只能落在画布外的背景上。
  const panRef = useRef<{ x: number; y: number; sl: number; st: number; id: number } | null>(null);
  const [panning, setPanning] = useState(false);

  const onViewportPointerDown = (e: React.PointerEvent) => {
    if (!overflow || e.button !== 0) return;
    // 点在画布上就是拖图层，点在滚动条上交给浏览器
    if ((e.target as HTMLElement).closest('.stage-canvas-frame')) return;
    const el = viewportRef.current;
    if (!el) return;
    panRef.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop, id: e.pointerId };
    el.setPointerCapture(e.pointerId);
    setPanning(true);
  };

  const onViewportPointerMove = (e: React.PointerEvent) => {
    const p = panRef.current;
    const el = viewportRef.current;
    if (!p || !el) return;
    el.scrollLeft = p.sl - (e.clientX - p.x);
    el.scrollTop = p.st - (e.clientY - p.y);
  };

  const endPan = (e: React.PointerEvent) => {
    if (!panRef.current) return;
    panRef.current = null;
    setPanning(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* 指针已释放 */
    }
  };

  return (
    <div className="stage-wrap" ref={wrapRef}>
      <div className="stage-toolbar">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn ghost icon" title={tr('缩小')} onClick={() => zoomAroundCenter(zoom * 0.85)}>
            −
          </button>
          <button
            className="btn ghost sm zoom-pct"
            title={tr('放大到 100%（一个画布像素对一个屏幕像素）')}
            onClick={zoomActual}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button className="btn ghost icon" title={tr('放大')} onClick={() => zoomAroundCenter(zoom * 1.18)}>
            +
          </button>
          <button
            className="btn ghost sm"
            title={tr('适应窗口')}
            onClick={() => {
              autoFitRef.current = true;
              const el = viewportRef.current;
              const z = fitZoom();
              if (z) setZoom(z);
              // 适应之后没有滚动条了，滚动位置归零，否则下次放大是从偏角开始的
              if (el) {
                el.scrollLeft = 0;
                el.scrollTop = 0;
              }
            }}
          >{tr('适应')}</button>
        </div>

        <div className="row" style={{ gap: 6 }}>
          {/* 放大到超出可视区时才出现：告诉用户「不是画布消失，是能滚」 */}
          {overflow && <span className="tag overflow-hint">{tr('可滚动查看')}</span>}
          <span className="tag">{scene.width}×{scene.height}</span>
          <span className="tag">{scene.layers.length} {tr('图层')}</span>
          <button
            className={`btn ghost sm ${showGuides ? 'active' : ''}`}
            onClick={() => setShowGuides((v) => !v)}
            aria-pressed={showGuides}
            title={tr('显示安全区参考线')}
          >{tr('参考线')}</button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`stage-viewport ${dragOver ? 'drag-over' : ''} ${overflow ? 'zoomed' : ''} ${panning ? 'panning' : ''}`}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onViewportPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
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
            <div className="selection-badge">{tr('已选 ·')} {tr(scene.layers[selectedIndex].name)}
            </div>
          )}
        </div>

        {scene.layers.length === 0 && (
          <div className="stage-empty">
            <div className="stage-empty-inner">
              <div style={{ fontSize: 26, marginBottom: 8 }}>🎨</div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr('画布是空的')}</div>
              <div className="hint" style={{ maxWidth: 280, textAlign: 'center' }}>{tr('从下面任选一个起点，或把图片、视频、GIF 直接拖到这里')}</div>
              {/* 光有文字提示的话，用户还得自己去左侧找对应按钮。
                  把最常用的三个动作直接摆在这里，少一次视线跳转。 */}
              <div className="stage-empty-actions">
                <button className="btn sm primary" onClick={() => addQuick('text')}>{tr('加文字')}</button>
                <button className="btn sm" onClick={() => addQuick('sticker')}>{tr('加小物件')}</button>
                <button className="btn sm" onClick={onOpenTemplates}>{tr('套用模板')}</button>
                <button className="btn sm" onClick={onOpenImport}>{tr('导入素材')}</button>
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
        <span className="hint">
          {overflow
            ? tr('已放大 · 拖动画布外区域或滚动条查看四周')
            : tr('拖动画布移动图层 · Shift 吸附中线 · Ctrl+滚轮缩放')}
        </span>
      </div>
    </div>
  );
}
