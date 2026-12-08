import { useEffect, useId, useRef, type ReactNode } from 'react';
import { popOverlay, pushOverlay } from '../lib/overlay';
import { tr } from '../lib/i18n';

/**
 * 所有弹窗共用的外壳。
 *
 * 之前四个弹窗各写各的 backdrop：没有 role="dialog"、没有 aria-modal、
 * 按 Esc 不关（只有快捷键面板自己处理了）、焦点留在背后的画布上，
 * 键盘用户按 Tab 会一路走到弹窗背后的按钮里，读屏也读不出「现在是个弹窗」。
 * 这里统一处理：
 * - role="dialog" + aria-modal + aria-labelledby（标题可见且被读屏关联）
 * - Escape 关闭；关闭后把焦点还给打开它的那个按钮
 * - Tab / Shift+Tab 在弹窗内循环，不会跑到背景
 * - 挂载期间置位全局遮罩标记，背景的全局快捷键（Delete / 空格 / ?）自动失效
 */
export default function Modal({
  title,
  hint,
  className = '',
  onClose,
  closeLabel,
  closeText,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  /** 追加到 .modal 上的类名（宽度、滚动区域等由各弹窗自己决定） */
  className?: string;
  onClose: () => void;
  /** 关闭按钮的无障碍名称 */
  closeLabel?: string;
  /** 给关闭按钮一段可见文字（例如编码中显示「取消编码」） */
  closeText?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    pushOverlay();
    restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // 焦点放在对话框本身：读屏会先念标题，再按 Tab 进入第一个控件。
    // 直接聚焦「×」会让用户一进来就听到「关闭」，不知道这个弹窗是干什么的。
    dialogRef.current?.focus();
    return () => {
      popOverlay();
      // 关闭后把焦点还给触发弹窗的按钮，否则焦点会掉回 body，键盘用户得从头 Tab
      restoreRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null && el.getAttribute('aria-hidden') !== 'true');
      if (!focusables.length) {
        e.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || active === dialog) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    // 捕获阶段：比弹窗内部控件的监听更早拿到 Esc，避免被局部 handler 吃掉
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      // 用 mousedown 判断「点在遮罩上」：在弹窗里按下、拖到遮罩上松手时，
      // click 的 target 仍是遮罩，会误关正在编辑的面板。
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={`modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <div className="modal-title" id={titleId}>
              {title}
            </div>
            {hint ? <div className="hint">{hint}</div> : null}
          </div>
          <button
            className={closeText ? 'btn ghost sm' : 'btn ghost icon'}
            onClick={onClose}
            aria-label={closeLabel ?? tr('关闭弹窗')}
            title={closeLabel ?? tr('关闭弹窗')}
          >
            {closeText ?? '×'}
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
