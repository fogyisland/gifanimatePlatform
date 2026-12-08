import { useState, useRef, useEffect } from 'react';
import { useEditor } from '../store/editor';
import { getPreset, maxFramesFor } from '../lib/presets';
import {
  encodeGif,
  encodeToTargetSize,
  checkFrameBudget,
  planFrameCount,
  isEncodeAbortError,
  type EncoderPreset,
} from '../lib/encoder';
import type { ColorReport } from '../lib/types';
import { formatBytes } from '../lib/assets';
import Field from './Field';
import Modal from './Modal';
import { tidy } from '../lib/format';
import { tr } from '../lib/i18n';

type Phase = 'idle' | 'running' | 'done' | 'error';

interface Result {
  bytes: Uint8Array;
  report: ColorReport;
  usedBytes: number;
  encoderMs: number;
  frames: number;
  width: number;
  height: number;
  note?: string;
  frameColors: number[];
  warnings: string[];
}

const ENCODERS: { id: EncoderPreset; label: string; desc: string }[] = [
  {
    id: 'gifski',
    label: 'gifski 高保真',
    desc: '跨帧共享调色板 + 时序抖动，每帧可用上千色，画质最好',
  },
  {
    id: 'gifenc-fast',
    label: 'gifenc 极速',
    desc: '纯 JS 编码，适合草图预览，色深较浅',
  },
  {
    id: 'gifenc-small',
    label: 'gifenc 小体积',
    desc: '限制 128 色，用于强行落到体积上限',
  },
];

