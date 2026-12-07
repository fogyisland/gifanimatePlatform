import { useEditor } from '../store/editor';
import { getPreset } from '../lib/presets';
import type { ImageLayer, Layer, ShapeLayer, TextLayer } from '../lib/types';
import TransformEditor from './TransformEditor';
import PaletteView from './PaletteView';
import MotionPresets from './MotionPresets';
import { STICKERS, getSticker, stickerThumb } from '../lib/stickers';
import { px, ratio, tidy } from '../lib/format';
import Field from './Field';
import { tr } from '../lib/i18n';
import { setMode } from '../lib/mode';

export default function RightPanel({ simple = false }: { simple?: boolean }) {
  const scene = useEditor((s) => s.scene);
  const selectedId = useEditor((s) => s.selectedLayerId);
  const layer = scene.layers.find((l) => l.id === selectedId) ?? null;

  if (!layer) {
    return (
      <div className="panel right-panel">
        {simple ? (
          <SimpleHint />
        ) : (
          <>
            <SceneProps />
            <div className="divider" />
            <PaletteView />
          </>
        )}
      </div>
    );
  }

  const titleOf = (l: Layer): string => {
    switch (l.type) {
      case 'text':
        return tr('文字属性');
      case 'image':
        return tr('图片属性');
      case 'sequence':
        return l.source === 'video' ? tr('视频属性') : l.source === 'frames' ? tr('序列帧属性') : tr('GIF 属性');
      case 'sticker':
        return tr('小物件属性');
      default:
        return tr('形状属性');
    }
  };

  return (
    <div className="panel right-panel">
      <div className="panel-title">{titleOf(layer)}</div>
      <Field label={tr('名称')}>
        {(id) => (
          <input
            id={id}
            className="input"
            // 图层名是用户数据，存的是原始值；这里显示译文，改动时写回用户输入的内容
            value={tr(layer.name)}
            onChange={(e) => {
              // 打字是连续交互：整段输入只留一条历史
              useEditor.getState().touch();
              useEditor.getState().updateLayer(layer.id, { name: e.target.value });
            }}
          />
        )}
      </Field>

      <div className="divider" />
      {layer.type === 'text' && <TextProps layer={layer} />}
      {layer.type === 'image' && <ImageProps layer={layer} />}
      {layer.type === 'shape' && <ShapeProps layer={layer} />}
      {layer.type === 'sticker' && <StickerProps layer={layer} />}
      {layer.type === 'sequence' && <SequenceProps layer={layer} />}

      {/* 简单版到「内容 / 颜色 / 大小」为止。动画预设、变换数值、关键帧列表、
          调色板都是「要精确控制」时才需要的，留给专业版 */}
      {!simple && (
        <>
          <div className="divider" />
          <MotionPresets layer={layer} />

          <div className="divider" />
          <TransformEditor layer={layer} />

          <div className="divider" />
          <PaletteView />
        </>
      )}

      {simple && <ProHint />}
    </div>
  );
}

/** 简单版未选中图层时的右栏：不摆画布设置和调色板，只说清下一步 */
function SimpleHint() {
  return (
    <div className="simple-hint">
      <div className="panel-title">{tr('三步做出 GIF')}</div>
      <ol className="simple-steps">
        <li>{tr('左侧加内容：文字、图片、小物件、模板，或直接导入 GIF / 视频')}</li>
        <li>{tr('在画布上拖动图层，右侧改文字、颜色和大小')}</li>
        <li>{tr('右上角导出，尺寸、体积、透明底自动合规')}</li>
      </ol>
      <ProHint />
    </div>
  );
}

/** 告诉用户「还有更多」，否则他不知道专业版的存在 */
function ProHint() {
  return (
    <div className="pro-hint">
      <div className="hint">{tr('需要关键帧、动画预设、调色板、画质增强？')}</div>
      <button className="btn sm" onClick={() => setMode('pro')}>{tr('切到专业版')}</button>
    </div>
  );
}

const SOURCE_LABEL = {
  gif: 'GIF',
  video: '视频',
  frames: '图片序列',
} as const;

const SOURCE_HINT = {
  gif: '该 GIF 已按当前动画计时循环播放。导出的画质取决于原帧的像素质量，如果是旧的低色深 GIF，重编码只能避免「再损失一次」。',
  video: '视频已抽成固定帧率的序列帧，跟随时间轴循环。导出时重新量化，不会有 H.264 色块。',
  frames: '文件夹里的图片已按文件名排序成逐帧序列，跟随时间轴循环。',
} as const;

