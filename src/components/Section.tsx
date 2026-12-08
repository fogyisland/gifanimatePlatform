import { useEffect, useState, type ReactNode } from 'react';

/**
 * 属性面板里的可折叠分组。
 *
 * 右栏的纵向空间比横向更紧张：选中一个小物件后「尺寸 / 换个款式 / 动画预设 /
 * 变换与动画 / 调色板」加起来 1200px 以上，而视口通常只有 850px，
 * 想改一个变换数值要先滚一整屏。分组收起后标题仍在，点一下就能展开。
 *
 * 收起状态记在 localStorage，按 id 区分，刷新后保持用户上次的样子。
 */

const KEY = 'colortrue.panelClosed';

function loadClosed(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveClosed(set: Set<string>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...set]));
  } catch {
    /* 隐私模式写不进去：本次会话内仍然生效 */
  }
}

export default function Section({
  id,
  title,
  hint,
  defaultOpen = true,
  children,
}: {
  /** 记忆用的键，全局唯一即可（如 'motion'、'transform'、'palette'） */
  id: string;
  title: string;
  /** 标题右侧的一句话说明，收起时隐藏 */
  hint?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<boolean>(() => {
    const closed = loadClosed();
    return closed.has(id) ? false : defaultOpen;
  });

  useEffect(() => {
    const closed = loadClosed();
    if (open) closed.delete(id);
    else closed.add(id);
    saveClosed(closed);
  }, [id, open]);

  return (
    <section className={`psection ${open ? 'open' : 'closed'}`}>
      <div className="psection-head">
        <button
          type="button"
          className="psection-toggle"
          aria-expanded={open}
          aria-controls={`psection-${id}`}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="psection-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
          <span className="psection-title">{title}</span>
        </button>
        {open && hint && <span className="psection-hint">{hint}</span>}
      </div>
      <div id={`psection-${id}`} hidden={!open} className="psection-body">
        {children}
      </div>
    </section>
  );
}
