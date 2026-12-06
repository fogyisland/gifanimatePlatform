/**
 * 内置小物件库（贴纸）。
 *
 * 全部用 canvas 矢量绘制，坐标系固定为 100×100（中心在原点），
 * 渲染时按 size/100 缩放，所以放大到画布尺寸也不会糊。
 * 每件小物件只取两个颜色：主色 + 辅色，保证和品牌色统一。
 */

export type StickerGroup = '强调' | '装饰' | '标记' | '氛围';

export interface StickerDef {
  id: string;
  name: string;
  group: StickerGroup;
  color: string;
  color2: string;
  draw: (ctx: CanvasRenderingContext2D, c: string, c2: string) => void;
}

const TAU = Math.PI * 2;

function starPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outer: number,
  inner: number,
  rot = -Math.PI / 2
): void {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / spikes;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export const STICKERS: StickerDef[] = [
  {
    id: 'sparkle',
    name: '星芒',
    group: '强调',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.quadraticCurveTo(7, -7, 48, 0);
      ctx.quadraticCurveTo(7, 7, 0, 48);
      ctx.quadraticCurveTo(-7, 7, -48, 0);
      ctx.quadraticCurveTo(-7, -7, 0, -48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, 30, -32, 7);
    },
  },
  {
    id: 'star',
    name: '五角星',
    group: '强调',
    color: '#f2b01e',
    color2: '#fff2c9',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      starPath(ctx, 0, 0, 5, 47, 19);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.65;
      starPath(ctx, -12, -14, 5, 11, 4.5);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'heart',
    name: '爱心',
    group: '强调',
    color: '#e0455e',
    color2: '#ffb3bd',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, 40);
      ctx.bezierCurveTo(-56, 4, -44, -44, -18, -44);
      ctx.bezierCurveTo(-6, -44, 0, -34, 0, -26);
      ctx.bezierCurveTo(0, -34, 6, -44, 18, -44);
      ctx.bezierCurveTo(44, -44, 56, 4, 0, 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(-22, -20, 9, 12, -0.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'bubble',
    name: '对话气泡',
    group: '装饰',
    color: '#1c4ed8',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(-48, -40, 96, 62, 18);
      ctx.moveTo(-14, 22);
      ctx.lineTo(-4, 44);
      ctx.lineTo(10, 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, -24, -9, 6);
      circle(ctx, 0, -9, 6);
      circle(ctx, 24, -9, 6);
    },
  },
  {
    id: 'arrow',
    name: '指示箭头',
    group: '标记',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-44, 26);
      ctx.bezierCurveTo(-14, 26, -6, -6, 22, -18);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(38, -24);
      ctx.lineTo(12, -30);
      ctx.lineTo(20, -4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, -44, 26, 7);
    },
  },
  {
    id: 'bolt',
    name: '闪电',
    group: '强调',
    color: '#f2b01e',
    color2: '#ffe7a3',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(8, -48);
      ctx.lineTo(-30, 8);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-12, 48);
      ctx.lineTo(30, -12);
      ctx.lineTo(4, -12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(-4, 6);
      ctx.lineTo(-14, 22);
      ctx.lineTo(-2, 22);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'check',
    name: '对勾徽章',
    group: '标记',
    color: '#1c9e6b',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      circle(ctx, 0, 0, 46);
      ctx.strokeStyle = c2;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-20, 2);
      ctx.lineTo(-5, 18);
      ctx.lineTo(22, -16);
      ctx.stroke();
    },
  },
  {
    id: 'ring',
    name: '同心圆环',
    group: '装饰',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0.6, TAU - 0.6);
      ctx.stroke();
    },
  },
  {
    id: 'dots',
    name: '三点',
    group: '氛围',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c2;
      circle(ctx, -32, 0, 11);
      ctx.fillStyle = c;
      circle(ctx, 0, 0, 16);
      ctx.fillStyle = c2;
      circle(ctx, 32, 0, 11);
    },
  },
  {
    id: 'wave',
    name: '波浪线',
    group: '装饰',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-44, 8);
      ctx.bezierCurveTo(-29, -26, -14, -26, 0, 6);
      ctx.bezierCurveTo(14, 38, 29, 34, 44, -4);
      ctx.stroke();
      ctx.fillStyle = c2;
      circle(ctx, 44, -4, 7);
    },
  },
  {
    id: 'burst',
    name: '放射线',
    group: '氛围',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const long = i % 2 === 0;
        ctx.lineWidth = long ? 6 : 3.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 22, Math.sin(a) * 22);
        ctx.lineTo(Math.cos(a) * (long ? 48 : 36), Math.sin(a) * (long ? 48 : 36));
        ctx.stroke();
      }
      ctx.fillStyle = c2;
      circle(ctx, 0, 0, 13);
    },
  },
  {
    id: 'confetti',
    name: '礼花',
    group: '氛围',
    color: '#1c4ed8',
    color2: '#f2b01e',
    draw: (ctx, c, c2) => {
      const bits: [number, number, number, number, string][] = [
        [-34, -22, 16, 8, c],
        [-8, -38, 12, 6, c2],
        [22, -26, 14, 7, c],
        [36, 6, 11, 11, c2],
        [10, 26, 16, 8, c],
        [-20, 30, 13, 7, c2],
        [-40, 10, 10, 5, c2],
        [40, 36, 8, 8, c],
      ];
      for (const [x, y, w, h, color] of bits) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((x + y) * 0.06);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) / 3);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'tag',
    name: '标签',
    group: '标记',
    color: '#1c4ed8',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-46, -28);
      ctx.lineTo(20, -28);
      ctx.lineTo(46, 0);
      ctx.lineTo(20, 28);
      ctx.lineTo(-46, 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, -32, 0, 6);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.roundRect(-18, -6, 34, 12, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'clock',
    name: '时钟',
    group: '标记',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -24);
      ctx.moveTo(0, 0);
      ctx.lineTo(17, 11);
      ctx.stroke();
    },
  },
  {
    id: 'plus',
    name: '加号徽章',
    group: '标记',
    color: '#1c4ed8',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      circle(ctx, 0, 0, 45);
      ctx.strokeStyle = c2;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.moveTo(0, -20);
      ctx.lineTo(0, 20);
      ctx.stroke();
    },
  },
  {
    id: 'flower',
    name: '花瓣',
    group: '装饰',
    color: '#e0455e',
    color2: '#f2b01e',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, -27, 15, 23, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = c2;
      circle(ctx, 0, 0, 13);
    },
  },
  {
    id: 'underline',
    name: '强调下划线',
    group: '装饰',
    color: '#f2b01e',
    color2: '#1c4ed8',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-46, -4);
      ctx.bezierCurveTo(-16, -16, 14, 10, 46, -2);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-38, 16);
      ctx.bezierCurveTo(-10, 8, 16, 24, 38, 14);
      ctx.stroke();
    },
  },
  {
    id: 'corner',
    name: '取景角框',
    group: '装饰',
    color: '#1c4ed8',
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.lineCap = 'round';
      const corners: [number, number, number, number][] = [
        [-44, -44, 1, 1],
        [44, -44, -1, 1],
        [-44, 44, 1, -1],
        [44, 44, -1, -1],
      ];
      ctx.strokeStyle = c;
      ctx.lineWidth = 7;
      for (const [x, y, sx, sy] of corners) {
        ctx.beginPath();
        ctx.moveTo(x, y + sy * 22);
        ctx.lineTo(x, y);
        ctx.lineTo(x + sx * 22, y);
        ctx.stroke();
      }
      ctx.strokeStyle = c2;
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.roundRect(-26, -26, 52, 52, 6);
      ctx.stroke();
      ctx.setLineDash([]);
    },
  },
];

const BY_ID = new Map(STICKERS.map((s) => [s.id, s]));

export function getSticker(id: string): StickerDef {
  return BY_ID.get(id) ?? STICKERS[0];
}

/** 在 100×100 的本地坐标里绘制指定小物件 */
export function drawSticker(
  ctx: CanvasRenderingContext2D,
  id: string,
  color: string,
  color2: string
): void {
  getSticker(id).draw(ctx, color, color2);
}

/** 生成选择面板用的缩略图 dataURL */
export function stickerThumb(id: string, size = 56): string {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const def = getSticker(id);
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 100, size / 100);
  def.draw(ctx, def.color, def.color2);
  return c.toDataURL('image/png');
}

export const STICKER_GROUPS: StickerGroup[] = ['强调', '装饰', '标记', '氛围'];
