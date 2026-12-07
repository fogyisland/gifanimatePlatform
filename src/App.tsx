import { useEffect, useState } from 'react';
import Stage from './components/Stage';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import Timeline from './components/Timeline';
import ExportPanel from './components/ExportPanel';
import ImportPanel from './components/ImportPanel';
import TemplatePicker from './components/TemplatePicker';
import AboutPage from './components/AboutPage';
import ShortcutHelp from './components/ShortcutHelp';
import Landing from './components/Landing';
import { useEditor } from './store/editor';
import { loadImageAsset } from './lib/assets';
import { isImageFile, isVideoFile } from './lib/importMedia';
import { loadLocal, parseProject, saveLocal, serializeProject } from './lib/project';
import { tr } from './lib/i18n';
import { useMode } from './lib/mode';
import LangToggle from './components/LangToggle';
import ModeToggle from './components/ModeToggle';
import StepsBar from './components/StepsBar';

export default function App() {
  const [view, setView] = useState<'landing' | 'editor' | 'about'>('landing');
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [toast, setToast] = useState('');
  const [hasLocal, setHasLocal] = useState(false);
  const mode = useMode();
  const simple = mode === 'simple';
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const history = useEditor((s) => s.history);
  const future = useEditor((s) => s.future);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  useEffect(() => {
    setHasLocal(loadLocal() !== null);
  }, []);

  const saveProject = () => {
    const st = useEditor.getState();
    // 走 serializeProject 而不是直接存 scene：序列图层的 frames 是 ImageData，
    // 直接 JSON.stringify 会变成一堆空对象，恢复后动画就没了。
    const json = serializeProject(tr('未命名工程'), st.presetId, st.scene);
    const payload = JSON.parse(json);
    saveLocal(payload);
    setHasLocal(true);
    const dropped: string[] = payload.droppedLayers ?? [];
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
        useEditor.getState().loadScene(proj.scene, proj.presetId);
        notify(tr('工程已载入'));
      } catch (e) {
        notify(e instanceof Error ? e.message : tr('无法读取工程文件'));
      }
    };
    input.click();
  };

  const restoreLocal = () => {
    const proj = loadLocal();
    if (!proj) return;
    useEditor.getState().loadScene(proj.scene, proj.presetId);
    notify(tr('已恢复上次保存的工程'));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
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

    for (const file of images) {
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
    }
    if (images.length) notify(tr('已导入 {0} 张图片', (images.length)));
  };

  // 用 hash 做最小路由：关于页能被直接链接、刷新后也停在原处，
  // 不需要为此引入路由库。hashchange 同时覆盖了浏览器前进/后退。
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.replace(/^#\/?/, '');
      setView(h === 'about' ? 'about' : h === 'editor' ? 'editor' : 'landing');
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const go = (next: 'landing' | 'editor' | 'about') => {
    window.location.hash = next === 'landing' ? '' : next;
    setView(next);
  };

  if (view === 'landing') {
    return (
      <>
        <Landing onEnter={() => go('editor')} onAbout={() => go('about')} />
      </>
    );
  }

  if (view === 'about') {
    return <AboutPage onBack={() => go('landing')} onEnter={() => go('editor')} />;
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
          <button className="btn primary sm" onClick={() => setShowExport(true)}>{tr('导出 GIF · Ctrl+E')}</button>
        </div>
      </header>

      {simple && <StepsBar />}

      {/* 窄屏提示：手机上三栏工作台放不下，直接看会以为界面坏了。
          样式表里同时把顶栏和工作区改成可横向滚动，至少保证每个按钮都够得到 */}
      <div className="narrow-note">{tr('工作台需要较宽的屏幕，建议用电脑浏览器打开；也可以左右滑动使用全部功能')}</div>

      <main className="workspace">
        <LeftPanel simple={simple} onImport={() => setShowImport(true)} onTemplates={() => setShowTemplates(true)} />
        <div className="center-col">
          <Stage
            onDropFiles={handleDrop}
            onOpenTemplates={() => setShowTemplates(true)}
            onOpenImport={() => setShowImport(true)}
          />
          <Timeline simple={simple} />
        </div>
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