/**
 * 验收脚本的公共工具。
 *
 * 站点默认是简单版（三步走），而回归脚本要覆盖时间轴、关键帧、动画预设这些
 * 只有专业版才有的入口，所以在脚本里直接写 localStorage 切到专业版，
 * 不走界面开关——这样脚本既不受默认模式影响，也顺带不依赖开关本身。
 */
export const MODE_KEY = 'colortrue.mode';

/** 让 page / context 里的页面默认进专业版。必须在 goto 之前调用 */
export async function useProMode(target) {
  await target.addInitScript((key) => {
    try {
      localStorage.setItem(key, 'pro');
    } catch {
      /* 隐私模式下写不进去，忽略 */
    }
  }, MODE_KEY);
}

/** 强制回到简单版（i18n-check 用：默认模式必须被验证到） */
export async function useSimpleMode(target) {
  await target.addInitScript((key) => {
    try {
      localStorage.setItem(key, 'simple');
    } catch {
      /* 同上 */
    }
  }, MODE_KEY);
}
