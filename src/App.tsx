import { useEffect, useState } from 'react';
import Stage from './components/Stage';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import Timeline from './components/Timeline';
import ExportPanel from './components/ExportPanel';
import ImportPanel from './components/ImportPanel';
import TemplatePicker from './components/TemplatePicker';
import AboutPanel from './components/AboutPanel';
import Landing from './components/Landing';
import { useEditor } from './store/editor';
import { loadImageAsset } from './lib/assets';
import { isImageFile, isVideoFile } from './lib/importMedia';
import { loadLocal, parseProject, saveLocal, serializeProject } from './lib/project';

export default function App() {
  const [view, setView] = useState<'landing' | 'editor'>('landing');
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [toast, setToast] = useState('');
  const [hasLocal, setHasLocal] = useState(false);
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
    const json = serializeProject('未命名工程', st.presetId, st.scene);
    const payload = JSON.parse(json);
    saveLocal(payload);
    setHasLocal(true);
    const dropped: string[] = payload.droppedLayers ?? [];
    if (dropped.length) {
      notify(`已存到浏览器本地（序列素材不入档：${dropped.join('、')}）`);
    } else {
      notify('已存到浏览器本地');
    }
  };

  const exportProject = () => {
    const st = useEditor.getState();
    const json = serializeProject('未命名工程', st.presetId, st.scene);
    const dropped: string[] = JSON.parse(json).droppedLayers ?? [];
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `colortrue-project-${Date.now().toString(36)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    notify(dropped.length ? `工程已导出（序列素材需重新导入：${dropped.join('、')}）` : '工程文件已导出');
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
        const st = useEditor.getState();
        st.setPreset(proj.presetId);
        useEditor.setState({
          scene: proj.scene,
          presetId: proj.presetId,
          selectedLayerId: null,
        });
        notify('工程已载入');
      } catch (e) {
        notify(e instanceof Error ? e.message : '无法读取工程文件');
      }
    };
    input.click();
  };

  const restoreLocal = () => {
    const proj = loadLocal();
    if (!proj) return;
    useEditor.setState({
      scene: proj.scene,
      presetId: proj.presetId,
      selectedLayerId: null,
      time: 0,
    });
    notify('已恢复上次保存的工程');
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
    if (images.length) notify(`已导入 ${images.length} 张图片`);
  };

  if (view === 'landing') {
    return (
      <>
        <Landing onEnter={() => setView('editor')} onAbout={() => setShowAbout(true)} />
        {showAbout && <AboutPanel onClose={() => setShowAbout(false)} />}
      </>
    );
  }

  return (
    <div className="app">
      <header className="appbar">
        <div className="brand" onClick={() => setView('landing')} title="返回首页">
          <span className="brand-mark" />
          <span className="brand-name">原色 GIF 工坊</span>
          <span className="brand-badge">ColorTrue</span>
        </div>

        <div className="appbar-actions">
          <button className="btn ghost sm" onClick={undo} disabled={!history.length} title="撤销 Ctrl+Z">
            ↶ 撤销
          </button>
          <button className="btn ghost sm" onClick={redo} disabled={!future.length} title="重做 Ctrl+Shift+Z">
            ↷ 重做
          </button>
          <div className="appbar-sep" />
          <button className="btn ghost sm" onClick={() => setShowTemplates(true)}>
            模板
          </button>
          <div className="dropdown">
            <button className="btn ghost sm">工程 ▾</button>
            <div className="dropdown-menu">
              <button onClick={saveProject}>保存到本地</button>
              {hasLocal && <button onClick={restoreLocal}>恢复上次保存</button>}
              <button onClick={exportProject}>导出 .json</button>
              <button onClick={openProject}>打开 .json</button>
            </div>
          </div>
          <button className="btn ghost sm" onClick={() => setShowImport(true)}>
            导入素材
          </button>
          <button className="btn ghost sm" onClick={() => setShowAbout(true)} title="项目与作者信息">
            关于
          </button>
          <button className="btn primary sm" onClick={() => setShowExport(true)}>
            导出 GIF · Ctrl+E
          </button>
        </div>
      </header>

      <main className="workspace">
        <LeftPanel onImport={() => setShowImport(true)} />
        <div className="center-col">
          <Stage onDropFiles={handleDrop} />
          <Timeline />
        </div>
        <RightPanel />
      </main>

      {showExport && <ExportPanel onClose={() => setShowExport(false)} />}
      {showTemplates && <TemplatePicker onClose={() => setShowTemplates(false)} />}
      {showAbout && <AboutPanel onClose={() => setShowAbout(false)} />}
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
            const label = kind === 'video' ? '视频' : kind === 'frames' ? '序列帧' : 'GIF';
            notify(`已导入 ${label} · ${frames} 帧`);
          }}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}