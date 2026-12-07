import type { EasingName, Keyframe, Layer, Scene } from '../lib/types';
import { uid } from '../store/editor';
import { tr } from './i18n';

export interface Template {
  id: string;
  name: string;
  category: '文字动效' | '信息卡' | '表情' | '封面';
  presetId: string;
  /** 模板推荐的背景，应用时一并写入 */
  background: Scene['background'];
  build: (w: number, h: number) => Layer[];
}

/** 模板里只写要动的属性，其余由图层 base 补齐 */
type PartialKeyframe = Partial<Omit<Keyframe, 't'>> & { t: number };

const SANS = "'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";
const SERIF = "'Songti SC', 'SimSun', serif";
const DISPLAY = "'Avenir Next', 'PingFang SC', system-ui, sans-serif";

function text(
  name: string,
  content: string,
  opts: {
    fontSize: number;
    color?: string;
    weight?: number;
    family?: string;
    y?: number;
    align?: 'left' | 'center' | 'right';
    stroke?: { color: string; width: number } | null;
    bg?: { color: string; paddingX: number; paddingY: number; radius: number } | null;
    kfs?: PartialKeyframe[];
    typewriter?: number;
    letterSpacing?: number;
    lineHeight?: number;
  }
): Layer {
  const base = { x: 0, y: opts.y ?? 0, scale: 1, rotation: 0, opacity: 1 };
  return {
    id: uid('layer'),
    // 模板数据是模块级的，不能在定义处翻译；build() 每次调用都重新求值，
    // 所以在这里包一层 tr()，切换语言后套用的模板就是当前语言的文案
    name: tr(name),
    type: 'text',
    visible: true,
    keyframes: mergeKeyframes(opts.kfs, base),
    base,
    text: tr(content),
    fontFamily: opts.family ?? SANS,
    fontSize: opts.fontSize,
    fontWeight: opts.weight ?? 700,
    color: opts.color ?? '#ffffff',
    align: opts.align ?? 'center',
    lineHeight: opts.lineHeight ?? 1.32,
    letterSpacing: opts.letterSpacing ?? 0,
    stroke: opts.stroke ?? null,
    shadow: null,
    background: opts.bg ?? null,
    typewriter: opts.typewriter ?? 0,
  } as Layer;
}

function shape(
  name: string,
  s: 'rect' | 'ellipse' | 'triangle',
  w: number,
  h: number,
  fill: string,
  radius = 0,
  y = 0,
  kfs: PartialKeyframe[] = []
): Layer {
  const base = { x: 0, y, scale: 1, rotation: 0, opacity: 1 };
  return {
    id: uid('layer'),
    name: tr(name),
    type: 'shape',
    visible: true,
    keyframes: mergeKeyframes(kfs, base),
    base,
    shape: s,
    width: w,
    height: h,
    fill,
    radius,
  } as Layer;
}

/** 把"只写要动的属性"的关键帧补全成完整关键帧，缺省值取图层 base */
function mergeKeyframes(partials: PartialKeyframe[] | undefined, base: Layer['base']): Keyframe[] {
  return (partials ?? []).map((p) => ({
    t: p.t,
    easing: p.easing ?? 'easeOut',
    x: p.x ?? base.x,
    y: p.y ?? base.y,
    scale: p.scale ?? base.scale,
    rotation: p.rotation ?? base.rotation,
    opacity: p.opacity ?? base.opacity,
  }));
}

/** 只写要动的属性，避免把 base 的定位覆盖成 0 */
const kf = (t: number, p: Partial<Omit<Keyframe, 't'>> = {}, easing: EasingName = 'easeOut'): PartialKeyframe => ({
  t,
  easing,
  ...p,
});

