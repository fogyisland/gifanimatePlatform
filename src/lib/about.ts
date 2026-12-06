/**
 * 项目与作者信息。
 *
 * 「关于」面板里的全部内容都从这里取，改这一个文件就能改完整套对外介绍，
 * 不需要翻组件。留空的字段不会渲染，不会出现「邮箱：」后面一片空白的尴尬。
 */

export const PROJECT = {
  name: '原色 GIF 工坊',
  code: 'ColorTrue',
  version: '0.1.0',
  tagline: '高保真 GIF 动画构建与平台规范导出',
  summary:
    '在浏览器里用图层、关键帧和时间轴组装动效，导出环节自动对齐小红书、微信、抖音的尺寸与体积规范，' +
    '并以逐像素色差报告作为验收依据。图像处理全程在本地完成，素材不出浏览器。',
  repo: 'https://github.com/fogyisland/gifanimatePlatform',
  /** 留空则显示仓库地址本身 */
  repoLabel: 'github.com/fogyisland/gifanimatePlatform',
  license: '',
} as const;

export const AUTHOR: {
  name: string;
  email: string;
  github: string;
  /** 留空则不显示 */
  homepage: string;
} = {
  name: '徐鹏',
  email: '10853913@qq.com',
  github: 'https://github.com/fogyisland',
  homepage: '',
};

export const HIGHLIGHTS = [
  { value: 'ΔE < 1.0', caption: '实测平均色差，低于人眼可辨阈值' },
  { value: '8 类预设', caption: '小红书、微信、抖音、通用场景' },
  { value: '0 上传', caption: '全部运算在浏览器本地完成' },
];

export const CAPABILITIES = [
  '图层、关键帧与时间轴，支持文字、形状、图片、矢量小物件与序列素材',
  'GIF / 视频 / 图片文件夹统一导入为序列图层，可继续叠加与打关键帧',
  '跨帧共享调色板配合时序抖动，消除 GIF 播放时的颜色闪烁与色带',
  '体积上限二分求解，导出即合规；自研解码器回读像素做 CIEDE2000 质检',
];

export const STACK = [
  'React 19',
  'TypeScript',
  'Vite',
  'zustand',
  'gifski-wasm',
  'gifenc',
  'Node.js',
];