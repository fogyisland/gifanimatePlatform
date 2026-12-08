import { useEffect, useRef, useState } from 'react';
import { decodeGifSmart } from '../lib/gifImport';
import {
  imagesToFrames,
  isImageFile,
  isVideoFile,
  probeVideo,
  videoToFrames,
} from '../lib/importMedia';
import { useEditor, uid } from '../store/editor';
import { IMPORT_FRAME_BUDGET } from '../lib/presets';
import type { FrameSequence, SequenceLayer } from '../lib/types';
import Modal from './Modal';
import { tr } from '../lib/i18n';

type Kind = 'gif' | 'video' | 'frames';

interface Props {
  onClose: () => void;
  onImported: (info: { frames: number; kind: Kind; name: string }) => void;
  initialFiles?: File[];
}

const KIND_LABEL: Record<Kind, string> = {
  gif: 'GIF 动图',
  video: '视频',
  frames: '图片序列',
};

const KIND_HINT: Record<Kind, string> = {
  gif: '旧 GIF 已损失色深无法还原，但拿到像素级原帧后，重新编码可避免「再掉一次色」。',
  video: '按固定帧率抽帧后作为动画图层，可叠加文字与关键帧，再按平台规范导出 GIF。',
  frames: '文件夹里的图片按文件名顺序排成序列帧，即逐帧动画素材。',
};

