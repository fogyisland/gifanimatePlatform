/**
 * 「当前有没有弹窗开着」的全局计数。
 *
 * 快捷键监听挂在 window 上（App 与 Timeline 各一份），弹窗只知道自己，
 * 不知道对方。没有这个标记的话，导出面板开着按 Delete 会删掉选中的图层，
 * 按空格会让背后的动画开始播——用户以为自己在操作弹窗，实际改的是画布。
 *
 * 用计数而不是布尔：理论上可能出现弹窗叠弹窗（例如导出里再开快捷键说明），
 * 谁先关都不能把「还有弹窗」误判成「可以响应全局快捷键」。
 */
let openCount = 0;

export function pushOverlay(): void {
  openCount++;
}

export function popOverlay(): void {
  openCount = Math.max(0, openCount - 1);
}

export function isOverlayOpen(): boolean {
  return openCount > 0;
}
