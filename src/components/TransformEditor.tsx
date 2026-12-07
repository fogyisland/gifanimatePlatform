import { useEditor } from '../store/editor';
import type { Layer } from '../lib/types';
import { resolveTransform } from '../lib/anim';
import { ratio, tidy } from '../lib/format';
import { tr } from '../lib/i18n';

export default function TransformEditor({ layer }: { layer: Layer }) {
  const time = useEditor((s) => s.time);
  const setBase = useEditor((s) => s.setBase);
  const addKeyframe = useEditor((s) => s.addKeyframe);
  const removeKeyframe = useEditor((s) => s.removeKeyframe);
  const updateKeyframe = useEditor((s) => s.updateKeyframe);

  const hasKf = layer.keyframes.length > 0;
  const current = resolveTransform(layer, time);

  const numChange = (key: 'x' | 'y' | 'scale' | 'rotation' | 'opacity', v: number) => {
    // 一次拖动/一次输入只留一条历史（begin 由 RightPanel 根节点的捕获事件触发）
    useEditor.getState().touch();
    if (hasKf) {
      // 有关键帧时改动写入最近关键帧
      const nearest = layer.keyframes.reduce((a, k) =>
        Math.abs(k.t - time) < Math.abs(a.t - time) ? k : a
      );
      const idx = layer.keyframes.indexOf(nearest);
      updateKeyframe(layer.id, idx, { [key]: v });
    } else {
      setBase(layer.id, { [key]: v });
    }
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="panel-title" style={{ margin: 0 }}>{tr('变换与动画')}</div>
        {hasKf && <span className="tag">{layer.keyframes.length} {tr('关键帧')}</span>}
      </div>

      <div className="row">
        <div className="field grow">
          <label>X</label>
          <input
            className="input mono"
            type="number"
            aria-label={tr('X 坐标')}
            value={Math.round(current.x)}
            onChange={(e) => numChange('x', Number(e.target.value))}
          />
        </div>
        <div className="field grow">
          <label>Y</label>
          <input
            className="input mono"
            type="number"
            aria-label={tr('Y 坐标')}
            value={Math.round(current.y)}
            onChange={(e) => numChange('y', Number(e.target.value))}
          />
        </div>
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <div className="field grow">
          <label>{tr('缩放')} <span className="val">{ratio(current.scale)}</span>
          </label>
          <input
            type="range"
            aria-label={tr('缩放')}
            min={0.05}
            max={3}
            step={0.01}
            value={current.scale}
            onChange={(e) => numChange('scale', Number(e.target.value))}
          />
        </div>
        <div className="field grow">
          <label>{tr('旋转')} <span className="val">{Math.round(current.rotation)}°</span>
          </label>
          <input
            type="range"
            aria-label={tr('旋转')}
            min={-180}
            max={180}
            value={current.rotation}
            onChange={(e) => numChange('rotation', Number(e.target.value))}
          />
        </div>
      </div>

      <div className="row" style={{ marginTop: 8, gap: 6 }}>
        <div className="field grow">
          <label>{tr('不透明度')} <span className="val">{Math.round(current.opacity * 100)}%</span>
          </label>
          <input
            type="range"
            aria-label={tr('不透明度')}
            min={0}
            max={1}
            step={0.01}
            value={current.opacity}
            onChange={(e) => numChange('opacity', Number(e.target.value))}
          />
        </div>
      </div>

      <div className="divider" />

      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm grow primary" onClick={() => addKeyframe(layer.id)}>
          {hasKf ? tr('在当前时间加帧') : tr('启用动画')}
        </button>
        {hasKf && (
          <button
            className="btn sm"
            onClick={() => {
              // 离散动作用 commit：键盘激活按钮不会触发 pointerdown/focusin，
              // touch() 的标记可能还是上一次留下的 true，历史会被静默丢掉
              useEditor.getState().commit();
              useEditor.getState().updateLayer(layer.id, { keyframes: [] });
            }}
          >{tr('清除')}</button>
        )}
      </div>

      {hasKf && (
        <div className="kf-list">
          {layer.keyframes.map((k, i) => (
            <div key={i} className="kf-row">
              <button
                className="kf-dot"
                title={tr('跳到该时间')}
                onClick={() => useEditor.getState().setTime(k.t)}
              >
                ◆
              </button>
              <span className="mono kf-t">{tidy(k.t, 2)}s</span>
              <select
                className="select"
                style={{ flex: 1, padding: '2px 4px', fontSize: 11 }}
                aria-label={tr('缓动曲线')}
                value={k.easing}
                onChange={(e) => {
                  useEditor.getState().touch();
                  updateKeyframe(layer.id, i, { easing: e.target.value as never });
                }}
              >
                <option value="linear">{tr('线性')}</option>
                <option value="easeIn">{tr('渐入')}</option>
                <option value="easeOut">{tr('渐出')}</option>
                <option value="easeInOut">{tr('缓入缓出')}</option>
                <option value="backOut">{tr('回弹')}</option>
                <option value="step">{tr('阶跃')}</option>
              </select>
              <button
                className="btn ghost icon"
                style={{ width: 24, height: 24, minHeight: 24 }}
                aria-label={tr('删除第 {0} 个关键帧', (i + 1))}
                onClick={() => removeKeyframe(layer.id, i)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="hint" style={{ marginTop: 8 }}>
        {hasKf
          ? tr('拖动时间轴到目标时刻，再调整参数即可写入最近的关键帧，自动生成补间。')
          : tr('启用动画后会记录当前状态作为第一个关键帧。适合做位移、缩放、淡入淡出。')}
      </div>
    </>
  );
}