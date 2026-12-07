import { create } from 'zustand';
import type { Asset, Keyframe, Layer, Scene, TransformState } from '../lib/types';
import { getPreset, PRESETS } from '../lib/presets';
import { tr } from '../lib/i18n';

let seq = 1;
export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;
}

/** ImageBitmap 无法序列化，单独存放 */
export const assetStore = new Map<string, Asset>();

const defaultTransform: TransformState = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };

function makeScene(presetId = 'xhs-3x4'): Scene {
  const p = getPreset(presetId);
  return {
    width: p.width,
    height: p.height,
    fps: p.fps,
    duration: p.duration,
    background: p.transparent
      ? { type: 'transparent', color: '#ffffff', color2: '#e8eef8', angle: 135 }
      : { type: 'linear', color: '#f7f9fd', color2: '#dbe5f5', angle: 135 },
    layers: [],
  };
}

export interface EditorState {
  scene: Scene;
  presetId: string;
  selectedLayerId: string | null;
  time: number;
  playing: boolean;
  loop: boolean;
  zoom: number;
  assetsVersion: number;
  history: Scene[];
  future: Scene[];

  setPreset: (id: string) => void;
  setScene: (patch: Partial<Scene>) => void;
  setTime: (t: number) => void;
  togglePlay: () => void;
  setPlaying: (v: boolean) => void;
  setZoom: (z: number) => void;

  addLayer: (layer: Layer, scenePatch?: Partial<Scene>) => void;
  updateLayer: (id: string, patch: Partial<Layer>) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  moveLayer: (id: string, dir: -1 | 1) => void;
  selectLayer: (id: string | null) => void;

  setBase: (id: string, patch: Partial<TransformState>) => void;
  addKeyframe: (id: string, t?: number) => void;
  removeKeyframe: (id: string, index: number) => void;
  updateKeyframe: (id: string, index: number, patch: Partial<Layer['keyframes'][number]>) => void;

  registerAsset: (asset: Asset) => void;
  bumpAssets: () => void;

  undo: () => void;
  redo: () => void;
  commit: () => void;
  reset: () => void;
}

const MAX_HISTORY = 60;

/**
 * 浅克隆一个图层。
 *
 * 不能对整段 scene 做 JSON 深拷贝：sequence 图层的 frames 是 ImageData，
 * 序列化后会变成空对象数组，撤销一次像素就全丢了；
 * 而逐帧复制 ImageData 又会让每步历史吃掉几十 MB。
 * frames 本身是不可变的（从不原地改像素），所以这里只克隆可变字段，frames 共享引用。
 */
function cloneLayer(l: Layer): Layer {
  const shared = {
    base: { ...l.base },
    keyframes: l.keyframes.map((k) => ({ ...k })),
  };
  if (l.type === 'sequence') {
    return { ...l, ...shared, delays: [...l.delays], frames: l.frames };
  }
  if (l.type === 'text') {
    return {
      ...l,
      ...shared,
      stroke: l.stroke ? { ...l.stroke } : null,
      shadow: l.shadow ? { ...l.shadow } : null,
      background: l.background ? { ...l.background } : null,
    };
  }
  return { ...l, ...shared };
}

function cloneScene(s: Scene): Scene {
  return {
    ...s,
    background: { ...s.background },
    layers: s.layers.map(cloneLayer),
  };
}

