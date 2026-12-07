import type { Layer, Scene } from './types';
import { PRESETS } from './presets';
import { tr } from './i18n';

export interface ProjectFile {
  format: 'colortrue-gif';
  version: 1 | 2;
  name: string;
  presetId: string;
  scene: Scene;
  savedAt: string;
  /** v2：本次导出时因无法序列化而被剔除的图层名 */
  droppedLayers?: string[];
}

/** 序列图层带 ImageData，无法 JSON 序列化，导出时剔除并提示 */
export function isSerializable(scene: Scene): boolean {
  return !scene.layers.some((l) => l.type === 'sequence');
}

export function serializeProject(name: string, presetId: string, scene: Scene): string {
  const dropped = scene.layers.filter((l) => l.type === 'sequence');
  const clean: Scene = {
    ...scene,
    layers: scene.layers.filter((l) => l.type !== 'sequence'),
  };
  const data: ProjectFile = {
    format: 'colortrue-gif',
    version: 2,
    name,
    presetId,
    scene: clean,
    savedAt: new Date().toISOString(),
    droppedLayers: dropped.map((l) => l.name),
  };
  return JSON.stringify(data, null, 2);
}

export function parseProject(text: string): ProjectFile {
  const data = JSON.parse(text) as ProjectFile;
  if (data.format !== 'colortrue-gif') throw new Error(tr('不是原色 GIF 工坊的工程文件'));
  if (!data.scene || !Array.isArray(data.scene.layers)) throw new Error(tr('工程文件结构异常'));

  // 兼容旧版本的缺省字段
  const scene: Scene = {
    ...data.scene,
    width: Math.max(8, data.scene.width || 540),
    height: Math.max(8, data.scene.height || 720),
    fps: data.scene.fps || 20,
    duration: data.scene.duration || 3,
    background: data.scene.background || { type: 'transparent', color: '#fff', color2: '#000', angle: 0 },
    layers: data.scene.layers
      // v1 里的 'gif' 图层是二进制帧，落盘时已被剔除；
      // 若残留（手工编辑过的文件），丢弃而不是渲染为空白块。
      .filter((l) => l.type !== 'sequence')
      .map((l) => ({
        ...l,
        visible: l.visible !== false,
        keyframes: Array.isArray(l.keyframes) ? l.keyframes : [],
        base: l.base || { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
      })) as Layer[],
  };

  if (!PRESETS.some((p) => p.id === data.presetId)) data.presetId = PRESETS[0].id;

  return { ...data, scene };
}

const LS_KEY = 'colortrue.project.v1';

export function saveLocal(payload: ProjectFile): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(payload));
  } catch {
    /* 配额不足时静默失败 */
  }
}

export function loadLocal(): ProjectFile | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    return parseProject(raw);
  } catch {
    return null;
  }
}

export function clearLocal(): void {
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* 忽略 */
  }
}