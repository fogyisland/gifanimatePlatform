import { useEffect, useRef, useState } from 'react';
import { TEMPLATES, templateDuration, templateStill, type Template } from '../lib/templates';
import { useEditor } from '../store/editor';
import { getPreset } from '../lib/presets';
import { drawScene } from '../lib/renderer';
import type { Scene } from '../lib/types';
import Modal from './Modal';
import { tr } from '../lib/i18n';

/**
 * 筛选入口。
 *
 * `全部` 之外，抖音单独一条，其余按模板分类走。抖音模板本身也分属
 * 表情 / 直播引导 / 口播字幕 / 图文卡点，所以这里是「按平台看」和
 * 「按用途看」两个维度共用一个筛选槽，避免两排按钮把弹窗挤满。
 */
const FILTERS = ['全部', '抖音', '表情', '直播引导', '口播字幕', '图文卡点', '文字动效', '信息卡', '封面'] as const;

export default function TemplatePicker({ onClose }: { onClose: () => void }) {
  const presetId = useEditor((s) => s.presetId);
  const preset = getPreset(presetId);
  const [filter, setFilter] = useState<typeof FILTERS[number]>('全部');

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
      duration: templateDuration(t),
      layers: t.build(p.width, p.height),
    };

    // 整件事只推一条历史：之前是 setPreset + setScene + 每个图层 addLayer，
    // 「三点信息卡」14 个图层要按 16 次撤销才能回到套用前
    st.replaceScene(scene, t.presetId);
    // 跳到动画中段，让用户立刻看到成品而不是入场前的空画面
    st.setTime(templateStill(t));
    onClose();
  };

  // 只保留有模板的筛选，避免点开一个空分类
  const filters = FILTERS.filter(
    (f) => f === '全部' || TEMPLATES.some((t) => (f === '抖音' ? t.douyin : t.category === f))
  );
  const list = TEMPLATES.filter((t) =>
    filter === '全部' ? true : filter === '抖音' ? !!t.douyin : t.category === filter
  );

  const canSticker = preset.transparent;

  return (
    <Modal
      title={tr('选择模板')}
      hint={tr('模板会用当前画布尺寸重建图层，动画关键帧已预设好，可直接微调')}
      className="template-modal"
      onClose={onClose}
    >
      <div className="template-tabs">
        {filters.map((f) => (
          <button
            key={f}
            className={`seg-btn ${filter === f ? 'on' : ''}`}
            onClick={() => setFilter(f)}
          >
            {tr(f)}
          </button>
        ))}
        <span className="template-count">{list.length}</span>
      </div>

      <div className="template-body">
        {list.map((t) => {
          const mismatch = t.presetId !== presetId;
          const blocked = t.category === '表情' && !canSticker;
          return (
            <button
              key={t.id}
              className={`template-card ${blocked ? 'dim' : ''}`}
              onClick={() => apply(t.id)}
            >
              <div className={`template-thumb ${t.background.type === 'transparent' ? 'checker' : ''}`}>
                <TemplatePreview template={t} />
              </div>
              <div className="template-meta">
                <div className="template-name">{tr(t.name)}</div>
                <div className="row" style={{ gap: 4, marginTop: 3 }}>
                  {t.douyin && <span className="tag good">{tr('抖音')}</span>}
                  <span className="tag">{tr(t.category)}</span>
                  {mismatch && <span className="tag warn">{tr('换预设')}</span>}
                  {blocked && <span className="tag bad">{tr('需透明底')}</span>}
                </div>
              </div>
            </button>
          );
        })}
        {list.length === 0 && <div className="template-empty">{tr('这个分类还没有模板')}</div>}
      </div>
    </Modal>
  );
}

/**
 * 模板缩略图：走和画布、导出完全相同的 `drawScene`。
 *
 * 之前这里用 SVG 手画形状和文字，小物件、粒子层根本画不出来，
 * 于是以贴纸为主的模板缩略图是空白一片。改成真实渲染之后，
 * 缩略图里看到的排版、配色、入场状态就是套用后得到的东西。
 *
 * 画布按模板比例的缩略尺寸建场景参数（模板里的尺寸全是相对 w/h 的），
 * 所以既不失真，也不用为每张缩略图分配一张全尺寸画布。
 */
function TemplatePreview({ template }: { template: Template }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const preset = getPreset(template.presetId);
    // 长边 280 足够在卡片里看清排版，又不会为十几张缩略图占掉大量显存
    const W = preset.width >= preset.height ? 280 : Math.round((280 * preset.width) / preset.height);
    const H = preset.width >= preset.height ? Math.round((280 * preset.height) / preset.width) : 280;

    canvas.width = W;
    canvas.height = H;

    const scene: Scene = {
      width: W,
      height: H,
      fps: preset.fps,
      duration: templateDuration(template),
      background: template.background,
      layers: template.build(W, H),
    };

    // 和套用后停住的时刻保持一致：看起来就是「你会得到的那一帧」
    drawScene(ctx, scene, { time: templateStill(template), assets: new Map() });
  }, [template]);

  return <canvas ref={ref} className="template-canvas" />;
}
