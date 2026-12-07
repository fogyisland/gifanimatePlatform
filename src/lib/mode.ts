/**
 * 界面模式：简单版 / 专业版。
 *
 * 两种模式共用同一份工程数据，切换只影响「显示哪些面板和控件」，不做任何数据
 * 迁移，所以随时可以来回切、不会丢东西。
 *
 * - 简单版：三步走（加内容 → 画布上拖 → 导出）。隐藏时间轴轨道与关键帧、动画
 *   预设、变换数值框、调色板、画质增强、画布设置。
 * - 专业版：全部功能。
 *
 * 默认简单版：先让新用户 30 秒做出第一个 GIF，需要时再切到专业版。
 *
 * 用模块级变量 + useSyncExternalStore（和 i18n 同构）：main.tsx 会用
 * `key={lang}` 重挂载整棵树来切语言，模式如果放在组件 state 里会被一起重置。
 */
import { useSyncExternalStore } from 'react';

export type Mode = 'simple' | 'pro';

const STORE_KEY = 'colortrue.mode';

function readStored(): Mode {
  try {
    const v = localStorage.getItem(STORE_KEY);
    if (v === 'simple' || v === 'pro') return v;
  } catch {
    /* 隐私模式下 localStorage 会抛错，用默认值即可 */
  }
  return 'simple';
}

let mode: Mode = readStored();
const listeners = new Set<() => void>();

export function getMode(): Mode {
  return mode;
}

export function setMode(next: Mode): void {
  if (next === mode) return;
  mode = next;
  try {
    localStorage.setItem(STORE_KEY, next);
  } catch {
    /* 同上：存不了就只在本次会话内生效 */
  }
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useMode(): Mode {
  return useSyncExternalStore(subscribe, getMode, getMode);
}