export const TEMPLATES: Template[] = [
  {
    id: 'title-reveal',
    name: '标题逐字浮现',
    category: '文字动效',
    presetId: 'xhs-3x4',
    background: { type: 'linear', color: '#0e1a2e', color2: '#1c2f4d', angle: 135 },
    build: (w) => [
      shape('装饰圆', 'ellipse', w * 0.62, w * 0.62, 'rgba(59,118,232,0.22)', 0, -w * 0.1, [
        kf(0, { scale: 0.6, opacity: 0 }, 'backOut'),
        kf(0.7, { scale: 1, opacity: 1 }, 'backOut'),
      ]),
      text('主标题', '原色之美\n不该被压扁', {
        fontSize: w * 0.098,
        weight: 800,
        family: DISPLAY,
        letterSpacing: 1,
        stroke: { color: '#0a1424', width: w * 0.005 },
        typewriter: 1.2,
        y: -w * 0.06,
      }),
      text('副标题', 'ColorTrue GIF Studio', {
        fontSize: w * 0.036,
        weight: 500,
        color: '#8fb4f0',
        letterSpacing: 4,
        y: w * 0.11,
        kfs: [kf(0.9, { opacity: 0 }), kf(1.5, { opacity: 1 })],
      }),
    ],
  },
  {
    id: 'quote-card',
    name: '引用卡片',
    category: '文字动效',
    presetId: 'xhs-3x4',
    background: { type: 'linear', color: '#f6f2ea', color2: '#e8e2d6', angle: 160 },
    build: (w) => [
      shape('卡片', 'rect', w * 0.78, w * 0.62, 'rgba(255,255,255,0.96)', 18, 0, [
        kf(0, { y: 60, opacity: 0 }, 'easeOut'),
        kf(0.55, { y: 0, opacity: 1 }, 'easeOut'),
      ]),
      text('引号', '“', {
        fontSize: w * 0.14,
        color: '#1c4ed8',
        family: SERIF,
        y: -w * 0.17,
        kfs: [kf(0.3, { opacity: 0, scale: 0.7 }), kf(0.8, { opacity: 1, scale: 1 }, 'backOut')],
      }),
      text('正文', '好的设计\n是让颜色自己说话', {
        fontSize: w * 0.062,
        weight: 600,
        color: '#1c1f26',
        family: SERIF,
        typewriter: 1.4,
        y: w * 0.02,
      }),
      text('署名', '— 原色工坊', {
        fontSize: w * 0.032,
        weight: 400,
        color: '#8a8f9a',
        y: w * 0.2,
        kfs: [kf(1.3, { opacity: 0 }), kf(1.9, { opacity: 1 })],
      }),
    ],
  },
  {
    id: 'sticker-wave',
    name: '挥手表情',
    category: '表情',
    presetId: 'wechat-sticker',
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w) => [
      shape('身体', 'ellipse', w * 0.56, w * 0.56, '#ffd166', 0, w * 0.06, [
        kf(0, { y: w * 0.06 }), kf(0.6, { y: w * 0.02 }, 'easeInOut'), kf(1.2, { y: w * 0.06 }, 'easeInOut'),
      ]),
      shape('手', 'ellipse', w * 0.17, w * 0.17, '#ffb703', 0, -w * 0.14, [
        kf(0, { x: w * 0.2, y: -w * 0.12, rotation: 0 }),
        kf(0.35, { x: w * 0.25, y: -w * 0.19, rotation: -22 }, 'easeInOut'),
        kf(0.7, { x: w * 0.2, y: -w * 0.12, rotation: 8 }, 'easeInOut'),
        kf(1.05, { x: w * 0.25, y: -w * 0.19, rotation: -18 }, 'easeInOut'),
        kf(1.4, { x: w * 0.2, y: -w * 0.12, rotation: 0 }, 'easeInOut'),
      ]),
      text('眼睛左', '•', {
        fontSize: w * 0.13,
        color: '#3a2b00',
        y: -w * 0.02,
        stroke: null,
        kfs: [kf(0, { x: -w * 0.1 }), kf(2, { x: -w * 0.1 })],
      }),
      text('眼睛右', '•', {
        fontSize: w * 0.13,
        color: '#3a2b00',
        y: -w * 0.02,
        stroke: null,
        kfs: [kf(0, { x: w * 0.1 }), kf(2, { x: w * 0.1 })],
      }),
      text('嘴', '‿', { fontSize: w * 0.11, color: '#3a2b00', y: w * 0.1, stroke: null }),
    ],
  },
  {
    id: 'info-card',
    name: '三点信息卡',
    category: '信息卡',
    presetId: 'xhs-1x1',
    background: { type: 'linear', color: '#0d1726', color2: '#1a2a42', angle: 135 },
    build: (w, h) => {
      const rowH = h * 0.108;
      const gap = h * 0.028;
      const topY = -h * 0.06;
      const rowW = w * 0.76;
      const leftX = -rowW / 2;

      return [
        text('标题', '为什么 GIF 会掉色', {
          fontSize: w * 0.072,
          weight: 800,
          family: DISPLAY,
          y: -h * 0.3,
          kfs: [kf(0, { y: -h * 0.34, opacity: 0 }), kf(0.5, { y: -h * 0.3, opacity: 1 })],
        }),
        text('副标题', '三个被忽略的细节', {
          fontSize: w * 0.034,
          weight: 400,
          color: '#8ba0bd',
          y: -h * 0.22,
          letterSpacing: 2,
          kfs: [kf(0.3, { opacity: 0 }), kf(0.8, { opacity: 1 })],
        }),
        ...[
          ['01', '色板逐帧重置', '颜色来回跳变'],
          ['02', 'RGB 空间量化', '肤色与渐变失真'],
          ['03', '关闭抖动', '渐变成硬色阶'],
        ].flatMap(([n, t, d], i) => {
          const cy = topY + i * (rowH + gap);
          return [
            shape(
              `条${n}`,
              'rect',
              rowW,
              rowH,
              'rgba(255,255,255,0.055)',
              w * 0.012,
              cy,
              [kf(0.5 + i * 0.16, { x: -60, opacity: 0 }), kf(0.95 + i * 0.16, { x: 0, opacity: 1 })]
            ),
            text(`序号${n}`, n, {
              fontSize: w * 0.038,
              color: '#1c4ed8',
              weight: 800,
              align: 'left',
              y: cy,
              kfs: [
                kf(0.5 + i * 0.16, { x: leftX + w * 0.06, opacity: 0 }),
                kf(0.95 + i * 0.16, { x: leftX + w * 0.06, opacity: 1 }),
              ],
            }),
            text(`标题${n}`, t, {
              fontSize: w * 0.042,
              weight: 650,
              align: 'left',
              y: cy - rowH * 0.2,
              kfs: [
                kf(0.55 + i * 0.16, { x: leftX + w * 0.16, opacity: 0 }),
                kf(1 + i * 0.16, { x: leftX + w * 0.16, opacity: 1 }),
              ],
            }),
            text(`说明${n}`, d, {
              fontSize: w * 0.031,
              weight: 400,
              color: '#96a9c4',
              align: 'left',
              y: cy + rowH * 0.24,
              kfs: [
                kf(0.6 + i * 0.16, { x: leftX + w * 0.16, opacity: 0 }),
                kf(1.05 + i * 0.16, { x: leftX + w * 0.16, opacity: 1 }),
              ],
            }),
          ];
        }),
        text('底部标注', '原色 GIF 工坊', {
          fontSize: w * 0.028,
          weight: 500,
          color: '#7385a0',
          y: h * 0.36,
          letterSpacing: 3,
          kfs: [kf(1.4, { opacity: 0 }), kf(1.9, { opacity: 1 })],
        }),
      ];
    },
  },
  {
    id: 'cover-bold',
    name: '封面大字',
    category: '封面',
    presetId: 'xhs-3x4',
    background: { type: 'linear', color: '#eef3fb', color2: '#cfdcf1', angle: 150 },
    build: (w, h) => [
      shape('色块', 'rect', w * 1.3, h * 0.46, '#1c4ed8', 0, h * 0.04, [
        kf(0, { scale: 0.2, opacity: 0 }, 'backOut'),
        kf(0.6, { scale: 1, opacity: 1 }, 'backOut'),
      ]),
      text('大字', '掉色\n退散', {
        fontSize: w * 0.2,
        weight: 900,
        family: DISPLAY,
        color: '#ffffff',
        letterSpacing: -2,
        lineHeight: 1.05,
        y: h * 0.02,
        kfs: [
          kf(0.15, { scale: 0.85, opacity: 0 }),
          kf(0.7, { scale: 1, opacity: 1 }, 'backOut'),
          kf(1.4, { scale: 1.03 }, 'easeInOut'),
          kf(3, { scale: 1 }, 'easeInOut'),
        ],
      }),
      text('小字', 'C O L O R T R U E', {
        fontSize: w * 0.028,
        weight: 600,
        color: '#2b4a7d',
        y: h * 0.34,
        letterSpacing: 3,
        kfs: [kf(0.9, { opacity: 0 }), kf(1.4, { opacity: 1 })],
      }),
    ],
  },
  {
    id: 'loading-dots',
    name: '等待中的三个点',
    category: '表情',
    presetId: 'wechat-sticker',
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w) => [
      shape('气泡', 'rect', w * 0.66, w * 0.34, '#ffffff', w * 0.16, 0, [
        kf(0, { scale: 0.9, opacity: 0 }, 'backOut'),
        kf(0.4, { scale: 1, opacity: 1 }, 'backOut'),
      ]),
      ...[0, 1, 2].map((i) =>
        shape(`点${i}`, 'ellipse', w * 0.075, w * 0.075, '#33455f', 0, 0, [
          kf(0, { x: (i - 1) * w * 0.14, y: 0 }),
          kf(0.45 + i * 0.12, { x: (i - 1) * w * 0.14, y: -w * 0.045 }, 'easeInOut'),
          kf(0.9 + i * 0.12, { x: (i - 1) * w * 0.14, y: 0 }, 'easeInOut'),
          kf(2.4, { x: (i - 1) * w * 0.14, y: 0 }, 'linear'),
        ])
      ),
    ],
  },
];

export function instantiateTemplate(t: Template, w: number, h: number): Scene['layers'] {
  return t.build(w, h);
}