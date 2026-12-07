import { setLang, tr, useLang } from '../lib/i18n';

/**
 * 语言切换按钮。始终显示「另一种语言」的名字，
 * 这样不懂当前语言的用户也能找到它（中文界面显示 EN，英文界面显示 中文）。
 */
export default function LangToggle({ className = 'btn ghost sm' }: { className?: string }) {
  const lang = useLang();
  return (
    <button
      className={className}
      onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
      title={tr('切换语言 / Switch language')}
      aria-label={tr('切换语言')}
    >
      {lang === 'zh' ? 'EN' : tr('中文')}
    </button>
  );
}
