import { useMemo, useState } from 'react';
import { useEditor, assetStore, uid } from '../store/editor';
import { PRESETS } from '../lib/presets';
import type { ImageLayer, Layer, ParticleLayer } from '../lib/types';
import { loadImageAsset } from '../lib/assets';
import { isImageFile } from '../lib/importMedia';
import { STICKERS, STICKER_GROUPS, stickerThumb } from '../lib/stickers';
import { makeParticleLayer, makeShapeLayer, makeStickerLayer, makeTextLayer } from '../lib/layerFactory';
import { tr } from '../lib/i18n';

type AddTab = 'basic' | 'sticker';

export default function LeftPanel({
  simple = false,
  onImport,
  onTemplates,
  onNotify,
}: {
  /** 简单版：只留「加内容 + 图层」，去掉形状、素材库、清空画布和图层排序 */
  simple?: boolean;
  onImport: () => void;
  onTemplates: () => void;
  /** 图片读取失败 / 选了动图时给用户一句明确的交代 */
  onNotify?: (msg: string) => void;
}) {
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

  const [tab, setTab] = useState<AddTab>('basic');
  const [query, setQuery] = useState('');

  // 搜索只按名称匹配：分组名不是用户会搜的词，按拼音搜又不可靠。
  // 英文界面下小物件名是译文，所以中英文都要匹配，否则切到英文就搜不到了。
  const q = query.trim();
  const matches = (name: string) => !q || name.includes(q) || tr(name).includes(q);
  const visibleGroups = q
    ? STICKER_GROUPS.filter((g) => STICKERS.some((s) => s.group === g && matches(s.name)))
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

  const addParticle = (effect: ParticleLayer['effect']) => {
    addLayer(makeParticleLayer(scene.width, effect));
  };

  const addImage = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    // 不收 GIF：静态图片走这里，动图有专门的「导入素材」通道（会逐帧解码）。
    // accept 里写 image/* 时用户选到 GIF，浏览器会把首帧当静态图塞进来，
    // 用户以为动图导入成功，导出后才发现只剩一张。
    input.accept = 'image/png,image/jpeg,image/webp,image/avif,image/bmp';
    input.multiple = true;
    input.onchange = async () => {
      if (!input.files) return;
      const picked = Array.from(input.files);
      const images = picked.filter(isImageFile);
      const gifs = picked.filter((f) => !isImageFile(f) && (f.type === 'image/gif' || /\.gif$/i.test(f.name)));
      const failed: string[] = [];

      for (const file of images) {
        try {
          const asset = await loadImageAsset(file);
          // 之前漏了 registerAsset：图层引用了 assetId，但素材表里没有，
          // 画布上就是一块空白，而且素材库也不显示。加载成功必须登记。
          useEditor.getState().registerAsset(asset);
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
        } catch {
          failed.push(file.name);
        }
      }

      const parts: string[] = [];
      if (images.length - failed.length > 0) {
        parts.push(tr('已导入 {0} 张图片', (images.length - failed.length)));
      }
      if (failed.length) {
        parts.push(tr('{0} 张读取失败：{1}', (failed.length), failed.slice(0, 2).join('、')));
      }
      if (gifs.length) {
        parts.push(tr('GIF 动图请用「导入素材」，那里才能逐帧保留动画'));
      }
      if (parts.length) onNotify?.(parts.join('；'));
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
      case 'particles':
        return '✧';
      default:
        return l.shape === 'ellipse' ? '◯' : l.shape === 'triangle' ? '△' : '▭';
    }
  };

  return (
    <div className="panel left-panel">
      <section>
        <div className="panel-title" id="preset-label">{tr('平台预设')}</div>
        <select
          className="select"
          aria-labelledby="preset-label"
          value={presetId}
          onChange={(e) => {
            // setPreset 自己会推历史，这里不能再 commit，否则撤销要按两次
            setPreset(e.target.value);
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {tr(p.label)}
            </option>
          ))}
        </select>
        <div className="hint" style={{ marginTop: 6 }}>
          {tr(PRESETS.find((p) => p.id === presetId)?.hint ?? '')}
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
          <div className="panel-title" style={{ margin: 0 }}>{tr('添加内容')}</div>
          <div className="seg">
            <button
              className={`seg-btn ${tab === 'basic' ? 'on' : ''}`}
              onClick={() => setTab('basic')}
            >{tr('基础')}</button>
            <button
              className={`seg-btn ${tab === 'sticker' ? 'on' : ''}`}
              onClick={() => setTab('sticker')}
            >{tr('小物件')}</button>
          </div>
        </div>

        {tab === 'basic' ? (
          <div className="add-grid">
            <button className="add-btn" onClick={addText}>
              <span className="add-icon">T</span>{tr('文字')}</button>
            <button className="add-btn" onClick={addImage} title={tr('PNG / JPG / WebP / AVIF / BMP；动图请用「导入素材」')}>
              <span className="add-icon">▣</span>{tr('图片')}</button>
            {/* 动态效果不是「一个图形」，而是一群小颗粒，所以单独一个入口。
                泡泡 / 礼花 / 星光 / 雪花 / 纸屑都在属性里切换，入口只留一个，
                免得九宫格被五个效果按钮撑成两屏 */}
            <button className="add-btn" onClick={() => addParticle('bubble')} title={tr('泡泡、礼花、星光、雪花、纸屑')}>
              <span className="add-icon">✦</span>{tr('动态效果')}</button>
            {/* 简单版只留几个入口：文字、图片、动态效果、模板、导入。形状属于「要精确控制版面」的需求，
                留给专业版；这里少三个按钮，新用户第一眼看到的东西少一半 */}
            {!simple && (
              <>
                <button className="add-btn" onClick={() => addShape('rect')}>
                  <span className="add-icon">▭</span>{tr('矩形')}</button>
                <button className="add-btn" onClick={() => addShape('ellipse')}>
                  <span className="add-icon">◯</span>{tr('圆形')}</button>
                <button className="add-btn" onClick={() => addShape('triangle')}>
                  <span className="add-icon">△</span>{tr('三角')}</button>
              </>
            )}
            {/* 专业版顶栏已有「模板」，这里只在简单版出现，避免同一屏两个入口 */}
            {simple && (
              <button className="add-btn" onClick={onTemplates}>
                <span className="add-icon">▤</span>{tr('模板')}</button>
            )}
            <button className="add-btn accent" onClick={onImport}>
              <span className="add-icon">⇪</span>{tr('导入素材')}</button>
          </div>
        ) : (
          <div className="sticker-panel">
            {/* 37 件之后靠翻找太慢，加个按名称过滤的搜索框 */}
            <input
              className="input sticker-search"
              type="search"
              placeholder={tr('搜索小物件…')}
              aria-label={tr('搜索小物件')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {visibleGroups.length === 0 && (
              <div className="hint" style={{ padding: '10px 2px' }}>{tr('没有匹配「')}{query}{tr('」的小物件')}</div>
            )}
            {visibleGroups.map((g) => (
              <div key={g} className="sticker-group">
                <div className="motion-group-label">{tr(g)}</div>
                <div className="sticker-grid">
                  {STICKERS.filter((s) => s.group === g && matches(s.name)).map((s) => (
                    <button
                      key={s.id}
                      className="sticker-btn"
                      title={tr('添加「{0}」', tr(s.name))}
                      onClick={() => addSticker(s.id)}
                    >
                      <img src={thumbs[s.id]} alt="" />
                      <span>{tr(s.name)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="hint" style={{ marginTop: 2 }}>{tr('小物件是矢量图形，放大到任何输出尺寸都清晰，不占内存。')}</div>
          </div>
        )}
      </section>

      <div className="divider" />

      <section style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div className="panel-title">{tr('图层')} <span className="hint">{scene.layers.length}</span>
        </div>
        <div className="layer-list">
          {reverse.map((l) => (
            <div
              key={l.id}
              className={`layer-item ${selectedId === l.id ? 'selected' : ''}`}
              // 选中图层是主路径，不能只有鼠标能用。里面还嵌着显隐按钮，
              // 不能整体换成 <button>（按钮里套按钮是无效 HTML），所以补 role + 键盘
              role="button"
              tabIndex={0}
              aria-pressed={selectedId === l.id}
              onClick={() => selectLayer(l.id)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                selectLayer(l.id);
              }}
            >
              <span className="layer-icon">{layerIcon(l)}</span>
              <span className="layer-name">{tr(l.name)}</span>
              {l.keyframes.length > 0 && <span className="layer-kf">{l.keyframes.length}</span>}
              <button
                className="btn ghost icon"
                // 视觉上仍是 20px，但用负 margin 把可点区域撑到 28px，不挤占图层名
                style={{ width: 20, height: 20, opacity: 0.6, margin: '-4px -4px -4px 0' }}
                title={l.visible ? tr('隐藏图层') : tr('显示图层')}
                aria-label={tr('{0}图层 {1}', l.visible ? tr('隐藏') : tr('显示'), tr(l.name))}
                aria-pressed={l.visible}
                onClick={(e) => {
                  e.stopPropagation();
                  // 离散动作：先推历史再改（键盘激活按钮时 touch() 会丢历史）
                  useEditor.getState().commit();
                  useEditor.getState().updateLayer(l.id, { visible: !l.visible });
                }}
              >
                {l.visible ? '◉' : '◌'}
              </button>
            </div>
          ))}
          {scene.layers.length === 0 && (
            <div className="hint" style={{ padding: '8px 4px' }}>{tr('还没有图层')}</div>
          )}
        </div>

        {selectedId && (
          <div className="row" style={{ marginTop: 8, gap: 4 }}>
            {!simple && (
              <>
                <button className="btn sm grow" onClick={() => moveLayer(selectedId, 1)} title={tr('上移')}>
                  ↑
                </button>
                <button className="btn sm grow" onClick={() => moveLayer(selectedId, -1)} title={tr('下移')}>
                  ↓
                </button>
                <button className="btn sm grow" onClick={() => duplicateLayer(selectedId)}>{tr('复制')}</button>
              </>
            )}
            <button className="btn sm grow" onClick={() => removeLayer(selectedId)}>{tr('删除')}</button>
          </div>
        )}
      </section>

      {!simple && assets.length > 0 && (
        <>
          <div className="divider" />
          <section>
            <div className="panel-title">{tr('素材库')}</div>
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

      {!simple && (
        <>
          <div className="divider" />
          <button className="btn ghost sm" onClick={reset} style={{ color: 'var(--text-faint)' }}>{tr('清空画布')}</button>
        </>
      )}
    </div>
  );
}