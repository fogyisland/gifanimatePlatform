import { assetStore, uid } from '../store/editor';
import type { Asset } from './types';
import { tr } from './i18n';

const MAX_DIM = 4096;

export async function loadImageAsset(file: File): Promise<Asset> {
  const bytes = file.size;
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });

  // 超大图等比缩到安全尺寸
  let final = bitmap;
  let w = bitmap.width;
  let h = bitmap.height;
  if (Math.max(w, h) > MAX_DIM) {
    const s = MAX_DIM / Math.max(w, h);
    w = Math.round(w * s);
    h = Math.round(h * s);
    final = await createImageBitmap(bitmap, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  }

  const asset: Asset = {
    id: uid('asset'),
    name: file.name.replace(/\.[^.]+$/, ''),
    width: w,
    height: h,
    bitmap: final,
    bytes,
    type: file.type || 'image/*',
  };
  return asset;
}

export async function loadAssetFromDataUrl(dataUrl: string, name = tr('粘贴图片')): Promise<Asset> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const file = new File([blob], `${name}.png`, { type: blob.type });
  return loadImageAsset(file);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** 把 IDB 里的场景引用解析出素材（仅用于演示，不做持久化） */
export function assetMap(): Map<string, Asset> {
  return assetStore;
}