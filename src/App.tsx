import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import Stage from './components/Stage';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import Timeline from './components/Timeline';
import ExportPanel from './components/ExportPanel';
import ImportPanel from './components/ImportPanel';
import TemplatePicker from './components/TemplatePicker';
import AboutPage from './components/AboutPage';
import HelpPage from './components/HelpPage';
import ShortcutHelp from './components/ShortcutHelp';
import Landing from './components/Landing';
import { useEditor } from './store/editor';
import { loadImageAsset } from './lib/assets';
import { isImageFile, isVideoFile } from './lib/importMedia';
import { loadLocal, parseProject, saveLocal, serializeProject } from './lib/project';
import { tr } from './lib/i18n';
import { useMode } from './lib/mode';
import { isOverlayOpen } from './lib/overlay';
import LangToggle from './components/LangToggle';
import ModeToggle from './components/ModeToggle';
import StepsBar from './components/StepsBar';

/** 属性面板可拖宽：默认交给样式表（clamp），拖过之后记住用户的选择 */
const RIGHT_W_KEY = 'colortrue.rightWidth';
const RIGHT_W_MIN = 260;
const RIGHT_W_MAX = 560;

export default function App() {
  const [view, setView] = useState<'landing' | 'editor' | 'about' | 'help'>('landing');
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  /** 手机端三栏放不下：改成「内容 / 画布 / 属性」三个面板切换 */
  const [mobileTab, setMobileTab] = useState<'content' | 'canvas' | 'props'>(() =>
    useEditor.getState().scene.layers.length ? 'canvas' : 'content'
  );
  /** 属性面板宽度：0 表示用样式表里的默认值（clamp 300–344px） */
  const [rightWidth, setRightWidth] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(RIGHT_W_KEY));
      return Number.isFinite(v) && v >= RIGHT_W_MIN ? Math.min(RIGHT_W_MAX, v) : 0;
    } catch {
      return 0;
    }
  });
  const resizeRef = useRef<{ x: number; w: number } | null>(null);
  const [toast, setToast] = useState('');
  const [hasLocal, setHasLocal] = useState(false);
  /** 本地存档的摘要，给首页「继续上次工程」用；避免每次渲染都解析一遍存档 */
  const [savedInfo, setSavedInfo] = useState<{ layers: number; dropped: number } | null>(null);
  /** 自动保存状态：只在有话要说时显示，不占顶栏 */
  const [saveNote, setSaveNote] = useState<{ kind: 'ok' | 'warn' | 'bad'; text: string } | null>(null);
  const mode = useMode();
  const simple = mode === 'simple';
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const history = useEditor((s) => s.history);
  const future = useEditor((s) => s.future);
  const scene = useEditor((s) => s.scene);
  const presetId = useEditor((s) => s.presetId);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  /* ---------- 属性面板宽度拖拽 ---------- */
  const clampRightWidth = (w: number) =>
    Math.round(Math.max(RIGHT_W_MIN, Math.min(Math.min(RIGHT_W_MAX, window.innerWidth * 0.5), w)));

  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const panel = document.querySelector('.right-panel');
    const w = panel ? panel.getBoundingClientRect().width : 300;
    resizeRef.current = { x: e.clientX, w };
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing-cols');
  };

  const moveResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = resizeRef.current;
    if (!st) return;
    // 往左拖 = 变宽
    setRightWidth(clampRightWidth(st.w + (st.x - e.clientX)));
  };

  const endResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    document.body.classList.remove('resizing-cols');
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* 指针已经释放也没关系 */
    }
    const panel = document.querySelector('.right-panel');
    if (panel) {
      try {
        localStorage.setItem(RIGHT_W_KEY, String(Math.round(panel.getBoundingClientRect().width)));
      } catch {
        /* 隐私模式写不进去：本次会话内仍然生效 */
      }
    }
  };

  /** 双击 / 按 Home 恢复默认宽度 */
  const resetRightWidth = () => {
    setRightWidth(0);
    try {
      localStorage.removeItem(RIGHT_W_KEY);
    } catch {
      /* 同上 */
    }
  };

  useEffect(() => {
    const p = loadLocal();
    setHasLocal(p !== null);
    setSavedInfo(p ? { layers: p.scene.layers.length, dropped: p.droppedLayers?.length ?? 0 } : null);
  }, []);

  /** 写一次本地存档。返回是否成功；失败要如实告诉用户 */
  const writeLocal = (): { ok: boolean; dropped: string[] } => {
    const st = useEditor.getState();
    // 走 serializeProject 而不是直接存 scene：序列图层的 frames 是 ImageData，
    // 直接 JSON.stringify 会变成一堆空对象，恢复后动画就没了。
    const payload = JSON.parse(serializeProject(tr('未命名工程'), st.presetId, st.scene));
    const ok = saveLocal(payload);
    const dropped = (payload.droppedLayers as string[]) ?? [];
    if (ok) {
      setHasLocal(true);
      setSavedInfo({ layers: payload.scene.layers.length, dropped: dropped.length });
    }
    return { ok, dropped };
  };

  const saveProject = () => {
    const { ok, dropped } = writeLocal();
    if (!ok) {
      // 之前 catch 完就当没事发生，界面照样报「已存到浏览器本地」，
      // 用户关掉标签页工程就没了
      notify(tr('本地存储写入失败（可能是隐私模式或空间已满），请改用「导出 .json」'));
      setSaveNote({ kind: 'bad', text: tr('自动保存失败') });
      return;
    }
    if (dropped.length) {
      notify(tr('已存到浏览器本地（序列素材不入档：{0}）', dropped.map((n) => tr(n)).join(tr('、'))));
    } else {
      notify(tr('已存到浏览器本地'));
    }
  };

  const exportProject = () => {
    const st = useEditor.getState();
    const json = serializeProject(tr('未命名工程'), st.presetId, st.scene);
    const dropped: string[] = JSON.parse(json).droppedLayers ?? [];
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `colortrue-project-${Date.now().toString(36)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    notify(dropped.length ? tr('工程已导出（序列素材需重新导入：{0}）', dropped.map((n) => tr(n)).join(tr('、'))) : tr('工程文件已导出'));
  };

  const openProject = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const proj = parseProject(await f.text());
        // 用 loadScene：载入另一个工程必须清空撤销栈。
        // 之前是先 setPreset 再 setState，撤销栈留着上一个工程的快照，
        // 载入后按 Ctrl+Z 会突然跳回上一个工程的内容。
        skipDirtyRef.current = true;
        useEditor.getState().loadScene(proj.scene, proj.presetId);
        dirtyRef.current = false;
        setSaveNote(null);
        notify(tr('工程已载入'));
      } catch (e) {
        notify(e instanceof Error ? e.message : tr('无法读取工程文件'));
      }
    };
    input.click();
  };

  /* ---------- 自动保存 + 离开确认 ---------- */

  /**
   * 「有改动还没落盘」的标记。
   *
   * 之前唯一的持久化是手动点「工程 → 保存到本地」：实测加一个图层后直接刷新，
   * 图层数从 1 变成 0，浏览器也不弹确认——做完 20 分钟的东西误关标签页就没了。
   */
  const dirtyRef = useRef(false);
  const firstRunRef = useRef(true);
  /** 载入工程（打开 / 恢复）造成的那次场景变化不算「用户改动」 */
  const skipDirtyRef = useRef(false);

  const restoreLocal = () => {
    const proj = loadLocal();
    if (!proj) return;
    skipDirtyRef.current = true;
    useEditor.getState().loadScene(proj.scene, proj.presetId);
    dirtyRef.current = false;
    setSaveNote(null);
    notify(tr('已恢复上次保存的工程'));
  };

  // 任何场景/预设变化都算「有改动」
  useEffect(() => {
    if (firstRunRef.current) {
      firstRunRef.current = false;
      return;
    }
    if (skipDirtyRef.current) {
      skipDirtyRef.current = false;
      return;
    }
    dirtyRef.current = true;
  }, [scene, presetId]);

  // 改动停手 1.2 秒后落盘
  useEffect(() => {
    if (view !== 'editor') return;
    if (!dirtyRef.current) return;
    const timer = setTimeout(() => {
      // 空画布不自动存：否则一进工作台就把上一次的好工程覆盖掉了。
      // 同时把「有改动」清掉——画布已经空了，没什么可丢的，不该再拦用户关页面
      if (useEditor.getState().scene.layers.length === 0) {
        dirtyRef.current = false;
        return;
      }
      const { ok, dropped } = writeLocal();
      if (!ok) {
        setSaveNote({ kind: 'bad', text: tr('自动保存失败') });
        return;
      }
      dirtyRef.current = false;
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setSaveNote(
        dropped.length
          ? { kind: 'warn', text: tr('已自动保存 {0}（不含序列素材）', `${hh}:${mm}`) }
          : { kind: 'ok', text: tr('已自动保存 {0}', `${hh}:${mm}`) }
      );
    }, 1200);
    return () => clearTimeout(timer);
    // writeLocal 每次渲染都是新函数，但只在定时器里调用一次，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, presetId, view]);

  // 切到后台 / 关页面时兜底存一次：定时器还没触发就走了的情况
  useEffect(() => {
    const flush = () => {
      if (!dirtyRef.current) return;
      if (useEditor.getState().scene.layers.length === 0) {
        dirtyRef.current = false;
        return;
      }
      const { ok } = writeLocal();
      if (ok) dirtyRef.current = false;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 有未落盘的改动时，关标签页/刷新要拦一下
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      // 有自动保存兜底，但定时器还没触发就关页面的话数据会丢，所以仍然要问
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      // 弹窗打开时，所有全局快捷键都让路。
      // 之前导出面板开着按 Delete 会删掉背后选中的图层，用户根本看不见。
      if (isOverlayOpen()) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setShowExport(true);
      }
      // 输入框里按 Delete 是在删字，不能删图层
      if (e.key === 'Delete' && !typing) {
        const id = useEditor.getState().selectedLayerId;
        if (id) {
          e.preventDefault();
          useEditor.getState().removeLayer(id);
        }
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        if (!typing) {
          e.preventDefault();
          setShowShortcuts((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const handleDrop = async (files: FileList) => {
    const all = Array.from(files);
    if (!all.length) return;

    // 动图 / 视频走导入面板（需要解码、抽帧与确认）
    const animated = all.filter((f) => f.type === 'image/gif' || isVideoFile(f));
    if (animated.length) {
      setImportFiles(all.length > 1 ? all : animated);
      setShowImport(true);
      return;
    }

    // 静态图直接上画布：拖入多张图片仍按「每张一个图层」处理，保持可预期。
    // 想做逐帧动画请走「导入素材 → 选择图片文件夹」，那里有明确的序列语义。
    const images = all.filter(isImageFile);
    const failed: string[] = [];

    for (const file of images) {
      try {
        const asset = await loadImageAsset(file);
        useEditor.getState().registerAsset(asset);
        const { uid } = await import('./store/editor');
        const scene = useEditor.getState().scene;
        useEditor.getState().addLayer({
          id: uid('layer'),
          name: asset.name,
          type: 'image',
          visible: true,
          keyframes: [],
          base: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
          assetId: asset.id,
          width: Math.round(scene.width * 0.7),
          fit: 'contain',
          radius: 0,
        });
      } catch {
        // 单个文件失败不能中断整批：之前一张坏图会让后面的图片全部静默丢掉
        failed.push(file.name);
      }
    }
    const okCount = images.length - failed.length;
    if (failed.length) {
      const names = failed.slice(0, 2).join('、') + (failed.length > 2 ? '…' : '');
      notify(
        okCount > 0
          ? tr('已导入 {0} 张，{1} 张读取失败：{2}', (okCount), (failed.length), names)
          : tr('{0} 张图片读取失败：{1}', (failed.length), names)
      );
    } else if (images.length) {
      notify(tr('已导入 {0} 张图片', (images.length)));
    }
  };

  // 用 hash 做最小路由：关于页能被直接链接、刷新后也停在原处，
  // 不需要为此引入路由库。hashchange 同时覆盖了浏览器前进/后退。
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.replace(/^#\/?/, '');
      // 以 help- 开头的锚点是手册页内部的目录跳转，不能把它当成别的页面
      if (h === 'help' || h.startsWith('help-')) setView('help');
      else if (h === 'about') setView('about');
      else if (h === 'editor') setView('editor');
      else setView('landing');
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const go = (next: 'landing' | 'editor' | 'about' | 'help') => {
    window.location.hash = next === 'landing' ? '' : next;
    setView(next);
  };

  if (view === 'landing') {
    return (
      <>
        <Landing
          onEnter={() => go('editor')}
          onAbout={() => go('about')}
          onHelp={() => go('help')}
          // 首页直接给「继续上次工程」，否则用户得先猜「工程 ▾」这个菜单
          savedInfo={savedInfo}
          onResume={() => {
            go('editor');
            restoreLocal();
          }}
        />
      </>
    );
  }

  if (view === 'about') {
    return <AboutPage onBack={() => go('landing')} onEnter={() => go('editor')} />;
  }

  if (view === 'help') {
    return <HelpPage onBack={() => go('landing')} onEnter={() => go('editor')} />;
  }

  return (
    <div className="app">
      <header className="appbar">
        <div className="brand" onClick={() => go('landing')} title={tr('返回首页')}>
          <span className="brand-mark" />
          <span className="brand-name">{tr('原色 GIF 工坊')}</span>
          <span className="brand-badge">ColorTrue</span>
        </div>

        <div className="appbar-actions">
          <button className="btn ghost sm" onClick={undo} disabled={!history.length} title={tr('撤销 Ctrl+Z')}>{tr('↶ 撤销')}</button>
          <button className="btn ghost sm" onClick={redo} disabled={!future.length} title={tr('重做 Ctrl+Shift+Z')}>{tr('↷ 重做')}</button>
          <div className="appbar-sep" />
          {/* 自动保存状态：只在有话要说时出现，平时不占顶栏 */}
          {saveNote && (
            <span
              className={`save-note ${saveNote.kind}`}
              role="status"
              title={tr('改动会自动存到浏览器本地；序列素材（GIF / 视频）无法入档，需重新导入')}
            >
              {saveNote.text}
            </span>
          )}
          {/* 简单版把「模板 / 导入素材」收进左侧「添加内容」里，顶栏只留必要项 */}
          {!simple && (
            <button className="btn ghost sm" onClick={() => setShowTemplates(true)}>{tr('模板')}</button>
          )}
          <div className="dropdown">
            <button className="btn ghost sm">{tr('工程 ▾')}</button>
            <div className="dropdown-menu">
              <button onClick={saveProject}>{tr('保存到本地')}</button>
              {hasLocal && <button onClick={restoreLocal}>{tr('恢复上次保存')}</button>}
              <button onClick={exportProject}>{tr('导出 .json')}</button>
              <button onClick={openProject}>{tr('打开 .json')}</button>
            </div>
          </div>
          {!simple && (
            <button className="btn ghost sm" onClick={() => setShowImport(true)}>{tr('导入素材')}</button>
          )}
          <button className="btn ghost sm" onClick={() => go('help')} title={tr('使用手册')}>{tr('手册')}</button>
          <button className="btn ghost sm" onClick={() => go('about')} title={tr('项目与作者信息')}>{tr('关于')}</button>
          <LangToggle />
          <ModeToggle />
          {!simple && (
            <button
              className="btn ghost icon"
              onClick={() => setShowShortcuts(true)}
              title={tr('键盘快捷键 (?)')}
              aria-label={tr('键盘快捷键')}
            >
              ?
            </button>
          )}
          <button className="btn primary sm appbar-primary" onClick={() => setShowExport(true)}>{tr('导出 GIF · Ctrl+E')}</button>
        </div>
      </header>

      {simple && <StepsBar />}

      {/* 窄屏提示：手机上三栏工作台放不下，直接看会以为界面坏了。
          900px 以下改成「内容 / 画布 / 属性」三块切换，这里只说清怎么用 */}
      <div className="narrow-note">
        {tr('手机上用下面的「内容 / 画布 / 属性」切换面板；精细调整建议用电脑浏览器')}
      </div>

      <div className="mobile-tabs" role="tablist" aria-label={tr('工作台面板')}>
        {(
          [
            { id: 'content', label: '内容' },
            { id: 'canvas', label: '画布' },
            { id: 'props', label: '属性' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={mobileTab === t.id}
            className={`mobile-tab ${mobileTab === t.id ? 'on' : ''}`}
            onClick={() => setMobileTab(t.id)}
          >
            {tr(t.label)}
          </button>
        ))}
      </div>

      <main
        className={`workspace mobile-${mobileTab}`}
        style={rightWidth ? ({ '--right-w': `${rightWidth}px` } as CSSProperties) : undefined}
      >
        <LeftPanel
          simple={simple}
          onImport={() => setShowImport(true)}
          onTemplates={() => setShowTemplates(true)}
          onNotify={notify}
        />
        <div className="center-col">
          <Stage
            onDropFiles={handleDrop}
            onOpenTemplates={() => setShowTemplates(true)}
            onOpenImport={() => setShowImport(true)}
          />
          <Timeline simple={simple} />
        </div>
        {/* 属性面板宽窄可以拖：表单密、屏幕小的时候由用户自己决定给多少宽度，
            而不是写死在样式表里让所有人一起挤 */}
        <div
          className="col-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label={tr('调整属性面板宽度')}
          aria-valuemin={RIGHT_W_MIN}
          aria-valuemax={RIGHT_W_MAX}
          aria-valuenow={rightWidth || undefined}
          tabIndex={0}
          title={tr('左右拖动调整宽度，双击恢复默认')}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          onDoubleClick={resetRightWidth}
          onKeyDown={(e) => {
            const panel = document.querySelector('.right-panel');
            const w = panel ? panel.getBoundingClientRect().width : 300;
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setRightWidth(clampRightWidth(w + 24));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setRightWidth(clampRightWidth(w - 24));
            } else if (e.key === 'Home') {
              e.preventDefault();
              resetRightWidth();
            }
          }}
        />
        <RightPanel simple={simple} />
      </main>

      {showExport && <ExportPanel onClose={() => setShowExport(false)} />}
      {showTemplates && <TemplatePicker onClose={() => setShowTemplates(false)} />}
      {showShortcuts && <ShortcutHelp onClose={() => setShowShortcuts(false)} />}
      {showImport && (
        <ImportPanel
          key={importFiles.map((f) => f.name).join('|') || 'empty'}
          initialFiles={importFiles}
          onClose={() => {
            setShowImport(false);
            setImportFiles([]);
          }}
          onImported={({ frames, kind }) => {
            setShowImport(false);
            setImportFiles([]);
            const label = kind === 'video' ? tr('视频') : kind === 'frames' ? tr('序列帧') : 'GIF';
            notify(tr('已导入 {0} · {1} 帧', (label), (frames)));
          }}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}