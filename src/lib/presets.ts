import type { Preset } from './types';

/**
 * 平台预设。数值来源于各平台公开的投稿/上传规范（2026 年校内测）：
 * - 微信表情开放平台：240×240 GIF，单张 ≤500KB，8~24 帧，时长 ≤3s，透明背景
 * - 微信聊天：240² 是实际传播最广的尺寸，单张 ≤100KB 才算「真表情」
 * - 小红书笔记：GIF ≤10MB，但笔记内嵌显示宽度约 540px，超过 720 宽纯属浪费体积
 * - 小红书群聊 / 评论表情：300² 左右最稳，透明底
 * - 抖音群聊表情：走表情面板，单张建议 ≤5MB，过长的 GIF 添加成功率会下降
 * - 微信朋友圈：GIF ≤5MB，方图 540×540 显示已足够
 *
 * 尺寸选择的经验法则：GIF 的收益随分辨率快速递减。
 * 240 见方的表情 200KB 有 256 色，1080 见方要 4MB 还是同样的色数。
 * 所以默认给"够清晰且体积友好"的尺寸，而不是盲目追高。
 */
export const PRESETS: Preset[] = [
  {
    id: 'xhs-3x4',
    platform: 'xiaohongshu',
    label: '小红书 · 竖版 3:4',
    hint: '笔记内嵌显示宽度约 540px，这个尺寸最清晰又不臃肿（≤10MB）',
    width: 540,
    height: 720,
    maxBytes: 10 * 1024 * 1024,
    fps: 20,
    duration: 3,
    transparent: false,
    allowReveal: true,
  },
  {
    id: 'xhs-1x1',
    platform: 'xiaohongshu',
    label: '小红书 · 方图 1:1',
    hint: '封面九宫格用，540×540 兼顾清晰度与体积',
    width: 540,
    height: 540,
    maxBytes: 10 * 1024 * 1024,
    fps: 20,
    duration: 3,
    transparent: false,
    allowReveal: true,
  },
  {
    id: 'xhs-chat',
    platform: 'xiaohongshu',
    label: '小红书群聊 · 300²',
    hint: '群聊与评论表情，300×300 透明底，动图能保留，体积建议压到 2MB 内',
    width: 300,
    height: 300,
    maxBytes: 2 * 1024 * 1024,
    fps: 12,
    duration: 2,
    transparent: true,
    allowReveal: false,
  },
  {
    id: 'wechat-sticker',
    platform: 'wechat',
    label: '微信表情 · 240²',
    hint: '表情开放平台投稿：透明底、≤500KB、≤3 秒、8~24 帧',
    width: 240,
    height: 240,
    maxBytes: 500 * 1024,
    fps: 8,
    duration: 3,
    transparent: true,
    allowReveal: false,
  },
  {
    id: 'wechat-moments',
    platform: 'wechat',
    label: '微信朋友圈 · 540²',
    hint: '朋友圈动图方图显示最完整，540×540 最稳（≤5MB）',
    width: 540,
    height: 540,
    maxBytes: 5 * 1024 * 1024,
    fps: 20,
    duration: 4,
    transparent: false,
    allowReveal: true,
  },
  {
    id: 'chat-320',
    platform: 'wechat',
    label: '微信聊天表情 · 320²',
    hint: '聊天窗口里最舒服的尺寸，透明底，体积通常 <1MB',
    width: 320,
    height: 320,
    maxBytes: 2 * 1024 * 1024,
    fps: 12,
    duration: 2,
    transparent: true,
    allowReveal: false,
  },
  {
    id: 'douyin-chat',
    platform: 'douyin',
    label: '抖音群聊 · 240²',
    hint: '走表情面板发送才能保留动态，单张建议 ≤5MB，2 秒内的短循环最容易过',
    width: 240,
    height: 240,
    maxBytes: 5 * 1024 * 1024,
    fps: 12,
    duration: 2,
    transparent: true,
    allowReveal: false,
  },
  {
    id: 'douyin-v',
    platform: 'douyin',
    label: '抖音竖屏 · 9:16 540×960',
    hint: '视频贴片、口播字幕、直播贴纸用。540×960 在手机全屏下依然清晰，体积只有 1080 宽的四分之一',
    width: 540,
    height: 960,
    maxBytes: 10 * 1024 * 1024,
    fps: 20,
    duration: 3,
    transparent: true,
    allowReveal: true,
  },
  {
    id: 'preview-hd',
    platform: 'custom',
    label: '高清预览 · 720²',
    hint: '本地预览与交付源文件，追求画质优先',
    width: 720,
    height: 720,
    maxBytes: 0,
    fps: 25,
    duration: 4,
    transparent: true,
    allowReveal: true,
  },
];

export function getPreset(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

/**
 * GIF 编码的帧内存预算。
 *
 * gifski-wasm 需要在 WASM 线性内存里再复制一份完整帧序列，
 * 所以实际占用 ≈ 帧数据 × 2。实测 300MB 帧数据（约 1080×1440×50 帧）
 * 能跑完，356MB 会直接让标签页卡死，因此预算保守取 256MB。
 */
export const FRAME_MEMORY_BUDGET = 256 * 1024 * 1024;

/** 序列素材（视频 / 文件夹）导入时的内存上限，比导出预算更保守 */
export const IMPORT_FRAME_BUDGET = 160 * 1024 * 1024;

/** 给定输出尺寸，估算在预算内能编多少帧 */
export function maxFramesFor(width: number, height: number): number {
  // 尺寸为 0 / 负数（载入损坏工程、画布还没初始化）时不能算出 Infinity：
  // 下游会拿它当帧上限去跑循环，直接卡死标签页。
  return Math.max(2, Math.floor(FRAME_MEMORY_BUDGET / Math.max(1, width * height * 4)));
}

/** 给定源尺寸，估算导入时最多能保留多少帧 */
export function maxImportFrames(width: number, height: number): number {
  return Math.max(2, Math.floor(IMPORT_FRAME_BUDGET / Math.max(1, width * height * 4)));
}
