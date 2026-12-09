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

const DEFAULT_BG = { type: 'transparent' as const, color: '#fff', color2: '#000', angle: 0 };

/** 合法图层类型。工程文件里出现别的值（手工编辑、旧格式残留）一律丢弃 */
const LAYER_TYPES = new Set(['image', 'text', 'shape', 'sticker', 'particles']);

/**
 * 取一个有限的正数，夹到 [min, max]；0 / 负数 / NaN / 字符串一律用兜底值。
 *
 * 这些值直接喂给 `planFrameCount(duration, fps)`：脏值会变成 NaN 帧数，
 * 或者 30 亿帧这种把标签页直接卡死的数字，而且界面上看不出原因。
 * 0 视为「缺字段」而不是「合法的最小值」——旧版 v1 导出时字段缺省就是 0。
 */
function positiveIn(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** 同 positiveIn，但允许 0（角度之类的有符号量） */
function finiteIn(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** 规整单层；不是对象 / 类型不认识时返回 null（调用方丢弃它） */
function normalizeLayer(raw: unknown, duration: number): Layer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const l = raw as Record<string, unknown>;
  if (typeof l.type !== 'string' || !LAYER_TYPES.has(l.type)) return null;
  const base = l.base as Record<string, unknown> | null | undefined;
  return {
    ...(l as unknown as Layer),
    visible: l.visible !== false,
    keyframes: normalizeKeyframes(l.keyframes, duration),
    base: {
      x: finiteIn(base?.x, 0, -1e6, 1e6),
      y: finiteIn(base?.y, 0, -1e6, 1e6),
      scale: finiteIn(base?.scale, 1, 0, 1000),
      rotation: finiteIn(base?.rotation, 0, -1e6, 1e6),
      opacity: finiteIn(base?.opacity, 1, 0, 1),
    },
  };
}

export function parseProject(text: string): ProjectFile {
  let data: ProjectFile;
  try {
    data = JSON.parse(text) as ProjectFile;
  } catch {
    throw new Error(tr('工程文件不是合法的 JSON'));
  }
  // JSON.parse('null') 会成功返回 null，之后读 data.format 会抛 TypeError，
  // 界面上只会看到一个「Cannot read properties of null」而不是能看懂的提示。
  if (!data || typeof data !== 'object') throw new Error(tr('工程文件结构异常'));
  if (data.format !== 'colortrue-gif') throw new Error(tr('不是原色 GIF 工坊的工程文件'));
  if (!data.scene || typeof data.scene !== 'object' || !Array.isArray(data.scene.layers)) {
    throw new Error(tr('工程文件结构异常'));
  }

  // 兼容旧版本的缺省字段，并把脏值夹回可用范围（工程文件是外部输入）
  const raw = data.scene;
  const duration = positiveIn(raw.duration, 3, 0.1, 60);
  // 帧率上限取 60：高于它 GIF 的延时会被舍入到 0，而且帧数会瞬间过预算
  const fps = Math.round(positiveIn(raw.fps, 20, 1, 60));
  const scene: Scene = {
    ...raw,
    // 上限 4096 与素材导入的 MAX_DIM 一致，再大也只会被渲染时缩回去
    width: Math.round(positiveIn(raw.width, 540, 8, 4096)),
    height: Math.round(positiveIn(raw.height, 720, 8, 4096)),
    fps,
    duration,
    background: normalizeBackground(raw.background),
    layers: raw.layers
      // v1 里的 'gif' 图层是二进制帧，落盘时已被剔除；
      // 手工编辑过的文件里可能残留 sequence 层（没有 frames 就是空白块）或 null。
      .map((l) => normalizeLayer(l, duration))
      .filter((l): l is Layer => l !== null),
  };

  if (!PRESETS.some((p) => p.id === data.presetId)) data.presetId = PRESETS[0].id;

  return { ...data, scene };
}

/** 背景：缺字段时补默认；类型不认识时按透明处理，避免渲染出黑边 */
function normalizeBackground(raw: unknown): Scene['background'] {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_BG };
  const b = raw as Record<string, unknown>;
  const type = b.type === 'solid' || b.type === 'linear' || b.type === 'radial' ? b.type : 'transparent';
  const pick = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v : fallback);
  return {
    type,
    color: pick(b.color, DEFAULT_BG.color),
    color2: pick(b.color2, DEFAULT_BG.color2),
    angle: finiteIn(b.angle, 0, -3600, 3600),
  };
}

/**
 * 规整关键帧表：按时间升序、去重、钳到 [0, duration]。
 *
 * 内部写入路径（addKeyframe / moveKeyframe / updateKeyframe）都会保持有序，
 * 但工程文件是外部输入：编辑器手工改过、或旧版本导出时没做排序的很常见。
 * `sampleKeyframes` 假定数组已升序（它直接相邻配对插值），乱序会让动画
 * 完全错位（实测 t=1.25 应得 50 却给了 100），且没有任何报错。
 *
 * t 超出时长（旧文件把时长改短后的残留）会让帧永远播不到，时间轴也看不见，
 * 所以一并钳回去。
 */
function normalizeKeyframes(input: unknown, duration: number): Layer['keyframes'] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<number>();
  const out: Layer['keyframes'] = [];
  for (const raw of input as Array<Record<string, unknown>>) {
    if (!raw || typeof raw !== 'object') continue;
    const t = Number(raw.t);
    if (!Number.isFinite(t)) continue;
    const clamped = Math.min(Math.max(0, t), Math.max(0, duration));
    // 同一时刻两个关键帧会让插值区间跨度为 0（除零保护会把它们合并），
    // 但图层上仍会多出一条可见的帧标记；保留先到的那个。
    const key = Math.round(clamped * 1000);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...(raw as unknown as Layer['keyframes'][number]), t: clamped });
  }
  return out.sort((a, b) => a.t - b.t);
}

const LS_KEY = 'colortrue.project.v1';

/**
 * 写入本地存档。
 *
 * 返回是否成功：配额不足 / 隐私模式下 localStorage 会抛 QuotaExceededError，
 * 之前这里 catch 完就当没事发生，界面照样提示「已存到浏览器本地」，
 * 用户关掉标签页工程就没了。调用方必须根据返回值给用户一个交代。
 */
export function saveLocal(payload: ProjectFile): boolean {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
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