import type { ShapeLayer, StickerLayer, TextLayer } from '../lib/types';
import { getSticker, STICKERS } from '../lib/stickers';
import { uid } from '../store/editor';
import { tr } from './i18n';

/**
 * 新建图层的默认值。
 *
 * 从 LeftPanel 抽出来，是因为空画布的引导按钮也要「加文字 / 加小物件」，
 * 两处各写一份的话，默认字号、默认尺寸迟早会不一致。
 * 这里的尺寸都按画布宽度取比例，所以切换预设后新加的图层会自动适配。
 */

export function makeTextLayer(sceneWidth: number): TextLayer {
  return {
    id: uid('layer'),
    name: tr('文字'),
    type: 'text',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    text: tr('双击编辑文字'),
    fontFamily: "'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: Math.round(sceneWidth * 0.075),
    fontWeight: 700,
    color: '#0f1b2d',
    align: 'center',
    lineHeight: 1.3,
    letterSpacing: 0,
    typewriter: 0,
    stroke: null,
    shadow: null,
    background: null,
  };
}

export function makeShapeLayer(
  sceneWidth: number,
  shape: 'rect' | 'ellipse' | 'triangle'
): ShapeLayer {
  return {
    id: uid('layer'),
    name: shape === 'rect' ? tr('矩形') : shape === 'ellipse' ? tr('圆形') : tr('三角形'),
    type: 'shape',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    shape,
    width: Math.round(sceneWidth * 0.22),
    height: Math.round(sceneWidth * 0.22),
    fill: '#1c4ed8',
    radius: 12,
  };
}

export function makeStickerLayer(sceneWidth: number, stickerId: string): StickerLayer | null {
  const def = getSticker(stickerId);
  if (!def) return null;
  return {
    id: uid('layer'),
    name: def.name,
    type: 'sticker',
    visible: true,
    keyframes: [],
    base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
    stickerId: def.id,
    size: Math.round(sceneWidth * 0.2),
    color: def.color,
    color2: def.color2,
  };
}

/** 空画布引导按钮默认加的小物件：星芒，最容易被认出来 */
export const DEFAULT_STICKER_ID = STICKERS[0].id;
