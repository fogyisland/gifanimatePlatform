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
    // index.html 里的 description 是写死的中文，英文界面下要跟着换，
    // 否则分享卡片和搜索摘要会一直是中文
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute(
        'content',
        tr(
          '面向品牌与运营团队的 GIF 动效生产工具：图层、关键帧、时间轴一体化编辑，跨调色板与感知抖动保证色彩还原，内置小红书、微信规范预设，导出即合规并附逐像素色差报告。'
        )
      );
    }
  }, [lang]);

  return <App key={lang} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
