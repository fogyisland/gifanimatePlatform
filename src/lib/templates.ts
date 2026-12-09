import type { EasingName, Keyframe, Layer, Scene } from '../lib/types';
import { uid } from '../store/editor';
import { tr } from './i18n';
import { getSticker } from './stickers';

export type TemplateCategory = '文字动效' | '信息卡' | '表情' | '封面' | '直播引导' | '口播字幕' | '图文卡点';

export interface Template {
  id: string;
  name: string;
  category: TemplateCategory;
  /** 抖音专用：模板选择器里有单独的筛选入口 */
  douyin?: boolean;
  presetId: string;
  /** 时长（秒）。缺省时表情类 2 秒、其余 3 秒 */
  duration?: number;
  /**
   * 「最能代表这个模板」的时刻，0~1 的比例。
   *
   * 套用后画布停在这里，模板缩略图也画这一帧。默认 0.7 对入场动画很合适，
   * 但倒计时这种「每秒换一次内容」的模板，0.7 正好卡在两个数字的淡入中间，
   * 看起来像没做完，所以它单独指定。
   */
  still?: number;
  /** 模板推荐的背景，应用时一并写入 */
  background: Scene['background'];
  build: (w: number, h: number) => Layer[];
}

/** 模板的默认时长：表情要短循环才能被表情面板接受，其余留足入场时间 */
export function templateDuration(t: Template): number {
  return t.duration ?? (t.category === '表情' ? 2 : 3);
}

