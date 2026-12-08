/**
 * 内置小物件库（贴纸）。
 *
 * 全部用 canvas 矢量绘制，坐标系固定为 100×100（中心在原点），
 * 渲染时按 size/100 缩放，所以放大到画布尺寸也不会糊。
 * 每件小物件只取两个颜色：主色 + 辅色，保证和品牌色统一。
 */

export type StickerGroup = '强调' | '装饰' | '标记' | '氛围' | '自然';

export interface StickerDef {
  id: string;
  name: string;
  group: StickerGroup;
  color: string;
  color2: string;
  /**
   * 这件款式的颜色是「品牌色」而不是「图形本色」。
   *
   * 默认主色 #1c4ed8 是站点品牌蓝，14 件款式的默认色都是它——这些款式
   * 换了主色之后应该跟着变（右栏预览也要跟着变），否则预览和画布对不上。
   * 而云朵的淡蓝、爱心的玫红、叶子的绿是图形本色，用户换主色时不该被改。
   * 省略时按「本色」处理：预览里显示款式自己的默认配色。
   */
  tint?: boolean;
  draw: (ctx: CanvasRenderingContext2D, c: string, c2: string) => void;
}

/** 站点品牌蓝：用它做默认色的款式，视为可被用户主色替换 */
const BRAND = '#1c4ed8';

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

/** 四角星（闪光）。比星芒更细长，适合成组做点缀 */
function sparklePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, thin = 0.16): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * thin, cy - r * thin, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * thin, cy + r * thin, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * thin, cy + r * thin, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * thin, cy - r * thin, cx, cy - r);
  ctx.closePath();
}

/**
 * 一朵云：三个圆 + 底部圆角矩形，全部同向绘制，
 * nonzero 填充规则下自然并成一个轮廓。
 *
 * 圆的摆位刻意做成左右对称（-0.5 / 0.08 / 0.55 改成对称分布），
 * 否则「对称双云」两朵会一大一小，夹在人像两侧时很显眼。
 */
function cloudPath(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const hw = w / 2;
  ctx.beginPath();
  ctx.arc(-hw * 0.52, h * 0.1, hw * 0.42, 0, TAU);
  ctx.arc(0, -h * 0.14, hw * 0.56, 0, TAU);
  ctx.arc(hw * 0.52, h * 0.1, hw * 0.42, 0, TAU);
  ctx.roundRect(-hw, h * 0.1, w, h * 0.42, h * 0.21);
}