function SequenceProps({ layer }: { layer: Extract<Layer, { type: 'sequence' }> }) {
  const update = (patch: Partial<typeof layer>) => {
    useEditor.getState().touch();
    useEditor.getState().updateLayer(layer.id, patch);
  };
  const commit = useEditor((s) => s.commit);
  const maxOffset = Math.max(0, layer.totalMs - 120);
  // 边缘平滑只有合成到不透明背景上才看得出效果，透明导出会被重新二值化
  const presetTransparent = useEditor((s) => getPreset(s.presetId).transparent);

  return (
    <>
      <div className="row">
        <div className="field grow">
          <label>{tr('显示宽度')}</label>
          <input
            className="input mono"
            aria-label={tr('显示宽度')}
            type="number"
            value={px(layer.width)}
            onChange={(e) => update({ width: Math.max(8, Number(e.target.value) || 8) })}
          />
        </div>
        <div className="field grow">
          <label>{tr('圆角')}</label>
          <input
            className="input mono"
            aria-label={tr('圆角')}
            type="number"
            value={px(layer.radius)}
            onChange={(e) => update({ radius: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
      </div>

      {maxOffset > 0 && (
        <div className="field" style={{ marginTop: 8 }}>
          <label>{tr('循环起点')} <span className="val">{tidy(layer.offsetMs / 1000, 2)}s</span>
          </label>
          <input
            type="range"
            min={0}
            max={maxOffset}
            step={20}
            value={Math.min(layer.offsetMs, maxOffset)}
            onChange={(e) => update({ offsetMs: Number(e.target.value) })}
            onPointerDown={commit}
          />
        </div>
      )}

      <div className="divider" />
      <div className="panel-title">{tr('画质增强')}</div>

      <div className="field">
        <label>{tr('锐化')} <span className="val">{layer.sharpen ? layer.sharpen : tr('关闭')}</span>
        </label>
        <input
          type="range"
          aria-label={tr('锐化强度')}
          min={0}
          max={100}
          step={5}
          value={layer.sharpen ?? 0}
          onChange={(e) => update({ sharpen: Number(e.target.value) })}
          onPointerDown={commit}
        />
      </div>

      <div className="field" style={{ marginTop: 8 }}>
        <label>{tr('边缘平滑')} <span className="val">{layer.smoothEdge ? layer.smoothEdge : tr('关闭')}</span>
        </label>
        <input
          type="range"
          aria-label={tr('透明边缘平滑强度')}
          min={0}
          max={100}
          step={5}
          value={layer.smoothEdge ?? 0}
          onChange={(e) => update({ smoothEdge: Number(e.target.value) })}
          onPointerDown={commit}
        />
      </div>

      <div className="hint" style={{ marginTop: 6 }}>
        {layer.sharpen || layer.smoothEdge ? (
          <>{tr('锐化提升边缘对比，改善放大后发虚；边缘平滑把 GIF 的 1bit 硬边还原成柔和过渡。')}{presetTransparent ? '' : tr('当前预设为不透明背景，边缘平滑的效果能完整保留。')}
            {layer.sharpen && layer.sharpen > 70 ? tr(' 锐化偏高可能出现白边，建议 40~60。') : ''}
          </>
        ) : (
          tr('素材发虚或边缘有锯齿时开启。只会影响显示与导出，不会改动原始帧。')
        )}
      </div>

      <div className="hint" style={{ marginTop: 8 }}>{tr('源尺寸')} {layer.srcWidth}×{layer.srcHeight} · {layer.frames.length} {tr('帧 ·')}{' '}
        {(layer.totalMs / 1000).toFixed(2)}s · {tr(SOURCE_LABEL[layer.source])}
      </div>
      <div className="hint" style={{ marginTop: 6 }}>
        {tr(SOURCE_HINT[layer.source])}
      </div>
    </>
  );
}

function StickerProps({ layer }: { layer: Extract<Layer, { type: 'sticker' }> }) {
  const update = (patch: Partial<typeof layer>) => {
    useEditor.getState().touch();
    useEditor.getState().updateLayer(layer.id, patch);
  };
  const sceneW = useEditor((s) => s.scene.width);

  // 换款式：保留当前尺寸与动画，只替换图形
  // 名称如果还是旧款式的默认名（用户没手动改过），一起同步成新款式的名字，
  // 否则会出现「图层叫星芒、画面是气泡」的错位。
  const swap = (id: string, color: string, color2: string) => {
    const from = getSticker(layer.stickerId);
    const to = getSticker(id);
    const patch: Partial<typeof layer> = { stickerId: id, color, color2 };
    if (layer.name.trim() === from.name) patch.name = to.name;
    update(patch);
  };

  return (
    <>
      <div className="field">
        <label>{tr('尺寸')} <span className="val">{px(layer.size)}px</span></label>
        <input
          type="range"
          min={16}
          max={Math.round(sceneW * 1.5)}
          value={px(layer.size)}
          onChange={(e) => update({ size: Math.max(8, Number(e.target.value) || 8) })}
        />
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('主色')}</label>
          <input
            className="input"
            type="color"
            aria-label={tr('主色')}
            value={layer.color}
           
            onChange={(e) => update({ color: e.target.value })}
          />
        </div>
        <div className="field grow">
          <label>{tr('辅色')}</label>
          <input
            className="input"
            type="color"
            aria-label={tr('辅色')}
            value={layer.color2}
           
            onChange={(e) => update({ color2: e.target.value })}
          />
        </div>
      </div>

      <div className="sticker-group-label-row" style={{ marginTop: 10 }}>
        <span className="motion-group-label">{tr('换个款式')}</span>
        <span className="hint">{tr('尺寸与动画保持不变')}</span>
      </div>
      <div className="sticker-swap">
        {STICKERS.map((s) => (
          <button
            key={s.id}
            className={`sticker-swap-btn ${s.id === layer.stickerId ? 'on' : ''}`}
            title={tr(s.name)}
            aria-label={tr('换成{0}', tr(s.name))}
            aria-pressed={s.id === layer.stickerId}
            onClick={() => swap(s.id, s.color, s.color2)}
          >
            <img src={swapThumbs[s.id]} alt="" />
          </button>
        ))}
      </div>

      <div className="hint" style={{ marginTop: 8 }}>{tr('矢量绘制，可放大到任意尺寸而不失真。配合「动画预设」能做出点缀、强调与气氛。')}</div>
    </>
  );
}

// 换款式用的缩略图只生成一次，18 张 dataURL 常驻内存
// 用 2 倍尺寸绘制再缩小显示：细笔画的款式（圆环、波浪线）在 1 倍下会显得发虚
const swapThumbs: Record<string, string> = {};
for (const s of STICKERS) swapThumbs[s.id] = stickerThumb(s.id, 96);

function SceneProps() {
  const scene = useEditor((s) => s.scene);
  const setSceneSilent = useEditor((s) => s.setSceneSilent);
  const bg = scene.background;

  // 连续控件（数字框、滑块、取色器）不能每 tick 推一条历史，
  // 改成「本次交互的第一次改动前提交一次」，其余静默写入
  const setScene = (patch: Partial<typeof scene>) => {
    useEditor.getState().touch();
    setSceneSilent(patch);
  };

  const setBg = (patch: Partial<typeof bg>) => {
    setScene({ background: { ...bg, ...patch } });
  };

  return (
    <>
      <div className="panel-title">{tr('画布设置')}</div>
      <div className="hint" style={{ marginBottom: 10 }}>{tr('未选中图层。以下是整体画面设置。')}</div>

      <div className="row">
        <div className="field grow">
          <label>{tr('宽度')}</label>
          <input
            className="input mono"
            aria-label={tr('画布宽度')}
            type="number"
            value={scene.width}
            onChange={(e) => setScene({ width: Math.max(16, Number(e.target.value) || 16) })}
          />
        </div>
        <div className="field grow">
          <label>{tr('高度')}</label>
          <input
            className="input mono"
            aria-label={tr('画布高度')}
            type="number"
            value={scene.height}
            onChange={(e) => setScene({ height: Math.max(16, Number(e.target.value) || 16) })}
          />
        </div>
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('帧率')} <span className="val">{scene.fps} fps</span>
          </label>
          <input
            type="range"
            aria-label={tr('帧率')}
            min={4}
            max={30}
            value={scene.fps}
            onChange={(e) => setScene({ fps: Number(e.target.value) })}
          />
        </div>
        <div className="field grow">
          <label>{tr('时长')} <span className="val">{tidy(scene.duration, 1)}s</span>
          </label>
          <input
            type="range"
            aria-label={tr('时长')}
            min={0.5}
            max={10}
            step={0.1}
            value={scene.duration}
            onChange={(e) => setScene({ duration: Number(e.target.value) })}
          />
        </div>
      </div>
      <div className="hint" style={{ marginTop: 4 }}>{tr('共')} {Math.max(2, Math.round(scene.duration * scene.fps))} {tr('帧')}</div>

      <div className="divider" />
      <div className="panel-title">{tr('背景')}</div>
      <div className="row wrap" style={{ gap: 4, marginBottom: 8 }} role="group" aria-label={tr('背景类型')}>
        {(['transparent', 'solid', 'linear', 'radial'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={bg.type === t}
            className={`btn sm ${bg.type === t ? 'primary' : ''}`}
            onClick={() => setBg({ type: t })}
          >
            {t === 'transparent' ? tr('透明') : t === 'solid' ? tr('纯色') : t === 'linear' ? tr('线性') : tr('径向')}
          </button>
        ))}
      </div>

      {bg.type !== 'transparent' && (
        <div className="row">
          <div className="field grow">
            <label>{bg.type === 'solid' ? tr('颜色') : tr('起始色')}</label>
            <input
              className="input"
              type="color"
              aria-label={bg.type === 'solid' ? tr('背景颜色') : tr('渐变起始色')}
              value={bg.color}
             
              onChange={(e) => setBg({ color: e.target.value })}
            />
          </div>
          {bg.type !== 'solid' && (
            <div className="field grow">
              <label>{tr('结束色')}</label>
              <input
                className="input"
                type="color"
                aria-label={tr('渐变结束色')}
                value={bg.color2}
               
                onChange={(e) => setBg({ color2: e.target.value })}
              />
            </div>
          )}
        </div>
      )}

      {bg.type === 'linear' && (
        <div className="field" style={{ marginTop: 8 }}>
          <label>{tr('角度')} <span className="val">{Math.round(bg.angle)}°</span>
          </label>
          <input
            type="range"
            aria-label={tr('渐变角度')}
            min={0}
            max={360}
            value={bg.angle}
            onChange={(e) => setBg({ angle: Number(e.target.value) })}
          />
        </div>
      )}
    </>
  );
}

function TextProps({ layer }: { layer: TextLayer }) {
  const update = (patch: Partial<TextLayer>) => {
    useEditor.getState().touch();
    useEditor.getState().updateLayer(layer.id, patch);
  };

  return (
    <>
      <div className="field">
        <label>{tr('内容')}</label>
        <textarea
          className="input"
          rows={3}
          aria-label={tr('文字内容')}
          value={layer.text}
          style={{ resize: 'vertical', fontFamily: 'inherit' }}
          onChange={(e) => update({ text: e.target.value })}
        />
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('字号')}</label>
          <input
            className="input mono"
            aria-label={tr('字号')}
            type="number"
            value={px(layer.fontSize)}
            onChange={(e) => update({ fontSize: Math.max(6, Number(e.target.value) || 12) })}
          />
        </div>
        <div className="field grow">
          <label>{tr('字重')}</label>
          <select
            className="select"
            aria-label={tr('字重')}
            value={layer.fontWeight}
            onChange={(e) => update({ fontWeight: Number(e.target.value) })}
          >
            {[300, 400, 500, 600, 700, 800, 900].map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('颜色')}</label>
          <input
            className="input"
            type="color"
            aria-label={tr('颜色')}
            value={layer.color}
           
            onChange={(e) => update({ color: e.target.value })}
          />
        </div>
        <div className="field grow">
          <label>{tr('对齐')}</label>
          <select
            className="select"
            aria-label={tr('对齐')}
            value={layer.align}
            onChange={(e) => update({ align: e.target.value as TextLayer['align'] })}
          >
            <option value="left">{tr('左')}</option>
            <option value="center">{tr('中')}</option>
            <option value="right">{tr('右')}</option>
          </select>
        </div>
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('行高')} <span className="val">{ratio(layer.lineHeight)}</span>
          </label>
          <input
            type="range"
            aria-label={tr('行高')}
            min={0.9}
            max={2.2}
            step={0.05}
            value={layer.lineHeight}
            onChange={(e) => update({ lineHeight: Number(e.target.value) })}
          />
        </div>
        <div className="field grow">
          <label>{tr('字距')} <span className="val">{ratio(layer.letterSpacing)}</span>
          </label>
          <input
            type="range"
            aria-label={tr('字距')}
            min={-5}
            max={20}
            value={layer.letterSpacing}
            onChange={(e) => update({ letterSpacing: Number(e.target.value) })}
          />
        </div>
      </div>

      <div className="divider" />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12 }} id="stroke-label">{tr('描边')}</span>
        <button
          className="btn sm"
          aria-pressed={!!layer.stroke}
          aria-describedby="stroke-label"
          onClick={() =>
            update({
              stroke: layer.stroke ? null : { color: '#1a1a1a', width: 3 },
            })
          }
        >
          {layer.stroke ? tr('关闭') : tr('开启')}
        </button>
      </div>
      {layer.stroke && (
        <div className="row" style={{ marginTop: 6 }}>
          <input
            className="input grow"
            type="color"
            aria-label={tr('描边颜色')}
            value={layer.stroke.color}
           
            onChange={(e) => update({ stroke: { ...layer.stroke!, color: e.target.value } })}
          />
          <input
            className="input mono"
            style={{ width: 70 }}
            type="number"
            aria-label={tr('描边粗细')}
            min={0}
            max={40}
            value={layer.stroke.width}
            onChange={(e) => update({ stroke: { ...layer.stroke!, width: Number(e.target.value) } })}
          />
        </div>
      )}

      <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
        <span style={{ fontSize: 12 }} id="bg-label">{tr('文字底色')}</span>
        <button
          className="btn sm"
          aria-pressed={!!layer.background}
          aria-describedby="bg-label"
          onClick={() =>
            update({
              background: layer.background
                ? null
                : { color: 'rgba(0,0,0,0.55)', paddingX: 18, paddingY: 10, radius: 12 },
            })
          }
        >
          {layer.background ? tr('关闭') : tr('开启')}
        </button>
      </div>
      {layer.background && (
        <div className="row" style={{ marginTop: 6 }}>
          <input
            className="input grow"
            aria-label={tr('文字底色颜色')}
            value={layer.background.color}
            onChange={(e) => update({ background: { ...layer.background!, color: e.target.value } })}
          />
          <input
            className="input mono"
            style={{ width: 70 }}
            type="number"
            aria-label={tr('文字底色圆角')}
            value={layer.background.radius}
            onChange={(e) => update({ background: { ...layer.background!, radius: Number(e.target.value) } })}
          />
        </div>
      )}

      <div className="field" style={{ marginTop: 8 }}>
        <label>{tr('打字机动画')} <span className="val">{layer.typewriter > 0 ? `${tidy(layer.typewriter, 1)}s` : tr('关闭')}</span>
        </label>
        <input
          type="range"
          aria-label={tr('打字机动画时长')}
          min={0}
          max={3}
          step={0.1}
          value={layer.typewriter}
          onChange={(e) => update({ typewriter: Number(e.target.value) })}
        />
      </div>
    </>
  );
}