/** 停止时刻（秒）：套用后定位到这里，缩略图也画这一帧 */
export function templateStill(t: Template): number {
  return templateDuration(t) * (t.still ?? 0.7);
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
    x?: number;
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
  const base = { x: opts.x ?? 0, y: opts.y ?? 0, scale: 1, rotation: 0, opacity: 1 };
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
  kfs: PartialKeyframe[] = [],
  x = 0
): Layer {
  const base = { x, y, scale: 1, rotation: 0, opacity: 1 };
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

/**
 * 小物件（贴纸）图层。
 *
 * 模板里用到的云朵、皇冠、腮红这些是矢量款，和用户自己从「小物件」面板
 * 点进来的完全一样：能换色、能改尺寸、能配合关键帧动，也能被导出。
 * 所以模板不该「画一张相似的脸」，而是直接复用同一套贴纸。
 */
function sticker(
  name: string,
  stickerId: string,
  size: number,
  opts: {
    x?: number;
    y?: number;
    color?: string;
    color2?: string;
    opacity?: number;
    kfs?: PartialKeyframe[];
  } = {}
): Layer {
  const def = getSticker(stickerId);
  const base = { x: opts.x ?? 0, y: opts.y ?? 0, scale: 1, rotation: 0, opacity: opts.opacity ?? 1 };
  return {
    id: uid('layer'),
    name: tr(name),
    type: 'sticker',
    visible: true,
    keyframes: mergeKeyframes(opts.kfs, base),
    base,
    stickerId: def.id,
    size,
    color: opts.color ?? def.color,
    color2: opts.color2 ?? def.color2,
  } as Layer;
}

/**
 * 粒子层（动态效果）。
 *
 * 参数按画布宽度等比缩放，和左栏「动态效果」新建出来的完全一致，
 * 用户可以接着在右栏改数量 / 配色，也能配关键帧整体位移。
 */
function particles(
  name: string,
  effect: 'bubble' | 'burst' | 'sparkle' | 'snow' | 'confetti',
  w: number,
  opts: {
    x?: number;
    y?: number;
    count?: number;
    size?: number;
    color?: string;
    color2?: string;
    stroke?: number;
    multicolor?: boolean;
  } = {}
): Layer {
  // 540 是基准画布宽度：模板的参数都按这个比例来，换预设也不会变形
  const k = w / 540;
  const base = { x: opts.x ?? 0, y: opts.y ?? 0, scale: 1, rotation: 0, opacity: 1 };
  const defaults = {
    bubble: { width: 260, height: 380, count: 18, size: 26, color: '#7fc4f5', color2: '#c3e6ff', stroke: 0.1 },
    burst: { width: 360, height: 360, count: 56, size: 22, color: '#f2b01e', color2: '#e0455e', stroke: 0 },
    sparkle: { width: 300, height: 300, count: 22, size: 22, color: '#f2b01e', color2: '#fff2c9', stroke: 0 },
    snow: { width: 340, height: 420, count: 40, size: 12, color: '#ffffff', color2: '#d6ecff', stroke: 0 },
    confetti: { width: 420, height: 460, count: 44, size: 14, color: '#e0455e', color2: '#f2b01e', stroke: 0 },
  }[effect];

  return {
    id: uid('layer'),
    name: tr(name),
    type: 'particles',
    visible: true,
    keyframes: mergeKeyframes(undefined, base),
    base,
    effect,
    width: Math.round(defaults.width * k),
    height: Math.round(defaults.height * k),
    count: opts.count ?? defaults.count,
    size: Math.round(Math.max(4, (opts.size ?? defaults.size) * k)),
    speed: 1,
    color: opts.color ?? defaults.color,
    color2: opts.color2 ?? defaults.color2,
    multicolor: opts.multicolor ?? true,
    stroke: opts.stroke ?? defaults.stroke,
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
          // 收尾帧必须落在模板时长内（2s）。原来写 2.4，超出部分永远播不到，
          // 且导出时长与关键帧表对不上，时间轴上也看不见这个点。
          kf(2, { x: (i - 1) * w * 0.14, y: 0 }, 'linear'),
        ])
      ),
    ],
  },

  /* ================= 抖音：表情包 ================= */

  {
    id: 'dy-cloud-blush',
    name: '害羞云朵',
    category: '表情',
    douyin: true,
    presetId: 'douyin-chat',
    duration: 2,
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w) => [
      // 左右各一朵云，中间留空：用户把人物或文字放中间就是完整的一张。
      // 不用「对称双云」整件贴纸，是因为它把两朵云锁在同一条水平线上，
      // 缩放时两朵会一起变，想调远近就得拆件；分开摆可以直接在右栏拖。
      sticker('左云', 'cloud', w * 0.32, {
        x: -w * 0.27,
        y: -w * 0.11,
        color: '#ff9eb5',
        color2: '#ffffff',
        kfs: [
          kf(0, { scale: 0.82, opacity: 0, y: -w * 0.14 }, 'backOut'),
          kf(0.45, { scale: 1, opacity: 1, y: -w * 0.11 }, 'backOut'),
          kf(1.1, { y: -w * 0.135 }, 'easeInOut'),
          kf(2, { y: -w * 0.11 }, 'easeInOut'),
        ],
      }),
      sticker('右云', 'cloud', w * 0.32, {
        x: w * 0.27,
        y: -w * 0.11,
        color: '#ff9eb5',
        color2: '#ffffff',
        kfs: [
          kf(0.12, { scale: 0.82, opacity: 0, y: -w * 0.14 }, 'backOut'),
          kf(0.57, { scale: 1, opacity: 1, y: -w * 0.11 }, 'backOut'),
          kf(1.2, { y: -w * 0.135 }, 'easeInOut'),
          kf(2, { y: -w * 0.11 }, 'easeInOut'),
        ],
      }),
      // 「害羞斜线」自带左右两颊的镜像斜纹（中间留空给脸），
      // 再叠一层圆形腮红就成了四道重叠的线，糊成一团，所以只留这一件。
      // 尺寸别给太大：放到 0.6w 时线宽跟着放大，看着像两朵云在下雨。
      sticker('害羞斜线', 'blush', w * 0.42, {
        y: w * 0.13,
        color: '#e0455e',
        color2: '#ff8fa3',
        kfs: [kf(0.6, { opacity: 0, scale: 0.7 }), kf(1.05, { opacity: 1, scale: 1 }, 'backOut')],
      }),
      sticker('闪光', 'sparkle', w * 0.15, {
        x: w * 0.33,
        y: -w * 0.3,
        color: '#ffe566',
        color2: '#ffffff',
        kfs: [
          kf(0.9, { opacity: 0, scale: 0.4, rotation: -30 }, 'backOut'),
          kf(1.25, { opacity: 1, scale: 1, rotation: 0 }, 'backOut'),
          kf(1.75, { opacity: 0.35, scale: 0.72, rotation: 12 }, 'easeInOut'),
          kf(2, { opacity: 1, scale: 1, rotation: 0 }, 'easeInOut'),
        ],
      }),
    ],
  },
  {
    id: 'dy-praise',
    name: '打卡徽章',
    category: '表情',
    douyin: true,
    presetId: 'douyin-chat',
    duration: 2,
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w) => [
      // 圆环先扩散一圈，再把徽章弹出来：比直接弹出更有「盖章」的感觉
      sticker('圆环', 'ring', w * 0.62, {
        color: '#1c9e6b',
        color2: '#8ef0c2',
        kfs: [
          kf(0, { scale: 0.55, opacity: 0.15 }),
          kf(0.6, { scale: 1.18, opacity: 1 }, 'easeOut'),
          kf(1.2, { scale: 1, opacity: 0.55 }, 'easeInOut'),
          kf(2, { scale: 1, opacity: 0.55 }, 'linear'),
        ],
      }),
      sticker('对勾徽章', 'check', w * 0.44, {
        color: '#1c9e6b',
        color2: '#ffffff',
        kfs: [
          kf(0.32, { scale: 0.6, opacity: 0 }, 'backOut'),
          kf(0.6, { scale: 1.1, opacity: 1 }, 'backOut'),
          kf(0.85, { scale: 1, opacity: 1 }, 'easeOut'),
        ],
      }),
      text('标签', '今天已打卡', {
        fontSize: w * 0.105,
        weight: 800,
        color: '#0c3b28',
        y: w * 0.28,
        bg: { color: '#c9f7dd', paddingX: w * 0.05, paddingY: w * 0.018, radius: 8 },
        kfs: [
          kf(0.7, { opacity: 0, y: w * 0.34 }),
          kf(1.05, { opacity: 1, y: w * 0.28 }, 'backOut'),
        ],
      }),
    ],
  },
  {
    id: 'dy-cheer',
    name: '打气星芒',
    category: '表情',
    douyin: true,
    presetId: 'douyin-chat',
    duration: 2,
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w) => [
      // 星芒在文字后面慢慢转，两颗小的错开闪：一个图层做不出「转」，就配关键帧
      sticker('主星芒', 'sparkle', w * 0.5, {
        color: '#ffd84d',
        color2: '#ffffff',
        kfs: [
          kf(0, { scale: 0.5, rotation: -20, opacity: 0 }, 'backOut'),
          kf(0.5, { scale: 1, rotation: 0, opacity: 1 }, 'backOut'),
          kf(1.25, { rotation: 14 }, 'easeInOut'),
          kf(2, { rotation: 0 }, 'easeInOut'),
        ],
      }),
      sticker('小星芒左', 'sparkle', w * 0.2, {
        x: -w * 0.28,
        y: -w * 0.16,
        color: '#ff9eb5',
        color2: '#ffffff',
        kfs: [
          kf(0.35, { scale: 0.3, opacity: 0 }, 'backOut'),
          kf(0.7, { scale: 1, opacity: 1 }, 'backOut'),
          kf(1.3, { scale: 0.8, opacity: 0.6 }, 'easeInOut'),
          kf(1.85, { scale: 1, opacity: 1 }, 'easeInOut'),
        ],
      }),
      sticker('小星芒右', 'sparkle', w * 0.16, {
        x: w * 0.29,
        y: w * 0.12,
        color: '#25f4ee',
        color2: '#ffffff',
        kfs: [
          kf(0.55, { scale: 0.3, opacity: 0 }, 'backOut'),
          kf(0.9, { scale: 1, opacity: 1 }, 'backOut'),
          kf(1.45, { scale: 0.78, opacity: 0.55 }, 'easeInOut'),
          kf(2, { scale: 1, opacity: 1 }, 'easeInOut'),
        ],
      }),
      text('主文案', '加油', {
        fontSize: w * 0.19,
        weight: 900,
        color: '#ffffff',
        stroke: { color: '#e0455e', width: w * 0.014 },
        y: w * 0.02,
        kfs: [
          kf(0.2, { scale: 1.35, opacity: 0 }, 'backOut'),
          kf(0.55, { scale: 1, opacity: 1 }, 'backOut'),
        ],
      }),
    ],
  },

  /* ================= 抖音：直播引导（竖屏贴片） ================= */

  {
    id: 'dy-live-follow',
    name: '直播关注引导',
    category: '直播引导',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    // 竖屏贴片要能叠在直播画面上，所以默认透明底，导出后直接当挂件用
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w, h) => [
      // 整块内容放在画面中间偏上：抖音贴片上方会压「直播中」标签，
      // 底边又会压输入框，可用区就是中间这一段。
      // 只用一圈青色脉冲环：光环的椭圆与圆环同心时会叠成「土星环」，
      // 看着像装饰而不是「在叫你」，去掉它更干净。
      sticker('脉冲环', 'ring', w * 0.46, {
        y: -h * 0.13,
        color: '#25f4ee',
        color2: '#ffffff',
        kfs: [
          kf(0, { scale: 0.85, opacity: 0.55 }),
          kf(0.55, { scale: 1.16, opacity: 1 }, 'easeInOut'),
          kf(1.1, { scale: 0.85, opacity: 0.55 }, 'easeInOut'),
          kf(1.65, { scale: 1.16, opacity: 1 }, 'easeInOut'),
          kf(2.2, { scale: 0.85, opacity: 0.55 }, 'easeInOut'),
          kf(2.75, { scale: 1.16, opacity: 1 }, 'easeInOut'),
          kf(3, { scale: 0.85, opacity: 0.55 }, 'easeInOut'),
        ],
      }),
      // 环心放一个「+ 关注」徽章：空环看着像加载中，填上符号才读得出是关注按钮
      sticker('加号徽章', 'plus', w * 0.22, {
        y: -h * 0.13,
        color: '#ff2d55',
        color2: '#ffffff',
        kfs: [
          kf(0.2, { scale: 0.4, opacity: 0 }, 'backOut'),
          kf(0.55, { scale: 1, opacity: 1 }, 'backOut'),
          kf(2.2, { scale: 1 }, 'easeInOut'),
          kf(2.5, { scale: 1.08 }, 'easeInOut'),
          kf(3, { scale: 1 }, 'easeInOut'),
        ],
      }),
      text('主文案', '点个关注', {
        fontSize: w * 0.15,
        weight: 900,
        color: '#ffffff',
        stroke: { color: '#0b0f14', width: w * 0.008 },
        y: h * 0.03,
        kfs: [
          kf(0.15, { scale: 1.3, opacity: 0 }, 'backOut'),
          kf(0.5, { scale: 1, opacity: 1 }, 'backOut'),
        ],
      }),
      text('副文案', '不迷路 · 每晚 8 点开播', {
        fontSize: w * 0.048,
        weight: 600,
        color: '#25f4ee',
        letterSpacing: 1,
        y: h * 0.11,
        bg: { color: 'rgba(8,12,20,0.72)', paddingX: w * 0.032, paddingY: w * 0.014, radius: 7 },
        kfs: [kf(0.6, { opacity: 0, y: h * 0.14 }), kf(1, { opacity: 1, y: h * 0.11 }, 'backOut')],
      }),
      // 箭头挪到副文案下方：原来放在 -0.13h 正好横穿标题
      sticker('指示箭头', 'arrow', w * 0.2, {
        x: w * 0.3,
        y: h * 0.18,
        color: '#ff2d55',
        color2: '#ffffff',
        kfs: [
          kf(0.75, { opacity: 0, x: w * 0.34, scale: 0.7 }, 'backOut'),
          kf(1.05, { opacity: 1, x: w * 0.3, scale: 1 }, 'backOut'),
          kf(1.4, { x: w * 0.27 }, 'easeInOut'),
          kf(1.8, { x: w * 0.32 }, 'easeInOut'),
          kf(2.2, { x: w * 0.3 }, 'easeInOut'),
        ],
      }),
    ],
  },
  {
    id: 'dy-live-countdown',
    name: '直播倒计时',
    category: '直播引导',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    // 0.7 会停在「1」刚淡入一半的位置，字是半透明的；0.85 落在它完全显形之后
    still: 0.85,
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w, h) => {
      // 3 - 2 - 1 依次跳出来：用 step 缓动让每个数字「停住再换」，
      // 否则线性插值会把三个数字混在一起，变成一个看不清的重影
      const digits: [string, number, number][] = [
        ['3', 0, 1],
        ['2', 1, 2],
        ['1', 2, 3],
      ];
      const cy = -h * 0.04;
      return [
        sticker('底环', 'ring', w * 0.62, {
          y: cy,
          color: '#ff2d55',
          color2: '#ffe566',
          kfs: [
            kf(0, { scale: 1, opacity: 0.7 }),
            kf(0.5, { scale: 1.2, opacity: 1 }, 'easeInOut'),
            kf(1, { scale: 1, opacity: 0.7 }, 'easeInOut'),
            kf(1.5, { scale: 1.2, opacity: 1 }, 'easeInOut'),
            kf(2, { scale: 1, opacity: 0.7 }, 'easeInOut'),
            kf(2.5, { scale: 1.2, opacity: 1 }, 'easeInOut'),
            kf(3, { scale: 1, opacity: 0.7 }, 'easeInOut'),
          ],
        }),
        ...digits.map(([n, from, to]) =>
          text(`数字${n}`, n, {
            fontSize: w * 0.4,
            weight: 900,
            color: '#ffffff',
            stroke: { color: '#0b0f14', width: w * 0.012 },
            y: cy,
            kfs: [
              // 前一个数字结束时才出现：step 让「隐藏」一直保持到切换点
              kf(0, { opacity: from === 0 ? 1 : 0, scale: from === 0 ? 1.25 : 1.25 }),
              kf(from + 0.28, { opacity: 1, scale: 1 }, 'easeOut'),
              kf(to - 0.02, { opacity: 1, scale: 1 }),
              kf(to, { opacity: 0, scale: 1 }, 'step'),
            ],
          })
        ),
        text('提示', '马上开播', {
          fontSize: w * 0.085,
          weight: 700,
          color: '#ffe566',
          // 环半径 0.31w，在 540×960 上约 167px；cy+0.14h 只有 92px，
          // 字还压在环里。必须落到环下方留白处才读得清。
          y: cy + h * 0.25,
          letterSpacing: 4,
          kfs: [
            kf(0.2, { opacity: 0, y: cy + h * 0.28 }),
            kf(0.7, { opacity: 1, y: cy + h * 0.25 }, 'backOut'),
          ],
        }),
      ];
    },
  },
  {
    id: 'dy-live-thanks',
    name: '感谢支持',
    category: '直播引导',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w, h) => [
      // 礼花从皇冠后面炸开，比一堆静态装饰更有「刚收到礼物」的现场感
      particles('礼花', 'burst', w, {
        x: 0,
        y: -h * 0.13,
        count: 40,
        size: 20,
        color: '#ffe566',
        color2: '#ff2d55',
      }),
      sticker('皇冠', 'crown', w * 0.4, {
        y: -h * 0.14,
        color: '#ffe566',
        color2: '#ff2d55',
        kfs: [
          kf(0, { scale: 0.6, opacity: 0, y: -h * 0.2 }, 'backOut'),
          kf(0.5, { scale: 1.06, opacity: 1, y: -h * 0.14 }, 'backOut'),
          kf(0.85, { scale: 1, opacity: 1 }, 'easeOut'),
        ],
      }),
      text('主文案', '谢谢支持', {
        fontSize: w * 0.15,
        weight: 900,
        color: '#ffffff',
        stroke: { color: '#0b0f14', width: w * 0.008 },
        y: h * 0.02,
        kfs: [
          kf(0.35, { scale: 1.25, opacity: 0 }, 'backOut'),
          kf(0.7, { scale: 1, opacity: 1 }, 'backOut'),
        ],
      }),
      text('副文案', '礼物已收到 ♥', {
        fontSize: w * 0.05,
        weight: 600,
        // 透明底上没有背景可衬，浅粉几乎看不见；用饱和一点的玫红
        color: '#ff4d78',
        y: h * 0.1,
        kfs: [kf(0.9, { opacity: 0 }), kf(1.3, { opacity: 1 })],
      }),
    ],
  },
  {
    id: 'dy-comment-cta',
    name: '评论区引导',
    category: '直播引导',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w, h) => [
      // 标签和大字之间要留出一段：大字两行、字号 0.135w，实际高度约 0.32w。
      // 之前标签只高 0.04h 就压在大字上沿，把「告诉我」盖住半行。
      text('标签', '评论区', {
        fontSize: w * 0.058,
        weight: 800,
        color: '#0b0f14',
        // -0.17h 时标签底边还在大字「告」的上沿上（两行大字实际高约 0.4w）
        y: -h * 0.22,
        bg: { color: '#ffe566', paddingX: w * 0.045, paddingY: w * 0.016, radius: 7 },
        kfs: [kf(0, { opacity: 0, scale: 0.8 }, 'backOut'), kf(0.4, { opacity: 1, scale: 1 }, 'backOut')],
      }),
      text('主文案', '告诉我\n你的答案', {
        fontSize: w * 0.135,
        weight: 900,
        color: '#ffffff',
        // 1.2 太紧：两行大字的撇捺会咬在一起，读起来像一整块
        lineHeight: 1.45,
        stroke: { color: '#0b0f14', width: w * 0.008 },
        y: -h * 0.03,
        kfs: [
          kf(0.25, { opacity: 0, y: -h * 0.06 }),
          kf(0.7, { opacity: 1, y: -h * 0.03 }, 'backOut'),
        ],
      }),
      // 三个点上下跳，指向「正在输入」：比放一个箭头更贴合评论区这个语境
      sticker('三点', 'dots', w * 0.26, {
        y: h * 0.13,
        color: '#25f4ee',
        color2: '#ffffff',
        kfs: [
          kf(0, { opacity: 0, scale: 0.85 }),
          kf(0.8, { opacity: 1, scale: 1 }, 'backOut'),
          kf(1.3, { y: h * 0.115 }, 'easeInOut'),
          kf(1.8, { y: h * 0.13 }, 'easeInOut'),
          kf(2.3, { y: h * 0.115 }, 'easeInOut'),
          kf(2.8, { y: h * 0.13 }, 'easeInOut'),
        ],
      }),
      sticker('指示箭头', 'arrow', w * 0.22, {
        x: w * 0.3,
        y: h * 0.2,
        color: '#ff2d55',
        color2: '#ffffff',
        kfs: [
          kf(1, { opacity: 0 }), 
          kf(1.4, { opacity: 1, x: w * 0.26 }, 'backOut'),
          kf(1.8, { x: w * 0.3 }, 'easeInOut'),
          kf(2.2, { x: w * 0.26 }, 'easeInOut'),
          kf(2.6, { x: w * 0.3 }, 'easeInOut'),
        ],
      }),
    ],
  },

  /* ================= 抖音：口播字幕 ================= */

  {
    id: 'dy-caption',
    name: '口播字幕条',
    category: '口播字幕',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    // 字幕条半透明压在画面上，导出后叠在视频里不会挡脸
    background: { type: 'transparent', color: '#ffffff', color2: '#ffffff', angle: 0 },
    build: (w, h) => {
      // 字幕条落在下方三分之一处：躲开平台压字区（底部 ~15%），
      // 也躲开常见的「右侧头像 / 昵称」位置
      const cy = h * 0.22;
      // 两行字共约 0.2h 高，背景必须比它更高，否则上下两行都贴到边
      return [
        shape('字幕底', 'rect', w * 0.9, h * 0.155, 'rgba(8,12,20,0.74)', 14, cy, [
          kf(0, { opacity: 0 }), kf(0.3, { opacity: 1 }),
        ]),
        shape('强调条', 'rect', w * 0.012, h * 0.125, '#ffe566', 3, cy, [
          kf(0.5, { opacity: 0 }), kf(0.75, { opacity: 1 }),
        ], -w * 0.42),
        // 一句话拆两行：短视频字幕一行太长会被裁，两行读起来也更快
        text('字幕上行', '你有没有发现', {
          fontSize: w * 0.062,
          weight: 600,
          color: '#ffffff',
          align: 'left',
          x: -w * 0.38,
          // 两行中心的间距必须大于两行字高之和的一半，否则「发现」的下沿
          // 会碰到「这个细节」的上沿
          y: cy - h * 0.036,
          typewriter: 0.9,
        }),
        text('字幕下行', '这个细节', {
          fontSize: w * 0.078,
          weight: 800,
          color: '#ffe566',
          align: 'left',
          x: -w * 0.38,
          y: cy + h * 0.036,
          typewriter: 1.7,
        }),
      ];
    },
  },
  {
    id: 'dy-quote-v',
    name: '竖版金句卡',
    category: '口播字幕',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    background: { type: 'linear', color: '#12141a', color2: '#20242e', angle: 150 },
    build: (w, h) => [
      shape('卡片', 'rect', w * 0.84, h * 0.5, 'rgba(255,255,255,0.055)', 20, h * 0.02, [
        kf(0, { opacity: 0, y: h * 0.06 }),
        kf(0.55, { opacity: 1, y: h * 0.02 }, 'easeOut'),
      ]),
      text('引号', '“', {
        fontSize: w * 0.16,
        color: '#ffe566',
        family: SERIF,
        // 卡片上沿在 -0.23h，引号放 -0.19h 会贴到边缘上；
        // 往里收到 -0.155h，才看得出它是卡片里的装饰而不是被裁掉的字
        y: -h * 0.155,
        kfs: [
          kf(0.25, { opacity: 0, scale: 0.6 }),
          kf(0.7, { opacity: 1, scale: 1 }, 'backOut'),
        ],
      }),
      text('金句', '说出来的\n才算数', {
        fontSize: w * 0.095,
        weight: 700,
        color: '#ffffff',
        family: SERIF,
        lineHeight: 1.45,
        typewriter: 1.5,
        // 卡片纵向中心在 0.02h，正文跟着居中，上下留白才对称
        y: h * 0.03,
      }),
      text('署名', '— 记在本子上', {
        fontSize: w * 0.036,
        weight: 400,
        color: '#8b93a7',
        align: 'right',
        x: w * 0.32,
        y: h * 0.2,
        kfs: [kf(1.2, { opacity: 0 }), kf(1.7, { opacity: 1 })],
      }),
    ],
  },

  /* ================= 抖音：图文卡点 ================= */

  {
    id: 'dy-beat-cover',
    name: '图文卡点首图',
    category: '图文卡点',
    douyin: true,
    presetId: 'douyin-v',
    duration: 3,
    background: { type: 'linear', color: '#1a1030', color2: '#331a4d', angle: 140 },
    build: (w, h) => [
      particles('彩纸屑', 'confetti', w, {
        count: 34,
        size: 14,
        color: '#ff2d55',
        color2: '#25f4ee',
      }),
      // 取景角框用八条矩形拼：`corner` 贴纸自带一个虚线内框，
      // 放大到整幅画布后那圈虚线正好压在标题上，看起来像多余的占位框。
      ...[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].flatMap(([sx, sy], ci) => {
        const inset = w * 0.05;
        const armW = w * 0.1;
        const armT = Math.max(2, w * 0.007);
        const cx = sx * (w / 2 - inset);
        const cy = sy * (h / 2 - inset);
        // 横条从角上往画面内侧延伸：左角往右长，右角往左长
        const hx = cx + (sx * armW) / 2;
        // 竖条同理：上角往下长，下角往上长
        const vy = cy + (sy * armW) / 2;
        const appear = [
          kf(0, { opacity: 0 }, 'easeOut'),
          kf(0.35 + ci * 0.06, { opacity: 1 }, 'easeOut'),
        ];
        return [
          shape(`角框${ci}横`, 'rect', armW, armT, '#25f4ee', 2, cy, appear, hx),
          shape(`角框${ci}竖`, 'rect', armT, armW, '#25f4ee', 2, vy, appear, cx),
        ];
      }),
      text('小标题', '今日份', {
        fontSize: w * 0.058,
        weight: 600,
        color: '#25f4ee',
        letterSpacing: 6,
        y: -h * 0.16,
        kfs: [kf(0.3, { opacity: 0, y: -h * 0.2 }), kf(0.7, { opacity: 1, y: -h * 0.16 }, 'backOut')],
      }),
      text('大字', '好心情', {
        fontSize: w * 0.19,
        weight: 900,
        color: '#ffffff',
        stroke: { color: '#ff2d55', width: w * 0.012 },
        y: -h * 0.05,
        kfs: [
          kf(0.45, { scale: 1.4, opacity: 0 }),
          kf(0.85, { scale: 1, opacity: 1 }, 'backOut'),
        ],
      }),
      text('说明', '第 1 张 · 一共 9 张', {
        fontSize: w * 0.042,
        weight: 600,
        color: '#c8bde0',
        letterSpacing: 2,
        y: h * 0.06,
        kfs: [kf(0.9, { opacity: 0 }), kf(1.25, { opacity: 1 })],
      }),
      // 三道卡点竖线依次亮起：把「这条是要跟着音乐切的」讲清楚。
      // 最后一段收在两亮一暗，停帧时能看出节奏，而不是三条一起暗下去。
      ...[0, 1, 2].map((i) =>
        shape(`卡点${i}`, 'rect', w * 0.16, h * 0.012, '#ffe566', 2, h * 0.18, [
          kf(0, { opacity: 0.35, x: (i - 1) * w * 0.24 }),
          kf(1.1 + i * 0.3, { opacity: 1, x: (i - 1) * w * 0.24 }, 'easeOut'),
          kf(1.5 + i * 0.3, { opacity: 0.35, x: (i - 1) * w * 0.24 }, 'easeOut'),
          kf(1.85 + i * 0.28, { opacity: 1, x: (i - 1) * w * 0.24 }, 'easeOut'),
          kf(3, { opacity: i === 2 ? 0.35 : 1, x: (i - 1) * w * 0.24 }, 'easeOut'),
        ])
      ),
    ],
  },
];


export function instantiateTemplate(t: Template, w: number, h: number): Scene['layers'] {
  return t.build(w, h);
}