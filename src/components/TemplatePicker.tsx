import { TEMPLATES } from '../lib/templates';
import { useEditor } from '../store/editor';
import { getPreset } from '../lib/presets';
import type { Scene } from '../lib/types';
import { tr } from '../lib/i18n';

export default function TemplatePicker({ onClose }: { onClose: () => void }) {
  const presetId = useEditor((s) => s.presetId);
  const preset = getPreset(presetId);

  const apply = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    const st = useEditor.getState();

    // 模板自带预设尺寸，图层按模板预设的画布来建
    const p = getPreset(t.presetId);
    const scene: Scene = {
      ...st.scene,
      width: p.width,
      height: p.height,
      fps: p.fps,
      background: t.background,
      duration: t.category === '表情' ? 2 : 3,
      layers: t.build(p.width, p.height),
    };

    // 整件事只推一条历史：之前是 setPreset + setScene + 每个图层 addLayer，
    // 「三点信息卡」14 个图层要按 16 次撤销才能回到套用前
    st.replaceScene(scene, t.presetId);
    // 跳到动画中段，让用户立刻看到成品而不是入场前的空画面
    st.setTime(scene.duration * 0.7);
    onClose();
  };

  const canSticker = preset.transparent;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal template-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <div className="modal-title">{tr('选择模板')}</div>
            <div className="hint">{tr('模板会用当前画布尺寸重建图层，动画关键帧已预设好，可直接微调')}</div>
          </div>
          <button className="btn ghost icon" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="template-body">
          {TEMPLATES.map((t) => {
            const mismatch = t.presetId !== presetId;
            const blocked = t.category === '表情' && !canSticker;
            return (
              <button
                key={t.id}
                className={`template-card ${blocked ? 'dim' : ''}`}
                onClick={() => apply(t.id)}
              >
                <div className="template-thumb">
                  <TemplatePreview templateId={t.id} />
                </div>
                <div className="template-meta">
                  <div className="template-name">{tr(t.name)}</div>
                  <div className="row" style={{ gap: 4, marginTop: 3 }}>
                    <span className="tag">{tr(t.category)}</span>
                    {mismatch && <span className="tag warn">{tr('换预设')}</span>}
                    {blocked && <span className="tag bad">{tr('需透明底')}</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TemplatePreview({ templateId }: { templateId: string }) {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) return null;
  const W = 108, H = 144;
  // 用 layer 的静态属性画极简骨架预览
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
      <rect width={W} height={H} fill="#161a21" />
      {t.build(W, H).map((l, i) => {
        if (l.type === 'shape') {
          const x = W / 2 + l.base.x - l.width / 2;
          const y = H / 2 + l.base.y - l.height / 2;
          return l.shape === 'ellipse' ? (
            <ellipse
              key={i}
              cx={W / 2 + l.base.x}
              cy={H / 2 + l.base.y}
              rx={l.width / 2}
              ry={l.height / 2}
              fill={l.fill}
            />
          ) : (
            <rect key={i} x={x} y={y} width={l.width} height={l.height} rx={l.radius} fill={l.fill} />
          );
        }
        if (l.type === 'text') {
          const lines = l.text.split('\n');
          return (
            <text
              key={i}
              x={W / 2 + l.base.x}
              y={H / 2 + l.base.y - ((lines.length - 1) * l.fontSize * 0.6) / 2}
              fill={l.color}
              fontSize={Math.min(l.fontSize, 13)}
              fontWeight={l.fontWeight}
              textAnchor={l.align === 'left' ? 'start' : l.align === 'right' ? 'end' : 'middle'}
              dominantBaseline="middle"
            >
              {lines.map((ln, k) => (
                <tspan key={k} x={W / 2 + l.base.x} dy={k === 0 ? 0 : l.fontSize * 0.62}>
                  {ln.slice(0, 10)}
                </tspan>
              ))}
            </text>
          );
        }
        return null;
      })}
    </svg>
  );
}