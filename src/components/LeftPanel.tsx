import { useMemo, useState } from 'react';
import { useEditor, assetStore, uid } from '../store/editor';
import { PRESETS } from '../lib/presets';
import type { ImageLayer, Layer } from '../lib/types';
import { loadImageAsset } from '../lib/assets';
import { STICKERS, STICKER_GROUPS, stickerThumb } from '../lib/stickers';
import { makeShapeLayer, makeStickerLayer, makeTextLayer } from '../lib/layerFactory';

type AddTab = 'basic' | 'sticker';

export default function LeftPanel({ onImport }: { onImport: () => void }) {
  const presetId = useEditor((s) => s.presetId);
  const setPreset = useEditor((s) => s.setPreset);
  const scene = useEditor((s) => s.scene);
  const addLayer = useEditor((s) => s.addLayer);
  const selectedId = useEditor((s) => s.selectedLayerId);
  const selectLayer = useEditor((s) => s.selectLayer);
  const removeLayer = useEditor((s) => s.removeLayer);
  const duplicateLayer = useEditor((s) => s.duplicateLayer);
  const moveLayer = useEditor((s) => s.moveLayer);
  const assetsVersion = useEditor((s) => s.assetsVersion);
  const reset = useEditor((s) => s.reset);
  const commit = useEditor((s) => s.commit);

  const [tab, setTab] = useState<AddTab>('basic');
  const [query, setQuery] = useState('');

  // 搜索只按名称匹配：分组名不是用户会搜的词，按拼音搜又不可靠
  const q = query.trim();
  const visibleGroups = q
    ? STICKER_GROUPS.filter((g) => STICKERS.some((s) => s.group === g && s.name.includes(q)))
    : STICKER_GROUPS;

  void assetsVersion;

  // 缩略图是纯矢量绘制，一次生成后常驻，避免每次渲染都重画 canvas
  const thumbs = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of STICKERS) map[s.id] = stickerThumb(s.id, 104);
    return map;
  }, []);

  const addText = () => {
    addLayer(makeTextLayer(scene.width));
  };

  const addShape = (shape: 'rect' | 'ellipse' | 'triangle') => {
    addLayer(makeShapeLayer(scene.width, shape));
  };

  const addSticker = (id: string) => {
    const layer = makeStickerLayer(scene.width, id);
    if (layer) addLayer(layer);
  };

  const addImage = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = async () => {
      if (!input.files) return;
      for (const file of Array.from(input.files)) {
        const asset = await loadImageAsset(file);
        const layer: ImageLayer = {
          id: uid('layer'),
          name: asset.name,
          type: 'image',
          visible: true,
          keyframes: [],
          base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
          assetId: asset.id,
          width: Math.round(scene.width * 0.7),
          fit: 'contain',
          radius: 0,
        };
        addLayer(layer);
      }
    };
    input.click();
  };

  const reverse = [...scene.layers].reverse();
  const assets = Array.from(assetStore.values());

  const layerIcon = (l: Layer) => {
    switch (l.type) {
      case 'text':
        return 'T';
      case 'image':
        return '▣';
      case 'sequence':
        return '▶';
      case 'sticker':
        return '✦';
      default:
        return l.shape === 'ellipse' ? '◯' : l.shape === 'triangle' ? '△' : '▭';
    }
  };

  return (
    <div className="panel left-panel">
      <section>
        <div className="panel-title" id="preset-label">
          平台预设
        </div>
        <select
          className="select"
          aria-labelledby="preset-label"
          value={presetId}
          onChange={(e) => {
            setPreset(e.target.value);
            commit();
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <div className="hint" style={{ marginTop: 6 }}>
          {PRESETS.find((p) => p.id === presetId)?.hint}
        </div>
      </section>

      <div className="divider" />

      <section
        // 小物件标签页需要占满剩余高度并自行滚动，所以这个 section 必须参与弹性布局。
        // 用 flex: 2 与下方图层列表（flex: 1）按 2:1 分配，37 件小物件需要更多可视面积。
        style={
          tab === 'sticker'
            ? { flex: 2, minHeight: 0, display: 'flex', flexDirection: 'column' }
            : undefined
        }
      >
        <div className="panel-head">
          <div className="panel-title" style={{ margin: 0 }}>
            添加内容
          </div>
          <div className="seg">
            <button
              className={`seg-btn ${tab === 'basic' ? 'on' : ''}`}
              onClick={() => setTab('basic')}
            >
              基础
            </button>
            <button
              className={`seg-btn ${tab === 'sticker' ? 'on' : ''}`}
              onClick={() => setTab('sticker')}
            >
              小物件
            </button>
          </div>
        </div>

        {tab === 'basic' ? (
          <div className="add-grid">
            <button className="add-btn" onClick={addText}>
              <span className="add-icon">T</span>
              文字
            </button>
            <button className="add-btn" onClick={addImage}>
              <span className="add-icon">▣</span>
              图片
            </button>
            <button className="add-btn" onClick={() => addShape('rect')}>
              <span className="add-icon">▭</span>
              矩形
            </button>
            <button className="add-btn" onClick={() => addShape('ellipse')}>
              <span className="add-icon">◯</span>
              圆形
            </button>
            <button className="add-btn" onClick={() => addShape('triangle')}>
              <span className="add-icon">△</span>
              三角
            </button>
            <button className="add-btn accent" onClick={onImport}>
              <span className="add-icon">⇪</span>
              导入素材
            </button>
          </div>
        ) : (
          <div className="sticker-panel">
            {/* 37 件之后靠翻找太慢，加个按名称过滤的搜索框 */}
            <input
              className="input sticker-search"
              type="search"
              placeholder="搜索小物件…"
              aria-label="搜索小物件"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {visibleGroups.length === 0 && (
              <div className="hint" style={{ padding: '10px 2px' }}>
                没有匹配「{query}」的小物件
              </div>
            )}
            {visibleGroups.map((g) => (
              <div key={g} className="sticker-group">
                <div className="motion-group-label">{g}</div>
                <div className="sticker-grid">
                  {STICKERS.filter((s) => s.group === g && (!q || s.name.includes(q))).map((s) => (
                    <button
                      key={s.id}
                      className="sticker-btn"
                      title={`添加「${s.name}」`}
                      onClick={() => addSticker(s.id)}
                    >
                      <img src={thumbs[s.id]} alt="" />
                      <span>{s.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="hint" style={{ marginTop: 2 }}>
              小物件是矢量图形，放大到任何输出尺寸都清晰，不占内存。
            </div>
          </div>
        )}
      </section>

      <div className="divider" />

      <section style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div className="panel-title">
          图层 <span className="hint">{scene.layers.length}</span>
        </div>
        <div className="layer-list">
          {reverse.map((l) => (
            <div
              key={l.id}
              className={`layer-item ${selectedId === l.id ? 'selected' : ''}`}
              onClick={() => selectLayer(l.id)}
            >
              <span className="layer-icon">{layerIcon(l)}</span>
              <span className="layer-name">{l.name}</span>
              {l.keyframes.length > 0 && <span className="layer-kf">{l.keyframes.length}</span>}
              <button
                className="btn ghost icon"
                // 视觉上仍是 20px，但用负 margin 把可点区域撑到 28px，不挤占图层名
                style={{ width: 20, height: 20, opacity: 0.6, margin: '-4px -4px -4px 0' }}
                title={l.visible ? '隐藏图层' : '显示图层'}
                aria-label={`${l.visible ? '隐藏' : '显示'}图层 ${l.name}`}
                aria-pressed={l.visible}
                onClick={(e) => {
                  e.stopPropagation();
                  useEditor.getState().updateLayer(l.id, { visible: !l.visible });
                }}
              >
                {l.visible ? '◉' : '◌'}
              </button>
            </div>
          ))}
          {scene.layers.length === 0 && (
            <div className="hint" style={{ padding: '8px 4px' }}>
              还没有图层
            </div>
          )}
        </div>

        {selectedId && (
          <div className="row" style={{ marginTop: 8, gap: 4 }}>
            <button className="btn sm grow" onClick={() => moveLayer(selectedId, 1)} title="上移">
              ↑
            </button>
            <button className="btn sm grow" onClick={() => moveLayer(selectedId, -1)} title="下移">
              ↓
            </button>
            <button className="btn sm grow" onClick={() => duplicateLayer(selectedId)}>
              复制
            </button>
            <button className="btn sm grow" onClick={() => removeLayer(selectedId)}>
              删除
            </button>
          </div>
        )}
      </section>

      {assets.length > 0 && (
        <>
          <div className="divider" />
          <section>
            <div className="panel-title">素材库</div>
            <div className="asset-grid">
              {assets.map((a) => (
                <button
                  key={a.id}
                  className="asset-chip"
                  title={`${a.name} · ${a.width}×${a.height}`}
                  onClick={() => {
                    const layer: ImageLayer = {
                      id: uid('layer'),
                      name: a.name,
                      type: 'image',
                      visible: true,
                      keyframes: [],
                      base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
                      assetId: a.id,
                      width: Math.round(scene.width * 0.7),
                      fit: 'contain',
                      radius: 0,
                    };
                    addLayer(layer as Layer);
                  }}
                >
                  {a.name.slice(0, 8)}
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <div className="divider" />
      <button className="btn ghost sm" onClick={reset} style={{ color: 'var(--text-faint)' }}>
        清空画布
      </button>
    </div>
  );
}