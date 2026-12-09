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

/** 播放头时间必须落在 [0, duration]：改时长、载入工程、跳帧都走这一条 */
function clampTime(time: number, duration: number): number {
  if (!(duration > 0)) return 0;
  return Math.min(duration, Math.max(0, time));
}

/**
 * 「本次连续交互是否已经提交过历史」的标记。
 *
 * 用模块级变量而不是组件 state：拖滑块、打字、拖图层这些交互横跨多个组件，
 * 标记必须全树共享，挂在某个组件的 ref 上会各自为政。
 *
 * 用捕获阶段的全局监听来重置，而不是给每个控件挂事件：按下或焦点进入任何
 * 控件都算「一次新交互开始」，这样不会有组件漏掉。
 * 注意不能监听 keydown —— 那样每敲一个字都会重置，打字又会退化成一条一字。
 */
let interactionCommitted = false;
/** 最近一次按下的元素：用来识别「按下后浏览器把焦点交给同一个元素」 */
let lastPressTarget: EventTarget | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastPressTarget = e.target;
      interactionCommitted = false;
    },
    true
  );
  window.addEventListener(
    'focusin',
    (e) => {
      // 滑块在 mousedown 时会**先改值、再交焦点**：值改完已经 touch() 过一次，
      // 紧接着的 focusin 如果又重置标记，拖动就会多推一条历史（实测：拖一次帧率
      // 滑块要按两次撤销才回到拖动前）。所以焦点落在刚按下的那个元素上时，
      // 仍算同一次交互，不重置。
      const t = lastPressTarget as Node | null;
      if (t && (t === e.target || t.contains?.(e.target as Node))) return;
      interactionCommitted = false;
    },
    true
  );
  const clearPress = () => {
    lastPressTarget = null;
  };
  window.addEventListener('pointerup', clearPress, true);
  window.addEventListener('pointercancel', clearPress, true);
}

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
  /** 连续控件（滑块、取色器）用：只改场景，不推历史。历史由调用方在改动前提交。 */
  setSceneSilent: (patch: Partial<Scene>) => void;
  setTime: (t: number) => void;
  togglePlay: () => void;
  setPlaying: (v: boolean) => void;
  setZoom: (z: number) => void;

  addLayer: (layer: Layer, scenePatch?: Partial<Scene>) => void;
  updateLayer: (id: string, patch: Partial<Layer>) => void;
  /**
   * 整体替换场景（套模板）：只推一条历史。
   * 之前套一次「三点信息卡」要推 2+N 条（换预设 + 清空 + 14 个图层），
   * 用户觉得不合适得按 16 次撤销才能回到原场景。
   */
  replaceScene: (scene: Scene, presetId?: string) => void;
  /**
   * 载入另一个工程（打开 / 恢复）：替换场景并**清空撤销栈**。
   * 不清的话，载入后按撤销会跳回上一个工程的内容，完全莫名其妙。
   */
  loadScene: (scene: Scene, presetId: string) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  moveLayer: (id: string, dir: -1 | 1) => void;
  selectLayer: (id: string | null) => void;

  setBase: (id: string, patch: Partial<TransformState>) => void;
  /**
   * 微调图层变换：没有关键帧时写 base，有则写最近的关键帧。
   *
   * 渲染只认 `resolveTransform` 的结果，而它在有关键帧时**完全忽略 base**，
   * 所以拖动必须走这里——直接调 setBase 的话，加了动画的图层就再也拖不动了。
   */
  nudgeLayer: (id: string, patch: Partial<TransformState>) => void;
  addKeyframe: (id: string, t?: number) => void;
  removeKeyframe: (id: string, index: number) => void;
  updateKeyframe: (id: string, index: number, patch: Partial<Layer['keyframes'][number]>) => void;
  /** 拖动关键帧改时间：按原下标定位，返回改动后的新下标 */
  moveKeyframe: (id: string, index: number, t: number) => number;

  registerAsset: (asset: Asset) => void;
  bumpAssets: () => void;

  undo: () => void;
  redo: () => void;
  /**
   * 推一条历史。用于**离散动作**（按钮点击、切换开关、套用预设）。
   * 必须在改动**之前**调用。
   */
  commit: () => void;
  /** 手动重置「本次交互已提交」标记。全局监听已自动处理，一般用不到 */
  beginInteraction: () => void;
  /**
   * 用于**连续交互**（拖滑块、拖取色器、打字、拖图层）：本次交互的第一次改动
   * 推一条历史，之后同一次交互内的调用不再推。
   *
   * 不能拿它替代 commit()：键盘激活按钮（Enter/空格）不会触发 pointerdown /
   * focusin，标记可能还是上一次留下的 true，历史就被静默丢掉了。
   */
  touch: () => void;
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
        if (l.type === 'particles') {
          // 发射区域和颗粒大小都跟着画布缩放，密度（数量）保持不变
          return {
            ...l,
            base,
            keyframes,
            width: Math.round(l.width * s),
            height: Math.round(l.height * s),
            size: Math.max(1, Math.round(l.size * s * 10) / 10),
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
        // 存 getPreset 归一化后的 id：传进来的 id 可能不存在（旧工程、手工改过的存档），
        // 存原值会让下拉框显示空白，而几何其实已经回退成第一个预设。
        presetId: p.id,
        scene: {
          ...scene,
          width: p.width,
          height: p.height,
          fps: p.fps,
          duration: p.duration,
          background,
          layers: scene.layers.map(scaleLayer),
        },
        time: clampTime(st.time, p.duration),
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      }));
    },

    setScene: (patch) => {
      set((st) => {
        const scene = { ...st.scene, ...patch };
        return {
          scene,
          // 时长调短后播放头可能落在末尾之外（界面上会显示 2.90s / 1.00s，
          // 时间轴播放头跑到轨道外面）。改时长时把时间一起收回区间内。
          time: clampTime(st.time, scene.duration),
          history: [...st.history, snapshot()].slice(-MAX_HISTORY),
          future: [],
        };
      });
    },

    setSceneSilent: (patch) => {
      set((st) => {
        const scene = { ...st.scene, ...patch };
        return { scene, time: clampTime(st.time, scene.duration) };
      });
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

    replaceScene: (scene, presetId) =>
      set((st) => ({
        scene,
        presetId: presetId ?? st.presetId,
        selectedLayerId: null,
        history: [...st.history, snapshot()].slice(-MAX_HISTORY),
        future: [],
      })),

    loadScene: (scene, presetId) =>
      set({
        scene,
        presetId,
        selectedLayerId: null,
        time: 0,
        playing: false,
        history: [],
        future: [],
      }),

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
      copy.name = tr('{0} 副本', src.name);
      // 有关键帧的图层渲染时**只认关键帧**，只偏移 base 是白改：
      // 副本会精确压在原件上，用户点「复制」看不出任何反应。
      // 所以关键帧层要连关键帧一起挪（base 也挪，取消动画后才不会跳回原位）。
      const shift = (v: TransformState) => ({ ...v, x: v.x + 24, y: v.y + 24 });
      copy.base = shift(copy.base);
      if (copy.keyframes.length) {
        copy.keyframes = copy.keyframes.map((k) => ({ ...k, x: k.x + 24, y: k.y + 24 }));
      }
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

    nudgeLayer: (id, patch) => {
      const time = get().time;
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) => {
            if (l.id !== id) return l;
            if (!l.keyframes.length) {
              return { ...l, base: { ...l.base, ...patch } } as Layer;
            }
            // 写入离当前时间最近的关键帧，和 TransformEditor 的行为保持一致
            let idx = 0;
            let best = Infinity;
            l.keyframes.forEach((k, i) => {
              const d = Math.abs(k.t - time);
              if (d < best) {
                best = d;
                idx = i;
              }
            });
            return {
              ...l,
              keyframes: l.keyframes.map((k, i) => (i === idx ? { ...k, ...patch } : k)),
            } as Layer;
          }),
        },
      }));
    },

    addKeyframe: (id, t) => {
      const time = clampTime(t ?? get().time, get().scene.duration);
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) => {
            if (l.id !== id) return l;
            // 第一个关键帧必须取图层当前的位置（base），不能用 defaultTransform：
            // 否则用户摆好的位置会在点「启用动画」的瞬间被重置回画布中心，
            // 而右栏文案写的是「记录当前状态」。
            const resolved: Keyframe[] = l.keyframes.length
              ? l.keyframes
              : [{ ...l.base, t: time, easing: 'easeInOut' as const }];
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

    moveKeyframe: (id, index, t) => {
      const clamped = Math.max(0, Math.min(get().scene.duration, t));
      let next = index;
      set((st) => ({
        scene: {
          ...st.scene,
          layers: st.scene.layers.map((l) => {
            if (l.id !== id || !l.keyframes[index]) return l;
            const moved = { ...l.keyframes[index], t: clamped };
            const keyframes = l.keyframes
              .map((k, i) => (i === index ? moved : k))
              .sort((a, b) => a.t - b.t);
            // 返回新下标：拖动时越过邻居后下标会变，调用方得接着用新的
            next = keyframes.indexOf(moved);
            return { ...l, keyframes } as Layer;
          }),
        },
      }));
      return next;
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

    beginInteraction: () => {
      interactionCommitted = false;
    },

    touch: () => {
      // 一次连续交互（拖滑块、打字、拖图层）只留一条历史。
      // 否则拖一下滑块就灌进去几十条，60 条上限两下就用光，
      // 想撤销之前的操作已经按不回去了。
      if (interactionCommitted) return;
      interactionCommitted = true;
      set((st) => ({ history: [...st.history, snapshot()].slice(-MAX_HISTORY), future: [] }));
    },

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