export default function ImportPanel({ onClose, onImported, initialFiles }: Props) {
  const sceneDuration = useEditor((s) => s.scene.duration);
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<Kind>('gif');
  const [frames, setFrames] = useState<FrameSequence | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [asAnimation, setAsAnimation] = useState(true);
  const [fps, setFps] = useState(12);
  const [maxSeconds, setMaxSeconds] = useState(3);
  const [videoMeta, setVideoMeta] = useState<{ duration: number; width: number; height: number } | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const folderRef = useRef<HTMLInputElement>(null);

  const judge = (list: File[]): Kind | 'image' | null => {
    if (!list.length) return null;
    const gif = list.filter((f) => f.type === 'image/gif');
    if (gif.length) return 'gif';
    const video = list.filter(isVideoFile);
    if (video.length) return 'video';
    const images = list.filter(isImageFile);
    if (images.length >= 2) return 'frames';
    if (images.length === 1) return 'image';
    return null;
  };

  const run = async (list: File[], k: Kind) => {
    // 混合拖入时 list[0] 不一定是对应类型的文件，按类型各自挑第一个
    const pick = (pred: (f: File) => boolean) => list.find(pred) ?? list[0];
    setBusy(true);
    setErr('');
    setNote('');
    setFrames(null);
    setProgress({ done: 0, total: 0 });
    try {
      if (k === 'gif') {
        const fr = await decodeGifSmart(pick((f) => f.type === 'image/gif'));
        setFrames(fr);
      } else if (k === 'video') {
        const file = pick(isVideoFile);
        const meta = await probeVideo(file);
        setVideoMeta(meta);
        const fr = await videoToFrames(file, {
          fps,
          maxSeconds,
          maxDim: 720,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        setFrames(fr);
        if (meta.duration > maxSeconds) {
          setNote(tr('视频共 {0}s，已取前 {1}s。', (meta.duration.toFixed(1)), (maxSeconds)));
        }
      } else {
        const fr = await imagesToFrames(list, {
          fps,
          maxDim: 1024,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        if (fr.skipped > 0) {
          setNote(tr('为控制内存，按间隔抽稀了 {0} 帧，仅保留 {1} 帧。', (fr.skipped), (fr.frames.length)));
        }
        setFrames(fr);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const accept = (list: File[]) => {
    const k = judge(list);
    if (!k) {
      setErr(tr('没有识别到可用素材：请选 GIF、视频，或包含 2 张以上图片的文件夹。'));
      return;
    }
    if (k === 'image') {
      setErr(tr('只有 1 张图片，请用左侧「图片」按钮添加，或选择多于 1 张的文件夹做序列帧。'));
      return;
    }
    setFiles(list);
    setKind(k);
    setVideoMeta(null);
    run(list, k);
  };

  useEffect(() => {
    if (initialFiles?.length) {
      const k = judge(initialFiles);
      if (k && k !== 'image') {
        setFiles(initialFiles);
        setKind(k);
        run(initialFiles, k);
      }
    }
    // 只在挂载时消费一次，后续由用户操作驱动
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 视频参数变更后需要重新抽帧
  const reextract = () => {
    if (!files.length) return;
    run(files, kind);
  };

  const commit = () => {
    if (!frames) return;
    const st = useEditor.getState();
    const scene = st.scene;
    const scale = Math.min(scene.width / frames.width, scene.height / frames.height) * 0.86;
    const w = Math.round(frames.width * scale);

    const base = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };
    // 混合选择时首项未必是真正被解码的那个文件，按类型挑出实际来源
    const srcFile =
      kind === 'gif'
        ? files.find((f) => f.type === 'image/gif')
        : kind === 'video'
          ? files.find(isVideoFile)
          : files.find(isImageFile);
    const folderName = files[0]?.webkitRelativePath?.split('/')[0]?.trim();

    if (asAnimation) {
      const name =
        kind === 'frames' && folderName
          ? folderName
          : (srcFile?.name ?? KIND_LABEL[kind]).replace(/\.[^.]+$/, '');
      const layer: SequenceLayer = {
        id: uid('layer'),
        name: name || KIND_LABEL[kind],
        type: 'sequence',
        source: kind,
        visible: true,
        keyframes: [],
        base,
        srcWidth: frames.width,
        srcHeight: frames.height,
        width: w,
        frames: frames.frames,
        delays: frames.delays,
        totalMs: frames.totalMs,
        radius: 0,
        offsetMs: 0,
      };
      st.addLayer(layer, {
        // 不能直接把画布时长改成素材时长：实测导入一个 0.9s 的 GIF 后，
        // 原本 3s 的动画被静默截成 0.9s，用户只会觉得「我的东西没了」。
        // 取两者较大值——素材比画布长时必须延长（否则播不完），
        // 素材比画布短时保留用户原来的时长（序列会自己循环）。
        duration: Math.min(10, Math.max(st.scene.duration, frames.totalMs / 1000)),
      });
    } else {
      // 取首帧作为静态素材
      const c = document.createElement('canvas');
      c.width = frames.width;
      c.height = frames.height;
      c.getContext('2d')!.putImageData(frames.frames[0], 0, 0);
      c.toBlob(async (blob) => {
        if (!blob) return;
        const { loadImageAsset } = await import('../lib/assets');
        const asset = await loadImageAsset(new File([blob], 'frame0.png', { type: 'image/png' }));
        st.registerAsset(asset);
        st.addLayer({
          id: uid('layer'),
          name: asset.name,
          type: 'image',
          visible: true,
          keyframes: [],
          base,
          assetId: asset.id,
          width: w,
          fit: 'contain',
          radius: 0,
        });
      }, 'image/png');
    }

    onImported({ frames: frames.frames.length, kind, name: srcFile?.name ?? '' });
  };

  const estMb = frames ? (frames.width * frames.height * 4 * frames.frames.length) / 1048576 : 0;
  const overBudget = estMb > IMPORT_FRAME_BUDGET / 1048576;
  const mediaSeconds = frames ? frames.totalMs / 1000 : 0;
  const finalDuration = frames ? Math.min(10, Math.max(sceneDuration, mediaSeconds)) : 0;
  const extendsDuration = frames ? mediaSeconds > sceneDuration + 0.001 : false;

  return (
    <Modal
      title={tr('导入素材')}
      hint={tr(KIND_HINT[kind])}
      className="import-modal"
      onClose={onClose}
    >
      <div className="import-body">
          <div className="import-sources">
            <label
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                accept(Array.from(e.dataTransfer.files));
              }}
            >
              <input
                type="file"
                accept="image/gif,video/*"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => e.target.files && accept(Array.from(e.target.files))}
              />
              <div className="dropzone-icon">⇪</div>
              <div className="dropzone-title">{files.length ? tr('{0} 个文件', (files.length)) : tr('拖入文件，或点击选择')}</div>
              <div className="hint">
                {files.length
                  ? files
                      .slice(0, 3)
                      .map((f) => f.name)
                      .join(' · ') + (files.length > 3 ? tr(' 等 {0} 个', (files.length)) : '')
                  : tr('GIF / MP4 / WebM / MOV，可多选')}
              </div>
            </label>

            <button
              className="dropzone dropzone-compact"
              onClick={() => folderRef.current?.click()}
              title={tr('把整个文件夹的图片按顺序做成逐帧动画')}
            >
              <div className="dropzone-title">{tr('选择图片文件夹')}</div>
              <div className="hint">{tr('按文件名自然排序 → 逐帧序列')}</div>
            </button>
            <input
              ref={folderRef}
              type="file"
              style={{ display: 'none' }}
              // 目录选择是非标准属性，React 的类型定义里没有，这里以属性对象注入
              {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
              multiple
              onChange={(e) => e.target.files && accept(Array.from(e.target.files))}
            />
          </div>

          {busy && (
            <div className="hint" style={{ marginTop: 10 }}>
              <span className="spin">◌</span> {tr('解码中…')}{progress.total > 0 && ` ${progress.done}/${progress.total}`}
            </div>
          )}
          {err && (
            <div className="error-box" style={{ marginTop: 10 }}>
              {err}
            </div>
          )}
          {note && (
            <div className="note-box" style={{ marginTop: 10 }}>
              {note}
            </div>
          )}

          {kind === 'video' && (
            <div className="import-params">
              <div className="field grow">
                <label>{tr('抽帧帧率')} <span className="val">{fps} fps</span>
                </label>
                <input
                  type="range"
                  min={4}
                  max={25}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                />
              </div>
              <div className="field grow">
                <label>{tr('取前')} <span className="val">{maxSeconds}s</span>
                  {videoMeta ? tr(' / 共 {0}s', (videoMeta.duration.toFixed(1))) : ''}
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={maxSeconds}
                  onChange={(e) => setMaxSeconds(Number(e.target.value))}
                />
              </div>
              <button className="btn sm" onClick={reextract} disabled={busy || !files.length}>{tr('重新抽帧')}</button>
            </div>
          )}

          {frames && (
            <>
              <div className="import-stats">
                <div className="stat">
                  <div className="stat-val mono">{frames.frames.length}</div>
                  <div className="stat-label">{tr('帧数')}</div>
                </div>
                <div className="stat">
                  <div className="stat-val mono">
                    {frames.width}×{frames.height}
                  </div>
                  <div className="stat-label">{tr('尺寸')}</div>
                </div>
                <div className="stat">
                  <div className="stat-val mono">{(frames.totalMs / 1000).toFixed(2)}s</div>
                  <div className="stat-label">{tr('时长')}</div>
                </div>
                <div className="stat">
                  <div className="stat-val mono">{(frames.totalMs / frames.frames.length).toFixed(0)}ms</div>
                  <div className="stat-label">{tr('每帧')}</div>
                </div>
              </div>

              {asAnimation && (
                <div className={`note-box`} style={{ marginTop: 10 }}>
                  {extendsDuration
                    ? tr('素材 {0}s 比当前画布 {1}s 长，导入后画布时长会延长到 {2}s，才能完整播完。', (mediaSeconds.toFixed(2)), (sceneDuration.toFixed(2)), (finalDuration.toFixed(2)))
                    : tr('素材 {0}s，画布时长保持 {1}s；素材会循环播放，不会被截断。', (mediaSeconds.toFixed(2)), (finalDuration.toFixed(2)))}
                </div>
              )}

              <div className="filmstrip">
                {frames.frames.slice(0, 24).map((f, i) => (
                  <FilmThumb key={i} frame={f} />
                ))}
                {frames.frames.length > 24 && (
                  <div className="film-more">+{frames.frames.length - 24}</div>
                )}
              </div>

              {overBudget && (
                <div className="warn-box" style={{ marginTop: 10 }}>{tr('⚠ 这批素材占约')} {estMb.toFixed(0)} {tr('MB 帧内存，超出建议上限（')}{IMPORT_FRAME_BUDGET / 1048576} {tr('MB）。可降低尺寸或减少帧数，否则编辑时会卡顿。')}</div>
              )}

              <div className="row" style={{ marginTop: 12, gap: 6 }}>
                <button
                  className={`btn sm ${asAnimation ? 'primary' : ''}`}
                  onClick={() => setAsAnimation(true)}
                >
                  {kind === 'video' ? tr('作为动画图层') : kind === 'frames' ? tr('作为逐帧动画') : tr('作为动画图层')}
                </button>
                <button
                  className={`btn sm ${!asAnimation ? 'primary' : ''}`}
                  onClick={() => setAsAnimation(false)}
                >{tr('仅首帧')}</button>
              </div>

              <button className="btn primary" style={{ width: '100%', marginTop: 12 }} onClick={commit}>{tr('导入到画布')}</button>
              <div className="hint" style={{ marginTop: 6, textAlign: 'center' }}>{tr('导入后它会是一个普通图层：可以叠文字与小物件、套动画预设、打关键帧，再统一导出。')}</div>
            </>
          )}
        </div>
    </Modal>
  );
}

function FilmThumb({ frame }: { frame: ImageData }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = frame.width;
    c.height = frame.height;
    c.getContext('2d')!.putImageData(frame, 0, 0);
    let revoked = '';
    c.toBlob((b) => {
      if (b) {
        const u = URL.createObjectURL(b);
        revoked = u;
        setUrl(u);
      }
    }, 'image/png');
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [frame]);
  return (
    <div className="film-thumb checker">
      {url && <img src={url} alt="" />}
    </div>
  );
}

export type { Kind };
