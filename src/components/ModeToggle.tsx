import { setMode, useMode } from '../lib/mode';
import { tr } from '../lib/i18n';

/**
 * 模式切换：简单 | 专业 分段控件。
 *
 * 和语言切换一样两个选项都摆出来：用户一眼能看到当前在哪个模式、点另一个会变成
 * 什么。只显示「另一个」的话，状态就不可见了。
 *
 * 不挂 `.nav-link`：移动端样式会把 `.nav-link` 整体 `display: none`，
 * 那是为首页锚点导航写的，模式开关不能跟着一起消失。
 */
export default function ModeToggle({ className = '' }: { className?: string }) {
  const mode = useMode();
  return (
    <div className={`seg mode-seg ${className}`} role="group" aria-label={tr('切换模式')}>
      <button
        className={`seg-btn ${mode === 'simple' ? 'on' : ''}`}
        aria-pressed={mode === 'simple'}
        onClick={() => setMode('simple')}
      >
        {tr('简单')}
      </button>
      <button
        className={`seg-btn ${mode === 'pro' ? 'on' : ''}`}
        aria-pressed={mode === 'pro'}
        onClick={() => setMode('pro')}
      >
        {tr('专业')}
      </button>
    </div>
  );
}
