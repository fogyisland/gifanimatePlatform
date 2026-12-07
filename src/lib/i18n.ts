/**
 * 双语（中文 / English）。
 *
 * 约定：**代码里直接写中文原文**，`tr()` 负责在英文界面下换成英文。
 * 词条缺失时原样返回中文，所以加了新文案不需要先改词典，界面不会缺字。
 *
 * 为什么用中文原文当键：改动面最小。600 多条文案散在 27 个文件里，
 * 如果改成 `{ zh: '...', en: '...' }` 的结构，每个文件都要重写，
 * 而且中文和英文会分处两地，改一处文案要跳两个文件。
 *
 * 为什么函数叫 `tr` 而不是更顺手的 `t`：`t` 在 7 个文件里已经是局部变量名
 * （时间参数、模板对象、定时器句柄）。同名导入会被局部变量静默 shadow，
 * 编译期查不出来，只在运行时炸成 TypeError。
 */
import { useSyncExternalStore } from 'react';
import { EN } from './dict-en';

export type Lang = 'zh' | 'en';

const STORE_KEY = 'colortrue.lang';

function readStored(): Lang {
  try {
    const v = localStorage.getItem(STORE_KEY);
    if (v === 'en' || v === 'zh') return v;
  } catch {
    /* 隐私模式下 localStorage 会抛错，用默认值即可 */
  }
  return 'zh';
}

let lang: Lang = readStored();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang): void {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(STORE_KEY, next);
  } catch {
    /* 同上：存不了就只在本次会话内生效 */
  }
  document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
  listeners.forEach((fn) => fn());
}

/** 默认中文，不按浏览器语言猜：验收脚本和中文用户都不该被自动切走 */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang);
}

const warned = new Set<string>();

/**
 * 取译文。
 *
 * 中文界面下原样返回（连词典都不查），所以中文路径零开销、零风险。
 * 英文界面下查 `dict-en.ts`，缺失则回退中文并在开发环境提示一次。
 *
 * 支持 `{0}` `{1}` 占位符，对应模板字符串里的插值：
 * `tr('已导入 {0} · {1} 帧', label, frames)`。
 */
export function tr(key: string, ...args: (string | number)[]): string {
  let out = key;
  if (lang === 'en') {
    const hit = EN[key];
    if (hit === undefined) {
      if (import.meta.env.DEV && !warned.has(key)) {
        warned.add(key);
        console.warn('[i18n] 缺少英文词条：', key);
      }
    } else {
      out = hit;
    }
  }
  if (args.length) {
    out = out.replace(/\{(\d+)\}/g, (m, i) => {
      const v = args[Number(i)];
      return v === undefined ? m : String(v);
    });
  }
  return out;
}