export const STICKERS: StickerDef[] = [
  {
    id: 'sparkle',
    name: '星芒',
    group: '强调',
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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
    color: BRAND,
    tint: true,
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

  /* ================= 自然 ================= */

  {
    id: 'cloud',
    name: '云朵',
    group: '自然',
    // 默认用中等饱和度的蓝：纯白云在白画布上看不见
    color: '#6fa3f0',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      cloudPath(ctx, 86, 62);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.75;
      circle(ctx, -10, -12, 10);
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'cloud-pair',
    name: '对称双云',
    group: '自然',
    color: '#6fa3f0',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      // 中间留空，专门用来夹在人像或文字两侧
      const one = (cx: number) => {
        ctx.save();
        ctx.translate(cx, 0);
        ctx.fillStyle = c;
        cloudPath(ctx, 38, 28);
        ctx.fill();
        ctx.fillStyle = c2;
        ctx.globalAlpha = 0.75;
        circle(ctx, -4, -5, 4.5);
        ctx.globalAlpha = 1;
        ctx.restore();
      };
      one(-31);
      one(31);
    },
  },
  {
    id: 'cloud-rain',
    name: '雨云',
    group: '自然',
    color: '#6fa3f0',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.save();
      ctx.translate(0, -16);
      cloudPath(ctx, 86, 56);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.75;
      circle(ctx, -10, -10, 9);
      ctx.globalAlpha = 1;
      ctx.restore();
      // 雨丝：斜向短线，比水滴更像「下雨」
      ctx.strokeStyle = c;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      const drops: [number, number][] = [
        [-26, 20],
        [-6, 26],
        [14, 20],
        [-16, 38],
        [4, 40],
      ];
      for (const [x, y] of drops) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 5, y + 10);
        ctx.stroke();
      }
    },
  },
  {
    id: 'moon',
    name: '月亮',
    group: '自然',
    color: '#f2b01e',
    color2: '#ffe7a3',
    draw: (ctx, c, c2) => {
      // 月牙 = 外圆(0,0,r42) 减去 内圆(18,0,r36)。
      // 两圆交点解出来是 (22, ±35.78)，角度换算后用两段弧首尾相接。
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, 42, -1.019, 1.019, true);
      ctx.arc(18, 0, 36, 1.459, -1.459, false);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      sparklePath(ctx, 27, -24, 12);
      ctx.fill();
      circle(ctx, 37, 6, 4);
    },
  },
  {
    id: 'sun',
    name: '太阳',
    group: '自然',
    color: '#f2b01e',
    color2: '#ffe7a3',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 31, Math.sin(a) * 31);
        ctx.lineTo(Math.cos(a) * 46, Math.sin(a) * 46);
        ctx.stroke();
      }
      ctx.fillStyle = c;
      circle(ctx, 0, 0, 24);
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.6;
      circle(ctx, -7, -8, 9);
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'snow',
    name: '雪花',
    group: '自然',
    color: '#6fa3f0',
    color2: '#c5dcfb',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * TAU);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -46);
        ctx.moveTo(0, -26);
        ctx.lineTo(9, -36);
        ctx.moveTo(0, -26);
        ctx.lineTo(-9, -36);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = c2;
      circle(ctx, 0, 0, 9);
    },
  },
  {
    id: 'rain',
    name: '雨滴',
    group: '自然',
    color: '#6fa3f0',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      const drop = (x: number, y: number, s: number) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(x, y - 16 * s);
        ctx.bezierCurveTo(x + 13 * s, y - 2 * s, x + 11 * s, y + 13 * s, x, y + 13 * s);
        ctx.bezierCurveTo(x - 11 * s, y + 13 * s, x - 13 * s, y - 2 * s, x, y - 16 * s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c2;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.ellipse(x - 4 * s, y + 2 * s, 2.6 * s, 5 * s, 0.3, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      };
      drop(-22, -14, 1);
      drop(16, -6, 1.15);
      drop(-6, 28, 0.85);
    },
  },
  {
    id: 'leaf',
    name: '叶子',
    group: '自然',
    color: '#1c9e6b',
    color2: '#a8e0c4',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-40, 30);
      ctx.bezierCurveTo(-36, -24, 4, -44, 42, -34);
      ctx.bezierCurveTo(44, 6, 20, 40, -40, 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, 26);
      ctx.quadraticCurveTo(0, 4, 34, -28);
      ctx.stroke();
    },
  },

  /* ================= 氛围（新增） ================= */

  {
    id: 'sparkles',
    name: '闪光群',
    group: '氛围',
    color: '#f2b01e',
    color2: '#ffe7a3',
    draw: (ctx, c, c2) => {
      // 大小错落排布，模仿 ✨ 的视觉
      ctx.fillStyle = c;
      sparklePath(ctx, -14, -10, 34);
      ctx.fill();
      ctx.fillStyle = c2;
      sparklePath(ctx, 28, 22, 18);
      ctx.fill();
      ctx.fillStyle = c;
      sparklePath(ctx, 30, -30, 11);
      ctx.fill();
      ctx.fillStyle = c2;
      sparklePath(ctx, -34, 30, 9);
      ctx.fill();
    },
  },
  {
    id: 'bubbles',
    name: '泡泡',
    group: '氛围',
    color: '#6fa3f0',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      const b: [number, number, number][] = [
        [-18, 12, 26],
        [22, -20, 17],
        [27, 27, 11],
        [-33, -28, 9],
      ];
      for (const [x, y, r] of b) {
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = c;
        circle(ctx, x, y, r);
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = c;
        ctx.lineWidth = Math.max(2.5, r * 0.16);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = c2;
        circle(ctx, x - r * 0.34, y - r * 0.34, Math.max(2, r * 0.2));
      }
    },
  },
  {
    id: 'planet',
    name: '星球',
    group: '氛围',
    color: '#8f6fe0',
    color2: '#f2b01e',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c2;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      // 先画后半环，再画球体盖住它，最后补前半环 —— 否则环会整个浮在球面上
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 15, -0.32, Math.PI, TAU);
      ctx.stroke();
      ctx.fillStyle = c;
      circle(ctx, 0, 0, 30);
      ctx.beginPath();
      ctx.ellipse(0, 0, 48, 15, -0.32, 0, Math.PI);
      ctx.stroke();
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.5;
      circle(ctx, -9, -10, 7);
      ctx.globalAlpha = 1;
    },
  },

  /* ================= 装饰（新增） ================= */

  {
    id: 'ribbon',
    name: '蝴蝶结',
    group: '装饰',
    color: '#e0455e',
    color2: '#ffb3bd',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      // 飘带
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.lineTo(-24, 42);
      ctx.lineTo(-12, 37);
      ctx.lineTo(-4, 44);
      ctx.lineTo(4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, 4);
      ctx.lineTo(24, 42);
      ctx.lineTo(12, 37);
      ctx.lineTo(4, 44);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      // 左右翼
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 3, 0);
        ctx.bezierCurveTo(s * 16, -30, s * 47, -34, s * 47, -6);
        ctx.bezierCurveTo(s * 47, 26, s * 16, 28, s * 3, 0);
        ctx.closePath();
        ctx.fill();
      }
      // 中心结
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.roundRect(-9, -11, 18, 22, 6);
      ctx.fill();
    },
  },
  {
    id: 'crown',
    name: '皇冠',
    group: '强调',
    color: '#f2b01e',
    color2: '#fff2c9',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-44, 28);
      ctx.lineTo(-44, -18);
      ctx.lineTo(-24, 4);
      ctx.lineTo(0, -34);
      ctx.lineTo(24, 4);
      ctx.lineTo(44, -18);
      ctx.lineTo(44, 28);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-47, 24, 94, 15, 5);
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, 0, -34, 7);
      circle(ctx, -44, -18, 5.5);
      circle(ctx, 44, -18, 5.5);
      ctx.globalAlpha = 0.8;
      circle(ctx, 0, 10, 6);
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'halo',
    name: '光环',
    group: '装饰',
    color: '#f2b01e',
    color2: '#fff2c9',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 15, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 15, 0, 0.5, Math.PI - 0.5);
      ctx.stroke();
    },
  },
  {
    id: 'tape',
    name: '胶带',
    group: '装饰',
    color: '#f2b01e',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      const steps = 6;
      const h = 36;
      const stepH = h / steps;
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(-46, -18);
      ctx.lineTo(46, -18);
      // 右侧撕口向下
      for (let i = 0; i < steps; i++) {
        ctx.lineTo(41, -18 + stepH * (i + 0.5));
        ctx.lineTo(46, -18 + stepH * (i + 1));
      }
      ctx.lineTo(-46, 18);
      // 左侧撕口向上
      for (let i = steps - 1; i >= 0; i--) {
        ctx.lineTo(-41, -18 + stepH * (i + 0.5));
        ctx.lineTo(-46, -18 + stepH * i);
      }
      ctx.closePath();
      ctx.fill();
      // 斜纹
      ctx.strokeStyle = c2;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 20 - 8, 18);
        ctx.lineTo(i * 20 + 8, -18);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  },
  {
    id: 'frame-circle',
    name: '圆形相框',
    group: '装饰',
    color: BRAND,
    tint: true,
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 41, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 3;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = c;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        circle(ctx, Math.cos(a) * 41, Math.sin(a) * 41, 5.5);
      }
    },
  },
  {
    id: 'fire',
    name: '火焰',
    group: '强调',
    color: '#e0455e',
    color2: '#f2b01e',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.bezierCurveTo(30, -18, 40, 6, 30, 28);
      ctx.bezierCurveTo(22, 44, -22, 44, -30, 28);
      ctx.bezierCurveTo(-38, 8, -22, -4, -16, -22);
      ctx.bezierCurveTo(-10, -12, -4, -10, 0, -48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.bezierCurveTo(14, 8, 18, 22, 12, 32);
      ctx.bezierCurveTo(6, 40, -6, 40, -12, 32);
      ctx.bezierCurveTo(-18, 22, -10, 8, 0, -8);
      ctx.closePath();
      ctx.fill();
    },
  },

  /* ================= 标记（新增） ================= */

  {
    id: 'music',
    name: '音符',
    group: '标记',
    color: BRAND,
    tint: true,
    color2: '#8fb4f0',
    draw: (ctx, c, c2) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, 26);
      ctx.lineTo(-16, -32);
      ctx.lineTo(26, -42);
      ctx.lineTo(26, 16);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(-26, 28, 15, 12, -0.35, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(16, 18, 15, 12, -0.35, 0, TAU);
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, 40, -34, 6);
    },
  },
  {
    id: 'pin',
    name: '定位标记',
    group: '标记',
    color: '#e0455e',
    color2: '#ffffff',
    draw: (ctx, c, c2) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, 48);
      ctx.bezierCurveTo(-8, 30, -34, 14, -34, -10);
      ctx.bezierCurveTo(-34, -30, -19, -46, 0, -46);
      ctx.bezierCurveTo(19, -46, 34, -30, 34, -10);
      ctx.bezierCurveTo(34, 14, 8, 30, 0, 48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, 0, -10, 13);
    },
  },

  /* ================= 情绪 ================= */

  {
    id: 'blush',
    name: '害羞斜线',
    group: '氛围',
    color: '#f47b96',
    color2: '#ffb9c9',
    draw: (ctx, c, c2) => {
      // 漫画里表示害羞的两颊斜线：左右镜像，中间留空给脸
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      const cheek = (cx: number, s: number) => {
        for (let i = 0; i < 3; i++) {
          const x = cx + (i - 1) * 12;
          // 中间那道最长，两侧收短，贴着脸颊的弧度
          const h = i === 1 ? 18 : 13;
          ctx.strokeStyle = i === 1 ? c : c2;
          ctx.beginPath();
          // 上端靠内、下端靠外：镜像后两颊对称
          ctx.moveTo(x + 6 * s, -h);
          ctx.quadraticCurveTo(x + 1 * s, 0, x - 6 * s, h);
          ctx.stroke();
        }
      };
      cheek(-29, 1);
      cheek(29, -1);
    },
  },
  {
    id: 'blush-oval',
    name: '腮红',
    group: '氛围',
    color: '#f47b96',
    color2: '#ffd3dc',
    draw: (ctx, c, c2) => {
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 28, 0);
        // 柔和的椭圆底色
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = c2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 19, 13, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        // 叠三道斜线，和「害羞斜线」是同一套语言
        ctx.strokeStyle = c;
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 9 + 4 * s, -7);
          ctx.lineTo(i * 9 - 4 * s, 7);
          ctx.stroke();
        }
        ctx.restore();
      }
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

/** 生成选择面板用的缩略图 dataURL。传了颜色就按这个双色画，否则用款式自带的默认色 */
export function stickerThumb(id: string, size = 56, color?: string, color2?: string): string {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const def = getSticker(id);
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 100, size / 100);
  def.draw(ctx, color ?? def.color, color2 ?? def.color2);
  return c.toDataURL('image/png');
}

export const STICKER_GROUPS: StickerGroup[] = ['强调', '装饰', '标记', '氛围', '自然'];
