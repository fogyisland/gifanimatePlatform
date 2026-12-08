/** 核心数据模型 */

export type EasingName = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'backOut' | 'step';

export interface TransformState {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export interface Keyframe extends TransformState {
  t: number; // 秒
  easing: EasingName;
}

export type LayerType = 'image' | 'text' | 'shape' | 'sticker' | 'sequence' | 'particles';

export interface LayerBase {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  keyframes: Keyframe[];
  /** 关键帧之外的静态值（无关键帧时使用） */
  base: TransformState;
}

export interface ImageLayer extends LayerBase {
  type: 'image';
  assetId: string;
  /** 以场景像素为单位的绘制宽度；高度按比例 */
  width: number;
  fit: 'contain' | 'cover';
  radius: number;
}

export interface TextLayer extends LayerBase {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  stroke?: { color: string; width: number } | null;
  shadow?: { color: string; blur: number; offsetX: number; offsetY: number } | null;
  /** 逐字出现，0 表示关闭；1 表示整段 */
  typewriter: number;
  background?: { color: string; paddingX: number; paddingY: number; radius: number } | null;
}

export interface ShapeLayer extends LayerBase {
  type: 'shape';
  shape: 'rect' | 'ellipse' | 'triangle';
  width: number;
  height: number;
  fill: string;
  radius: number;
  rotationStatic?: number;
}

/**
 * 矢量小物件（贴纸）。
 * 存的是「哪一件 + 多大 + 什么颜色」，不是位图，
 * 所以放大到任何输出尺寸都清晰，也不会额外吃内存。
 */
export interface StickerLayer extends LayerBase {
  type: 'sticker';
  stickerId: string;
  /** 外接框边长（场景单位） */
  size: number;
  color: string;
  color2: string;
}

/**
 * 逐帧序列图层：GIF、视频、图片文件夹导入后都落到这里。
 * 三者在渲染上完全一致（按时间定位帧），差异只在来源，
 * 这样时间轴、关键帧、导出管线都不需要为每种来源再写一套。
 */
export interface SequenceLayer extends LayerBase {
  type: 'sequence';
  source: 'gif' | 'video' | 'frames';
  /** 源尺寸 */
  srcWidth: number;
  srcHeight: number;
  /** 显示宽度（场景单位） */
  width: number;
  /** 每帧 RGBA ImageData（合成后，alpha 已处理） */
  frames: ImageData[];
  delays: number[];
  /** 循环总时长（ms） */
  totalMs: number;
  radius: number;
  /** 起始偏移（ms）：从序列的哪一毫秒开始循环 */
  offsetMs: number;
  /** 锐化强度 0~100，0 为关闭。用于改善放大后发虚 */
  sharpen?: number;
  /** 透明边缘平滑 0~100，0 为关闭。用于修复 1bit 透明的锯齿 */
  smoothEdge?: number;
}

/**
 * 粒子层。
 *
 * 很多「动画感」不是靠单个图形变换出来的，而是一群小颗粒各飞各的：
 * 泡泡一串串往上冒、礼花从一点炸开、星光闪烁、雪花飘落、彩纸屑飞舞。
 * 这些做成关键帧预设没法表达（一次关键帧只能描述一个整体的缩放/位移），
 * 所以单独做一种图层：存的是「生成规则」，每次按时间即时算位置。
 *
 * 好处是：
 * - 不占内存（不生成逐帧位图），任意时长、任意帧率都清晰；
 * - 参数可调（数量、大小、速度、方向、生命），一个图层就是一类效果；
 * - 和现有图层完全一样：能选中、能调图层顺序、能配合关键帧整体移动，
 *   也能被导出管线正常渲染。
 */
export interface ParticleLayer extends LayerBase {
  type: 'particles';
  /** 效果类型：上浮泡泡 / 爆开礼花 / 闪烁星光 / 飘落雪花 / 纸屑 */
  effect: 'bubble' | 'burst' | 'sparkle' | 'snow' | 'confetti';
  /** 发射区域宽度（场景单位）：泡泡/雪花在一个区域内随机生成 */
  width: number;
  /** 发射区域高度：礼花爆开的扩散半径也由它近似控制 */
  height: number;
  /** 数量 */
  count: number;
  /** 颗粒基准直径（场景单位） */
  size: number;
  /** 速度倍率，1 为默认 */
  speed: number;
  /** 主色 */
  color: string;
  /** 辅色（多彩效果里作为第二色，双色交替） */
  color2: string;
  /** 是否多彩：泡泡/纸屑在两种颜色间随机，礼花默认就是多色 */
  multicolor: boolean;
  /** 描边宽度（0 为实心）：泡泡用描边才像泡泡 */
  stroke: number;
}

export type Layer = ImageLayer | TextLayer | ShapeLayer | StickerLayer | SequenceLayer | ParticleLayer;

export interface Background {
  type: 'transparent' | 'solid' | 'linear' | 'radial';
  color: string;
  color2: string;
  angle: number;
}

export interface Scene {
  width: number;
  height: number;
  fps: number;
  duration: number; // 秒
  background: Background;
  layers: Layer[];
}

export interface Asset {
  id: string;
  name: string;
  width: number;
  height: number;
  bitmap: ImageBitmap;
  /** 原始字节大小，用于展示 */
  bytes: number;
  type: string;
}

export interface Preset {
  id: string;
  platform: 'xiaohongshu' | 'wechat' | 'douyin' | 'custom';
  label: string;
  hint: string;
  width: number;
  height: number;
  maxBytes: number; // 0 表示不限
  fps: number;
  duration: number;
  transparent: boolean;
  allowReveal: boolean;
}

/** 一帧序列的统一表示：GIF、视频、文件夹序列帧都会归一到这里 */
export interface FrameSequence {
  width: number;
  height: number;
  frames: ImageData[];
  delays: number[];
  totalMs: number;
}

/** 色彩诊断结果 */
export interface ColorReport {
  uniqueColors: number;
  /** 量化到 N 色后的平均色差（CIEDE2000，0-100） */
  meanDeltaE: number;
  p95DeltaE: number;
  worstDeltaE: number;
  bandingScore: number;
  /** 实际参与比对的像素数 */
  comparedPixels: number;
}
