import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { tr, useLang } from './lib/i18n';
import './styles.css';

/**
 * key={lang} 让整棵组件树在切换语言时重挂载。
 *
 * 只靠订阅重渲染不够：有些文案是在 useState/useMemo 初始化时算出来的，
 * 组件重渲染不会重新求值。工程状态存在 zustand 里，重挂载不会丢，
 * 丢的只是面板开关、搜索词这类临时 UI 状态——切换语言时无足轻重。
 */
function Root() {
  const lang = useLang();

  useEffect(() => {
    document.title = tr('原色 GIF 工坊 · ColorTrue — 高保真 GIF 动画制作与平台交付');
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }, [lang]);

  return <App key={lang} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