function ImageProps({ layer }: { layer: ImageLayer }) {
  const update = (patch: Partial<ImageLayer>) => {
    useEditor.getState().touch();
    useEditor.getState().updateLayer(layer.id, patch);
  };
  const asset = useEditor.getState();

  return (
    <>
      <div className="field">
        <label>{tr('显示宽度')}</label>
        <input
          className="input mono"
          type="number"
          value={layer.width}
          onChange={(e) => update({ width: Math.max(8, Number(e.target.value) || 8) })}
        />
      </div>
      <div className="field" style={{ marginTop: 8 }}>
        <label>{tr('圆角')} <span className="val">{px(layer.radius)}px</span></label>
        <input
          type="range"
          min={0}
          max={200}
          value={layer.radius}
          onChange={(e) => update({ radius: Number(e.target.value) })}
        />
      </div>
      <div className="hint" style={{ marginTop: 10 }}>{tr('素材以原始分辨率保存，导出时按输出尺寸从高位深重采样，不会二次压缩。')}</div>
      {void asset}
    </>
  );
}

function ShapeProps({ layer }: { layer: ShapeLayer }) {
  const update = (patch: Partial<ShapeLayer>) => {
    useEditor.getState().touch();
    useEditor.getState().updateLayer(layer.id, patch);
  };
  return (
    <>
      <div className="row">
        <div className="field grow">
          <label>{tr('宽')}</label>
          <input
            className="input mono"
            aria-label={tr('宽')}
            type="number"
            value={layer.width}
            onChange={(e) => update({ width: Math.max(2, Number(e.target.value) || 2) })}
          />
        </div>
        <div className="field grow">
          <label>{tr('高')}</label>
          <input
            className="input mono"
            aria-label={tr('高')}
            type="number"
            value={px(layer.height)}
            onChange={(e) => update({ height: Math.max(2, Number(e.target.value) || 2) })}
          />
        </div>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('填充')}</label>
          <input
            className="input"
            type="color"
            aria-label={tr('填充色')}
            value={layer.fill}
           
            onChange={(e) => update({ fill: e.target.value })}
          />
        </div>
        <div className="field grow">
          <label>{tr('圆角')}</label>
          <input
            className="input mono"
            type="number"
            value={layer.radius}
            onChange={(e) => update({ radius: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
      </div>
    </>
  );
}

export type { Layer };