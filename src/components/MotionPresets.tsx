import type { EasingName, Keyframe, Layer } from '../lib/types';
import { useEditor } from '../store/editor';
import { tr } from '../lib/i18n';

export interface MotionPreset {
  id: string;
  label: string;
  icon: string;
  group: '入场' | '强调' | '出场' | '持续';
  /** 生成关键帧，参数为动画总时长 */
  build: (duration: number, base: Layer['base']) => Keyframe[];
}

const ease = (k: Partial<Keyframe>, t: number, easing: EasingName, base: Layer['base']): Keyframe => ({
  t,
  easing,
  x: base.x,
  y: base.y,
  scale: base.scale,
  rotation: base.rotation,
  opacity: base.opacity,
  ...k,
});

export const MOTIONS: MotionPreset[] = [
  {
    id: 'fade-in',
    label: '淡入',
    icon: '◐',
    group: '入场',
    build: (d, b) => [ease({ opacity: 0 }, 0, 'easeOut', b), ease({ opacity: b.opacity }, d * 0.4, 'easeOut', b)],
  },
  {
    id: 'slide-up',
    label: '上滑',
    icon: '↑',
    group: '入场',
    build: (d, b) => [
      ease({ y: b.y + 90, opacity: 0 }, 0, 'easeOut', b),
      ease({ y: b.y, opacity: b.opacity }, d * 0.45, 'easeOut', b),
    ],
  },
  {
    id: 'slide-left',
    label: '左滑',
    icon: '←',
    group: '入场',
    build: (d, b) => [
      ease({ x: b.x + 140, opacity: 0 }, 0, 'easeOut', b),
      ease({ x: b.x, opacity: b.opacity }, d * 0.45, 'easeOut', b),
    ],
  },
  {
    id: 'zoom-in',
    label: '放大进入',
    icon: '⤢',
    group: '入场',
    build: (d, b) => [
      ease({ scale: b.scale * 0.55, opacity: 0 }, 0, 'backOut', b),
      ease({ scale: b.scale, opacity: b.opacity }, d * 0.5, 'backOut', b),
    ],
  },
  {
    id: 'pop',
    label: '弹出',
    icon: '✦',
    group: '强调',
    build: (d, b) => [
      ease({ scale: b.scale }, 0, 'backOut', b),
      ease({ scale: b.scale * 1.22 }, d * 0.14, 'easeOut', b),
      ease({ scale: b.scale }, d * 0.3, 'backOut', b),
      ease({ scale: b.scale }, d, 'linear', b),
    ],
  },
  {
    id: 'pulse',
    label: '呼吸',
    icon: '◉',
    group: '持续',
    build: (d, b) => [
      ease({ scale: b.scale }, 0, 'easeInOut', b),
      ease({ scale: b.scale * 1.08 }, d * 0.5, 'easeInOut', b),
      ease({ scale: b.scale }, d, 'easeInOut', b),
    ],
  },
  {
    id: 'float',
    label: '漂浮',
    icon: '~',
    group: '持续',
    build: (d, b) => [
      ease({ y: b.y }, 0, 'easeInOut', b),
      ease({ y: b.y - 26 }, d * 0.5, 'easeInOut', b),
      ease({ y: b.y }, d, 'easeInOut', b),
    ],
  },
  {
    id: 'wiggle',
    label: '摇摆',
    icon: '∿',
    group: '持续',
    build: (d, b) => [
      ease({ rotation: -7 }, 0, 'easeInOut', b),
      ease({ rotation: 7 }, d * 0.36, 'easeInOut', b),
      ease({ rotation: -7 }, d * 0.72, 'easeInOut', b),
      ease({ rotation: 0 }, d, 'easeInOut', b),
    ],
  },
  {
    id: 'spin',
    label: '旋转',
    icon: '↻',
    group: '持续',
    build: (d, b) => [
      ease({ rotation: 0 }, 0, 'linear', b),
      ease({ rotation: 360 }, d, 'linear', b),
    ],
  },
  {
    id: 'breathe-fade',
    label: '闪烁',
    icon: '◌',
    group: '持续',
    build: (d, b) => [
      ease({ opacity: b.opacity }, 0, 'easeInOut', b),
      ease({ opacity: b.opacity * 0.35 }, d * 0.5, 'easeInOut', b),
      ease({ opacity: b.opacity }, d, 'easeInOut', b),
    ],
  },
  {
    id: 'fade-out',
    label: '淡出',
    icon: '◑',
    group: '出场',
    build: (d, b) => [
      ease({ opacity: b.opacity }, 0, 'easeIn', b),
      ease({ opacity: b.opacity }, d * 0.6, 'easeIn', b),
      ease({ opacity: 0 }, d, 'easeIn', b),
    ],
  },
  {
    id: 'zoom-out',
    label: '缩小消失',
    icon: '⤡',
    group: '出场',
    build: (d, b) => [
      ease({ scale: b.scale, opacity: b.opacity }, 0, 'easeIn', b),
      ease({ scale: b.scale * 0.4, opacity: 0 }, d, 'easeIn', b),
    ],
  },
];

export default function MotionPresets({ layer }: { layer: Layer }) {
  const scene = useEditor((s) => s.scene);
  const updateLayer = useEditor((s) => s.updateLayer);
  const commit = useEditor((s) => s.commit);

  const apply = (m: MotionPreset) => {
    // 先提交改动前的状态，再改：反过来的话历史栈顶等于现状，撤销要按两次
    commit();
    const kfs = m.build(scene.duration, layer.base);
    updateLayer(layer.id, { keyframes: kfs });
  };

  // 分组名同时是过滤条件（要和 MOTIONS 里的 group 做比较），所以保留中文原值，
  // 只在渲染处翻译。转换脚本会把这里的字面量也包上 tr()，改完别再跑脚本。
  const groups: MotionPreset['group'][] = ['入场', '强调', '持续', '出场'];

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <span className="panel-title" style={{ margin: 0 }}>{tr('动画预设')}</span>
        <span className="hint">{tr('点击即套用')}</span>
      </div>
      {groups.map((g) => (
        <div key={g} style={{ marginBottom: 6 }}>
          <div className="motion-group-label">{tr(g)}</div>
          <div className="motion-grid">
            {MOTIONS.filter((m) => m.group === g).map((m) => (
              <button key={m.id} className="motion-btn" title={tr('套用「{0}」', tr(m.label))} onClick={() => apply(m)}>
                <span className="motion-icon">{m.icon}</span>
                <span>{tr(m.label)}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}