export default function ExportPanel({ onClose }: { onClose: () => void }) {
  const scene = useEditor((s) => s.scene);
  const presetId = useEditor((s) => s.presetId);
  const preset = getPreset(presetId);

  const [encoder, setEncoder] = useState<EncoderPreset>('gifski');
  // 85 是实测的最优区间：相对 90 体积小 30%、速度快一倍，
  // 而平均色差只从 0.38 升到 0.48（仍远低于肉眼可辨阈值 1.0）。
  const [quality, setQuality] = useState(85);
  const [dither, setDither] = useState(true);
  const [autoFit, setAutoFit] = useState(preset.maxBytes > 0);
  // 输出尺寸/帧率默认跟**画布**走，而不是预设：画布就是用户看到的东西，
  // 导出跟画布不一致时内容会被等比缩放后居中留白（四周多出边）。
  // 正常情况下画布尺寸就等于预设尺寸，两者一致。
  const [outW, setOutW] = useState(() => useEditor.getState().scene.width);
  const [outH, setOutH] = useState(() => useEditor.getState().scene.height);
  const [fps, setFps] = useState(() => useEditor.getState().scene.fps);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<{
    phase: string;
    p: number;
    attempt?: number;
    maxAttempts?: number;
  }>({ phase: '', p: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const previewRef = useRef<HTMLImageElement>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [elapsed, setElapsed] = useState(0);
  /** 当前这次编码的取消句柄；关闭面板 / 点取消都要真的把后台停掉 */
  const abortRef = useRef<AbortController | null>(null);

  // 面板被关掉时（包括编码中直接点遮罩）立刻终止 Worker。
  // 之前关掉面板后编码还在后台跑几十秒，重新打开再编码会排在旧任务后面。
  useEffect(() => () => abortRef.current?.abort(), []);

  // 编码计时：让用户看到页面还在动，而不是对着卡住的进度条发呆
  useEffect(() => {
    if (phase !== 'running') return;
    const startedAt = Date.now();
    setElapsed(0);
    const timer = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 200);
    return () => clearInterval(timer);
  }, [phase]);

  // 换预设时画布尺寸会跟着变，输出参数也要跟着走。
  // 依赖只放 presetId：图层编辑不该重置用户在这里手动调过的输出尺寸。
  useEffect(() => {
    const s = useEditor.getState().scene;
    setOutW(s.width);
    setOutH(s.height);
    setFps(s.fps);
    setAutoFit(preset.maxBytes > 0);
  }, [presetId, preset.maxBytes]);

  const run = async () => {
    // 如果上一次还没结束（例如体积自适应正在跑），先停掉，避免两轮并行抢 Worker
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setPhase('running');
    setError('');
    setResult(null);
    setProgress({ phase: tr('准备'), p: 0 });
    setPreviewUrl('');

    const report = (ph: string, p: number, meta?: { attempt?: number; maxAttempts?: number }) =>
      setProgress({ phase: ph, p, attempt: meta?.attempt, maxAttempts: meta?.maxAttempts });

    try {
      const { assetStore } = await import('../store/editor');
      const base = {
        scene,
        assets: assetStore,
        preset: encoder,
        quality,
        maxColors: 256,
        dither,
        transparent: preset.transparent,
        outWidth: outW,
        outHeight: outH,
        fps,
        signal: ac.signal,
      };

      const res = autoFit && preset.maxBytes > 0
        ? await encodeToTargetSize(base, preset.maxBytes, report)
        : await encodeGif({ ...base, onProgress: report });

      // 旧的一轮被新的一轮取代时，别再把它迟到的结果写进界面
      if (abortRef.current !== ac) return;

      const blob = new Blob([res.bytes.slice().buffer as ArrayBuffer], { type: 'image/gif' });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);

      setResult({
        bytes: res.bytes,
        report: res.report,
        usedBytes: res.usedBytes,
        encoderMs: res.encoderMs,
        frames: res.frames,
        width: res.width,
        height: res.height,
        note: 'note' in res ? (res as { note: string }).note : undefined,
        frameColors: res.frameColors,
        warnings: res.warnings ?? [],
      });
      setPhase('done');
    } catch (e) {
      // 用户主动取消不是错误：安静回到可再次编码的状态，不弹红框
      if (isEncodeAbortError(e) || ac.signal.aborted) {
        if (abortRef.current === ac) {
          setPhase('idle');
          setProgress({ phase: '', p: 0 });
          setElapsed(0);
        }
        return;
      }
      if (abortRef.current !== ac) return;
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
    }
  };

  const cancel = () => {
    const ac = abortRef.current;
    abortRef.current = null;
    ac?.abort();
    setPhase('idle');
    setProgress({ phase: '', p: 0 });
    setElapsed(0);
  };

  /** 编码中关闭弹窗 = 取消编码（但不关面板，用户可以直接改参数重来） */
  const handleClose = () => {
    if (phase === 'running') cancel();
    else onClose();
  };

  const download = () => {
    if (!result) return;
    const blob = new Blob([result.bytes.slice().buffer as ArrayBuffer], { type: 'image/gif' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const suffix =
      preset.platform === 'wechat'
        ? presetId === 'wechat-sticker'
          ? 'wechat-240'
          : presetId === 'wechat-moments'
            ? 'moments-540'
            : 'wechat-chat'
        : preset.platform === 'xiaohongshu'
          ? presetId === 'xhs-chat'
            ? 'xhs-chat-300'
            : 'xhs'
          : preset.platform === 'douyin'
            ? presetId === 'douyin-v'
              ? 'douyin-v-540x960'
              : 'douyin-240'
            : 'hd';
    a.download = `colortrue-${suffix}-${Date.now().toString(36)}.gif`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  const overLimit = preset.maxBytes > 0 && result !== null && result.usedBytes > preset.maxBytes;

  const plannedFrames = planFrameCount(scene.duration, fps);
  const budgetCheck = checkFrameBudget(outW, outH, plannedFrames);
  // 画布上没有任何可见图层时不许编码：否则会安静地产出一个「只有背景」的 GIF，
  // 质检报告还全是绿点，用户只会以为工具坏了，或者把空 GIF 发出去。
  const visibleLayers = scene.layers.filter((l) => l.visible).length;

  return (
    <Modal
      title={tr('导出 GIF')}
      hint={
        <>
          {tr(preset.label)} {tr('· 目标')} {outW}×{outH} · {fps}fps ·{' '}
          {preset.maxBytes > 0 ? tr('上限 {0}', (formatBytes(preset.maxBytes))) : tr('不限制体积')}
        </>
      }
      className="export-modal"
      onClose={handleClose}
      closeLabel={phase === 'running' ? tr('取消编码') : tr('关闭弹窗')}
      closeText={phase === 'running' ? tr('取消编码') : undefined}
    >
      <div className="export-body">
          <div className="export-settings">
            <div className="panel-title" id="encoder-label">{tr('编码器')}</div>
            <div className="encoder-list" role="radiogroup" aria-labelledby="encoder-label">
              {ENCODERS.map((e) => (
                <button
                  key={e.id}
                  role="radio"
                  aria-checked={encoder === e.id}
                  className={`encoder-card ${encoder === e.id ? 'active' : ''}`}
                  onClick={() => setEncoder(e.id)}
                >
                  <div className="encoder-name">
                    {tr(e.label)}
                    {e.id === 'gifski' && <span className="tag good">{tr('推荐')}</span>}
                  </div>
                  <div className="hint">{tr(e.desc)}</div>
                </button>
              ))}
            </div>

            {encoder === 'gifski' && (
              <Field style={{ marginTop: 12 }} label={tr('编码质量')} value={quality}>
                {(id) => (
                  <>
                    <input
                      id={id}
                      type="range"
                      min={10}
                      max={100}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                    />
                    <div className="hint">{tr('100 为最高画质。85 是实测的甜点：体积和速度都明显优于 90，画质差异肉眼看不出来。 gifski 会在整段动画上做调色板优化，避免逐帧跳色。')}</div>
                  </>
                )}
              </Field>
            )}

            {encoder !== 'gifski' && (
              <label className="row" style={{ marginTop: 12, cursor: 'pointer' }}>
                <input type="checkbox" checked={dither} onChange={(e) => setDither(e.target.checked)} />
                <span>{tr('启用 Oklab 感知抖动')}</span>
              </label>
            )}

            <div className="divider" />

            <div className="panel-title">{tr('输出')}</div>
            <div className="row">
              <Field className="grow" label={tr('宽')}>
                {(id) => (
                  <input
                    id={id}
                    className="input mono"
                    type="number"
                    value={outW}
                    onChange={(e) => setOutW(Math.max(8, Number(e.target.value) || 8))}
                  />
                )}
              </Field>
              <Field className="grow" label={tr('高')}>
                {(id) => (
                  <input
                    id={id}
                    className="input mono"
                    type="number"
                    value={outH}
                    onChange={(e) => setOutH(Math.max(8, Number(e.target.value) || 8))}
                  />
                )}
              </Field>
              <Field className="grow" label={tr('帧率')}>
                {(id) => (
                  <input
                    id={id}
                    className="input mono"
                    type="number"
                    min={2}
                    max={40}
                    value={fps}
                    onChange={(e) => setFps(Math.max(2, Math.min(40, Number(e.target.value) || 12)))}
                  />
                )}
              </Field>
            </div>

            {budgetCheck.ok ? (
              <div className="hint" style={{ marginTop: 6 }}>{tr('约')} {(outW * outH * 4 * plannedFrames / 1048576).toFixed(0)} {tr('MB 帧缓存 ·')}{' '}
                {plannedFrames} {tr('帧 @')} {scene.duration.toFixed(1)}s
              </div>
            ) : (
              <div className="warn-box" style={{ marginTop: 8 }}>{tr('⚠ 这个尺寸编不动：')}{plannedFrames} {tr('帧需要约')}{' '}
                {(outW * outH * 4 * plannedFrames / 1048576).toFixed(0)} {tr('MB 帧缓存， 超过浏览器上限（256 MB）。')}<div style={{ marginTop: 4 }}>{tr('建议：尺寸降到 720 以内，或把帧率/时长调小。')}{outW * outH <= 720 * 720 ? '' : tr('当前尺寸最多约 {0} 帧。', (maxFramesFor(outW, outH)))}
                </div>
              </div>
            )}

            {preset.maxBytes > 0 && (
              <label className="row" style={{ marginTop: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={autoFit} onChange={(e) => setAutoFit(e.target.checked)} />
                <span>{tr('自动压到')} {formatBytes(preset.maxBytes)} {tr('以内')}<span className="hint" style={{ display: 'block', marginLeft: 0 }}>{tr('二分搜索质量/色数/帧率，画质与体积两头兼顾')}</span>
                </span>
              </label>
            )}

            {preset.transparent && (
              <div className="hint" style={{ marginTop: 8 }}>{tr('该预设要求透明背景。透明区域只支持 1bit alpha，边缘会有锯齿，建议给主体加描边。')}</div>
            )}

            <button
              className="btn primary"
              style={{ width: '100%', marginTop: 14, padding: '9px 0' }}
              onClick={run}
              disabled={phase === 'running' || !budgetCheck.ok || visibleLayers === 0}
              title={
                visibleLayers === 0
                  ? tr('画布还没有内容')
                  : budgetCheck.ok
                    ? undefined
                    : budgetCheck.message
              }
            >
              {phase === 'running' ? (
                <>
                  <span className="spin">◌</span>{' '}
                  {progress.attempt ? `${tr('第 {0}/{1} 轮', (progress.attempt), (progress.maxAttempts ?? 7))} · ` : ''}
                  {progress.phase} {(progress.p * 100).toFixed(0)}%
                </>
              ) : visibleLayers === 0 ? (
                tr('画布还没有内容 · 先加点东西')
              ) : budgetCheck.ok ? (
                tr('开始编码')
              ) : (
                tr('尺寸过大 · 请调小后再编码')
              )}
            </button>

            {phase === 'running' && (
              <>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${progress.p * 100}%` }} />
                </div>
                {/* 编码中给一个明确的出口：之前只能关掉整个面板，
                    关掉后后台还在继续算，用户不知道到底停没停 */}
                <button className="btn sm" style={{ width: '100%', marginTop: 8 }} onClick={cancel}>
                  {tr('取消编码')}
                </button>
              </>
            )}

            {error && (
              <div className="error-box" style={{ marginTop: 10 }}>
                {error}
              </div>
            )}
          </div>

          <div className="export-preview">
            <div className="panel-title">{tr('预览与质检')}</div>
            {!result && phase !== 'running' && (
              <div className="preview-empty">
                <div style={{ fontSize: 30, marginBottom: 8, opacity: 0.5 }}>◇</div>
                <div className="hint">{tr('点击「开始编码」后，这里会显示导出的 GIF，并给出实测色差报告')}</div>
                {/* 空白区原本什么都不放，但用户此刻最想知道的是「会导出成什么样」。
                    把规格提前列出来，能省掉一次「编完才发现尺寸不对」的返工。 */}
                <dl className="spec-list">
                  <div>
                    <dt>{tr('输出尺寸')}</dt>
                    <dd className="mono">
                      {outW}×{outH}
                      {outW !== preset.width || outH !== preset.height ? tr('（已偏离预设）') : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>{tr('帧数与时长')}</dt>
                    <dd className="mono">
                      {plannedFrames} {tr('帧 ·')} {tidy(scene.duration, 1)}s @ {fps}fps
                    </dd>
                  </div>
                  <div>
                    <dt>{tr('体积上限')}</dt>
                    <dd className="mono">
                      {preset.maxBytes > 0
                        ? `${formatBytes(preset.maxBytes)}${autoFit ? tr('（自动压到以内）') : tr('（未启用自动压缩）')}`
                        : tr('不限')}
                    </dd>
                  </div>
                  <div>
                    <dt>{tr('背景')}</dt>
                    <dd className="mono">{preset.transparent ? tr('透明') : tr('不透明')}</dd>
                  </div>
                  <div>
                    <dt>{tr('编码器')}</dt>
                    <dd className="mono">{tr(ENCODERS.find((e) => e.id === encoder)?.label ?? '')}</dd>
                  </div>
                </dl>
                {/* 输出尺寸和画布不一致时必须说清楚：内容会被等比缩放后居中留白，
                    用户只会看到「四周多出一圈边」，不知道是自己改出来的 */}
                {(outW !== scene.width || outH !== scene.height) && (
                  <div className="warn-box" style={{ marginTop: 8 }}>
                    {tr('输出尺寸与画布（{0}×{1}）不一致：内容会等比缩放后居中，四周留边。', (scene.width), (scene.height))}
                  </div>
                )}
              </div>
            )}
            {phase === 'running' && (
              <div className="preview-empty">
                <span className="spin" style={{ fontSize: 26 }}>
                  ◌
                </span>
                <div className="hint" style={{ marginTop: 8 }}>
                  {progress.attempt
                    ? `${tr('第 {0}/{1} 轮', (progress.attempt), (progress.maxAttempts ?? 7))} · `
                    : ''}
                  {tr(progress.phase)}… {(progress.p * 100).toFixed(0)}%
                  {elapsed > 0 && <span style={{ opacity: 0.6 }}> {tr('· 已用')} {elapsed.toFixed(1)}s</span>}
                </div>
                <button className="btn sm" style={{ marginTop: 10 }} onClick={cancel}>
                  {tr('取消编码')}
                </button>
                {progress.phase === '编码' && (
                  <div className="hint" style={{ marginTop: 4, opacity: 0.75, maxWidth: 260 }}>{tr('gifski 正在为整段动画挑最优调色板，这一步不返回进度，但一直在跑')}</div>
                )}
              </div>
            )}
            {result && (
              <>
                <div className={`gif-preview ${preset.transparent ? 'checker' : ''}`}>
                  {previewUrl && <img ref={previewRef} src={previewUrl} alt={tr('导出预览')} />}
                </div>

                <div className="report">
                  {result.report.comparedPixels === 0 && (
                    <div className="report-row">
                      <span className="report-label">{tr('色差统计')}</span>
                      <span className="report-detail" style={{ gridColumn: '2 / -1' }}>{tr('画面全透明，无可比像素。请添加内容后重试。')}</span>
                    </div>
                  )}
                  <ReportRow
                    label={tr('文件体积')}
                    value={formatBytes(result.usedBytes)}
                    status={overLimit ? 'bad' : preset.maxBytes > 0 ? 'good' : 'neutral'}
                    detail={
                      preset.maxBytes > 0
                        ? overLimit
                          ? tr('超出 {0}', (formatBytes(result.usedBytes - preset.maxBytes)))
                          : tr('余量 {0}', (formatBytes(preset.maxBytes - result.usedBytes)))
                        : undefined
                    }
                  />
                  {result.report.comparedPixels > 0 && (
                    <>
                      <ReportRow
                        label={tr('平均色差 ΔE')}
                        value={result.report.meanDeltaE.toFixed(2)}
                        status={
                          result.report.meanDeltaE < 1
                            ? 'good'
                            : result.report.meanDeltaE < 3
                              ? 'warn'
                              : 'bad'
                        }
                        detail={
                          result.report.meanDeltaE < 1
                            ? tr('人眼不可分辨')
                            : result.report.meanDeltaE < 3
                              ? tr('细看可察觉')
                              : tr('明显偏色')
                        }
                      />
                      <ReportRow
                        label={tr('95% 分位 ΔE')}
                        value={result.report.p95DeltaE.toFixed(2)}
                        status={
                          result.report.p95DeltaE < 2
                            ? 'good'
                            : result.report.p95DeltaE < 5
                              ? 'warn'
                              : 'bad'
                        }
                      />
                      <ReportRow
                        label={tr('最差 ΔE')}
                        value={result.report.worstDeltaE.toFixed(2)}
                        status={
                          result.report.worstDeltaE < 4
                            ? 'good'
                            : result.report.worstDeltaE < 8
                              ? 'warn'
                              : 'bad'
                        }
                        detail={tr('大面积高误差才算问题')}
                      />
                      <ReportRow
                        label={tr('色带倾向')}
                        value={result.report.bandingScore.toFixed(1)}
                        status={
                          result.report.bandingScore < 18
                            ? 'good'
                            : result.report.bandingScore < 40
                              ? 'warn'
                              : 'bad'
                        }
                        detail={tr('越低渐变更平滑')}
                      />
                      <ReportRow
                        label={tr('比对像素')}
                        value={result.report.comparedPixels.toLocaleString()}
                        status="neutral"
                        detail={tr('透明边缘已剔除')}
                      />
                    </>
                  )}
                  <ReportRow
                    label={tr('实际输出')}
                    value={`${result.width}×${result.height}`}
                    status={
                      result.width === outW && result.height === outH ? 'neutral' : 'warn'
                    }
                    detail={result.width === outW && result.height === outH ? tr('与设定一致') : tr('已按引擎限制调整')}
                  />
                  <ReportRow
                    label={tr('帧数 / 编码耗时')}
                    value={tr('{0} 帧 · {1}s', (result.frames), ((result.encoderMs / 1000).toFixed(1)))}
                    status="neutral"
                  />
                  <ReportRow
                    label={tr('每帧色数')}
                    value={`${Math.min(...result.frameColors)}–${Math.max(...result.frameColors)}`}
                    status={Math.min(...result.frameColors) > 200 ? 'good' : 'warn'}
                    detail={tr('平均 {0} 色', (Math.round(result.frameColors.reduce((a, b) => a + b, 0) / Math.max(1, result.frameColors.length))))}
                  />
                </div>

                {result.warnings.length > 0 && (
                  <div className="warn-box">
                    {result.warnings.map((w, i) => (
                      <div key={i}>⚠ {w}</div>
                    ))}
                  </div>
                )}

                {result.note && <div className="note-box">{result.note}</div>}

                <div className="row" style={{ marginTop: 12, gap: 8 }}>
                  <button className="btn primary grow" onClick={download}>{tr('下载 GIF')}</button>
                  <button className="btn" onClick={run}>{tr('重新编码')}</button>
                </div>

                <div className="hint" style={{ marginTop: 10, lineHeight: 1.6 }}>
                  {presetId === 'wechat-sticker' ? (
                    <>{tr('投稿微信表情开放平台前请确认：240×240、透明底、≤500KB、时长 ≤3 秒。 一套需 8~24 张，且须全部为动态或全部为静态。')}</>
                  ) : presetId === 'xhs-chat' ? (
                    <>{tr('小红书群聊与评论表情走「表情包」面板发送，300×300 透明底最稳。 动图建议控制在 2 秒内的短循环，体积压到 2MB 内，加载更快、不易被转成静态图。')}</>
                  ) : presetId === 'douyin-chat' ? (
                    <>{tr('抖音群聊只有走「表情包 → 添加自定义表情」才能保留动态，直接发图文会被转成静帧。 单张建议 ≤5MB、时长 2 秒内，240×240 是表情面板的实际显示尺寸，做更大只是白占体积。')}</>
                  ) : presetId === 'douyin-v' ? (
                    <>{tr('竖屏贴片导出时保持透明底，直接拖进剪映即可叠在画面上。若要发布成抖音图文，平台会把 GIF 转成静帧，动态只在视频里保留。')}</>
                  ) : preset.platform === 'xiaohongshu' ? (
                    <>{tr('小红书正文 GIF 上限 10MB，但笔记里内嵌显示宽度只有 540px 左右， 导出 540 宽就够清晰，体积还能小一半以上。若上传后不动， 说明被转成了静态图，可改成 3 秒内的短循环或改发 WebP。')}</>
                  ) : (
                    <>{tr('导出后可直接分享。朋友圈动图建议控制在 5MB 内，首帧要能独立表达信息。')}</>
                  )}
                </div>

                {(presetId === 'xhs-chat' || presetId === 'douyin-chat') && (
                  <div className="hint" style={{ marginTop: 6, lineHeight: 1.6 }}>{tr('添加方式：先把这个 GIF 存进相册 → 在聊天框点「表情 / 贴纸」→ 找到「添加」或 「+」→ 从相册选这张 GIF。直接从相册当图片发送，平台会压成静态图。')}</div>
                )}
              </>
            )}
          </div>
        </div>
    </Modal>
  );
}

function ReportRow({
  label,
  value,
  status,
  detail,
}: {
  label: string;
  value: string;
  status: 'good' | 'warn' | 'bad' | 'neutral';
  detail?: string;
}) {
  return (
    <div className="report-row">
      <span className="report-label">{label}</span>
      <span className="report-value mono">{value}</span>
      {detail && <span className="report-detail">{detail}</span>}
      <span className={`report-dot ${status}`} />
    </div>
  );
}