export const useEditor = create<EditorState>((set, get) => {
  const snapshot = (): Scene => cloneScene(get().scene);

  return {
    scene: makeScene('xhs-3x4'),
    presetId: 'xhs-3x4',
    selectedLayerId: null,
    time: 0,
    playing: false,
    loop: true,
    zoom: 0.42,
    assetsVersion: 0,
    history: [],
    future: [],

    setPreset: (id) => {
      const p = getPreset(id);
      const scene = get().scene;
      // 统一按比例缩放所有几何量，保持版面比例不变
      const s = Math.min(p.width / scene.width, p.height / scene.height);
      const ox = p.width / scene.width;
      const oy = p.height / scene.height;

      const scaleLayer = (l: Layer): Layer => {
        const base = {
          ...l.base,
          x: l.base.x * ox,
          y: l.base.y * oy,
        };
        const keyframes = l.keyframes.map((k) => ({
          ...k,
          x: k.x * ox,
          y: k.y * oy,
        }));

        if (l.type === 'image' || l.type === 'sequence') {
          return {
            ...l,
            base,
            keyframes,
            width: Math.round(l.width * s),
            radius: Math.round(l.radius * s),
          } as Layer;
        }
        if (l.type === 'sticker') {
          return {
            ...l,
            base,
            keyframes,
            size: Math.round(l.size * s),
          } as Layer;
        }
        if (l.type === 'shape') {
          return {
            ...l,
            base,
            keyframes,
            width: Math.round(l.width * s),
            height: Math.round(l.height * s),
            radius: Math.round(l.radius * s),
          } as Layer;
        }
        return {
          ...l,
          base,
          keyframes,
          fontSize: Math.round(l.fontSize * s * 10) / 10,
          letterSpacing: Math.round(l.letterSpacing * s * 10) / 10,
          stroke: l.stroke ? { ...l.stroke, width: Math.round(l.stroke.width * s * 10) / 10 } : null,
          shadow: l.shadow
            ? {
                ...l.shadow,
                blur: Math.round(l.shadow.blur * s * 10) / 10,
                offsetX: Math.round(l.shadow.offsetX * s * 10) / 10,
                offsetY: Math.round(l.shadow.offsetY * s * 10) / 10,
              }
            : null,
          background: l.background
            ? {
                ...l.background,
                paddingX: Math.round(l.background.paddingX * s * 10) / 10,
                paddingY: Math.round(l.background.paddingY * s * 10) / 10,
                radius: Math.round(l.background.radius * s * 10) / 10,
              }
            : null,
        } as Layer;
      };

      const background = p.transparent
        ? { ...scene.background, type: 'transparent' as const }
        : scene.background.type === 'transparent'
          ? { ...scene.background, type: 'linear' as const }
          : scene.background;

      set((st) => ({
        presetId: id,
        scene: {
          ...scene,
          width: p.width,
          height: p.height,
          fps: p.fps,
          duration: p.duration,
          background,
          layers: scene.layers.map(scaleLayer),
        },
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    setScene: (patch) => {
      set((st) => ({
        scene: { ...st.scene, ...patch },
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    setTime: (time) => set({ time }),
    togglePlay: () => set((st) => ({ playing: !st.playing })),
    setPlaying: (playing) => set({ playing }),
    setZoom: (zoom) => set({ zoom: Math.min(3, Math.max(0.05, zoom)) }),

    addLayer: (layer, scenePatch) => {
      set((st) => ({
        scene: { ...st.scene, ...scenePatch, layers: [...st.scene.layers, layer] },
        selectedLayerId: layer.id,
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    updateLayer: (id, patch) => {
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)),
        },
      }));
    },

    removeLayer: (id) => {
      set((st) => ({
        scene: { ...st.scene, layers: st.scene.layers.filter((l) => l.id !== id) },
        selectedLayerId: st.selectedLayerId === id ? null : st.selectedLayerId,
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    duplicateLayer: (id) => {
      const src = get().scene.layers.find((l) => l.id === id);
      if (!src) return;
      // 同样不能 JSON 深拷贝：序列图层的 frames 会变成空对象
      const copy: Layer = cloneLayer(src);
      copy.id = uid('layer');
      copy.name = tr('{0} 副本', (src.name));
      copy.base = { ...copy.base, x: copy.base.x + 24, y: copy.base.y + 24 };
      get().addLayer(copy);
    },

    moveLayer: (id, dir) => {
      set((st) => {
        const layers = [...st.scene.layers];
        const i = layers.findIndex((l) => l.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= layers.length) return st;
        [layers[i], layers[j]] = [layers[j], layers[i]];
        return {
          scene: { ...st.scene, layers },
          history: [...st.history, snapshot()].slice(-MAX_HISTORY),
          future: [],
        };
      });
    },

    selectLayer: (id) => set({ selectedLayerId: id }),

    setBase: (id, patch) => {
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) =>
            l.id === id ? ({ ...l, base: { ...l.base, ...patch } } as Layer) : l
          ),
        },
      }));
    },

    addKeyframe: (id, t) => {
      const time = t ?? get().time;
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) => {
            if (l.id !== id) return l;
            const resolved: Keyframe[] = l.keyframes.length
              ? l.keyframes
              : [{ ...defaultTransform, t: time, easing: 'easeInOut' as const }];
            const nearest = resolved.reduce((acc, k) =>
              Math.abs(k.t - time) < Math.abs(acc.t - time) ? k : acc
            );
            const filtered = l.keyframes.filter((k) => Math.abs(k.t - time) > 0.001);
            return {
              ...l,
              keyframes: [...filtered, { ...nearest, t: time }].sort((a, b) => a.t - b.t),
            } as Layer;
          }),
        },
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    removeKeyframe: (id, index) => {
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) =>
            l.id === id ? ({ ...l, keyframes: l.keyframes.filter((_, i) => i !== index) } as Layer) : l
          ),
        },
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    updateKeyframe: (id, index, patch) => {
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) => {
            if (l.id !== id) return l;
            const keyframes = l.keyframes.map((k, i) => (i === index ? { ...k, ...patch } : k));
            keyframes.sort((a, b) => a.t - b.t);
            return { ...l, keyframes } as Layer;
          }),
        },
      }));
    },

    registerAsset: (asset) => {
      assetStore.set(asset.id, asset);
      set((st) => ({ assetsVersion: st.assetsVersion + 1 }));
    },
    bumpAssets: () => set((st) => ({ assetsVersion: st.assetsVersion + 1 })),

    undo: () =>
      set((st) => {
        if (!st.history.length) return st;
        const prev = st.history[st.history.length - 1];
        return {
          scene: prev,
          history: st.history.slice(0, -1),
          future: [snapshot(), ...st.future].slice(0, MAX_HISTORY),
          selectedLayerId: null,
        };
      }),

    redo: () =>
      set((st) => {
        if (!st.future.length) return st;
        const next = st.future[0];
        return {
          scene: next,
          history: [...st.history, snapshot()].slice(-MAX_HISTORY),
          future: st.future.slice(1),
          selectedLayerId: null,
        };
      }),

    /**
     * 提交一次历史快照。
     *
     * 推入的是「调用时的当前状态」，所以必须在改动**之前**调用。
     * 滑块类控件要绑在 onPointerDown 而不是 onPointerUp：
     * 绑在松手时，onChange 已经把状态改掉了，历史栈顶就等于现状，
     * 用户按第一次撤销会毫无反应，要按第二次才回退——实测确认过。
     */
    commit: () =>
      set((st) => ({ history: [...st.history, snapshot()].slice(-MAX_HISTORY), future: [] })),

    reset: () =>
      set((st) => ({
        scene: makeScene(st.presetId),
        selectedLayerId: null,
        time: 0,
        history: [...st.history, cloneScene(st.scene)].slice(-MAX_HISTORY),
        future: [],
      })),
  };
});

export { PRESETS, defaultTransform };
