/**
 * Node 单测的 DOM 垫片。
 *
 * 被测模块大多是纯逻辑，但有几个在模块作用域里碰了浏览器 API：
 * - i18n / project 用 localStorage（都包在 try/catch 里，垫片只为验证「存得住」的路径）
 * - i18n.setLang 写 document.documentElement.lang
 * - hitTest 用 document.createElement('canvas') 量字宽；这里让 getContext 返回 null，
 *   它就会走「纯 Node 保守估算」分支，正好是我们要断言的那条路径
 * - enhance 需要 ImageData（Node 没有）
 *
 * 故意**不**定义 window：store/editor 的全局交互监听靠 `typeof window !== 'undefined'`
 * 判断，定义了就要求一个完整的 DOM 事件系统，而单测只关心状态机本身。
 */

class FakeImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;

  constructor(a: Uint8ClampedArray | number, b: number, c?: number) {
    if (typeof a === 'number') {
      this.width = a;
      this.height = b;
      this.data = new Uint8ClampedArray(a * b * 4);
    } else {
      this.data = a as Uint8ClampedArray;
      this.width = b;
      this.height = c as number;
    }
  }
}

function fakeCanvas(width = 300, height = 150) {
  return {
    width,
    height,
    getContext: () => null,
    toDataURL: () => 'data:,',
  };
}

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  get length(): number {
    return this.map.size;
  }
}

const g = globalThis as unknown as Record<string, unknown>;

if (typeof g.ImageData === 'undefined') g.ImageData = FakeImageData;
if (typeof g.localStorage === 'undefined') g.localStorage = new MemoryStorage();

if (typeof g.document === 'undefined') {
  g.document = {
    documentElement: { lang: 'zh-CN' },
    createElement: (tag: string) => (tag === 'canvas' ? fakeCanvas() : { tagName: tag }),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
}

export const ImageDataShim = FakeImageData;
export const StorageShim = MemoryStorage;
