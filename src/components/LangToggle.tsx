import { setLang, tr, useLang } from '../lib/i18n';

/**
 * 语言切换：中文 | EN 分段控件，两个选项都显示、当前语言高亮。
 *
 * 只显示「另一种语言」的按钮（中文界面显示 EN）更省地方，但用户看不出当前是什么语言，
 * 也不知道点了会变成什么；两个都摆出来，状态和可点的目标一眼可见。
 *
 * 注意：不用 `.nav-link` 类。移动端样式会把 `.nav-link` 整体 `display: none`，
 * 那个规则是为首页的锚点导航写的，语言按钮不能跟着一起消失——
 * 它是整站语言的唯一入口。
 */
export default function LangToggle({ className = '' }: { className?: string }) {
  const lang = useLang();
  return (
    <div className={`seg ${className}`} role="group" aria-label={tr('切换语言')}>
      <button
        className={`seg-btn ${lang === 'zh' ? 'on' : ''}`}
        aria-pressed={lang === 'zh'}
        onClick={() => setLang('zh')}
      >
        中文
      </button>
      <button
        className={`seg-btn ${lang === 'en' ? 'on' : ''}`}
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        EN
      </button>
    </div>
  );
}
