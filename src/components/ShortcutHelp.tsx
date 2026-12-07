import { useEffect } from 'react';
import { tr } from '../lib/i18n';

const GROUPS = [
  {
    title: '播放与时间',
    items: [
      { keys: ['空格'], desc: '播放 / 暂停' },
      { keys: ['←', '→'], desc: '逐帧前后移动' },
      { keys: ['Home', 'End'], desc: '跳到开头 / 结尾（焦点在时间轴上）' },
      { keys: ['K'], desc: '在当前位置插入关键帧' },
    ],
  },
  {
    title: '编辑',
    items: [
      { keys: ['Ctrl', 'Z'], desc: '撤销' },
      { keys: ['Ctrl', 'Shift', 'Z'], desc: '重做' },
      { keys: ['Delete'], desc: '删除选中的图层' },
    ],
  },
  {
    title: '画布',
    items: [
      { keys: ['Shift', '拖动'], desc: '吸附到中线' },
      { keys: ['Ctrl', '滚轮'], desc: '缩放画布' },
      { keys: ['拖入文件'], desc: '导入图片 / 视频 / GIF' },
    ],
  },
  {
    title: '文件',
    items: [
      { keys: ['Ctrl', 'E'], desc: '打开导出面板' },
      { keys: ['?'], desc: '显示 / 关闭本面板' },
    ],
  },
];

/**
 * 快捷键说明。
 *
 * 这些键位原本只藏在按钮的 title 里，新用户基本发现不了，
 * 而「逐帧移动」「吸附中线」这类功能不知道就等于没有。
 */
export default function ShortcutHelp({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal shortcut-modal"
        role="dialog"
        aria-modal="true"
        aria-label={tr('键盘快捷键')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <div className="modal-title">{tr('键盘快捷键')}</div>
            <div className="hint">{tr('在画布或时间轴上操作时生效；输入框内不触发')}</div>
          </div>
          <button className="btn ghost icon" onClick={onClose} aria-label={tr('关闭')}>
            ×
          </button>
        </header>

        <div className="shortcut-body">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h4>{tr(g.title)}</h4>
              <dl>
                {g.items.map((it) => (
                  <div key={it.desc}>
                    <dt>
                      {it.keys.map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="kbd-plus">+</span>}
                          <kbd>{tr(k)}</kbd>
                        </span>
                      ))}
                    </dt>
                    <dd>{tr(it.desc)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
