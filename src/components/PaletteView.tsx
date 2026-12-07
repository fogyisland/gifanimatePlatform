import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, assetStore } from '../store/editor';
import { drawScene, createCanvas } from '../lib/renderer';
import { tr } from '../lib/i18n';

/**
 * 调色板可视化：把当前帧的像素聚类成 256 色，
 * 直观展示"这张图到底能不能用 256 色表达"。
 * 每个色块同时标注该色占画面的比例。
 */
export default function PaletteView() {
  const scene = useEditor((s) => s.scene);
  const time = useEditor((s) => s.time);
  const assetsVersion = useEditor((s) => s.assetsVersion);
  const [colors, setColors] = useState<{ hex: string; weight: number }[]>([]);
  const [uniqueCount, setUniqueCount] = useState(0);
  const srcRef = useRef<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null>(null);
  const analyzed = useRef(0);

  useEffect(() => {
    if (!srcRef.current) srcRef.current = createCanvas(scene.width, scene.height);
    const { canvas, ctx } = srcRef.current;
    if (canvas.width !== scene.width || canvas.height !== scene.height) {
      canvas.width = scene.width;
      canvas.height = scene.height;
    }
    drawScene(ctx, scene, { time, assets: assetStore });

    // 降采样分析，避免大图卡顿
    const SAMPLE = 96;
    const { ctx: sctx } = createCanvas(SAMPLE, SAMPLE);
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(canvas, 0, 0, SAMPLE, SAMPLE);
    const data = sctx.getImageData(0, 0, SAMPLE, SAMPLE).data;

    const bins = new Map<number, number>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 8) continue;
      // 5bit 分箱
      const key =
        ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      bins.set(key, (bins.get(key) || 0) + 1);
    }

    const total = Array.from(bins.values()).reduce((a, b) => a + b, 0) || 1;
    const sorted = Array.from(bins.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 192)
      .map(([k, n]) => {
        // 粗分箱取中值
        const r = ((k >> 10) & 31) * 8 + 4;
        const g = ((k >> 5) & 31) * 8 + 4;
        const b = (k & 31) * 8 + 4;
        return {
          hex: `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
          weight: n / total,
        };
      });

    setColors(sorted);
    setUniqueCount(bins.size);
    analyzed.current = Date.now();
  }, [scene, time, assetsVersion]);

  const coverage = useMemo(() => colors.reduce((a, c) => a + c.weight, 0), [colors]);
  const over256 = uniqueCount > 256;

  return (
    <div className="palette-view">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <span className="panel-title" style={{ margin: 0 }}>{tr('当前帧色彩')}</span>
        <span className={`tag ${over256 ? 'warn' : 'good'}`}>
          {uniqueCount} {tr('色')}{over256 ? tr(' → 需量化') : tr(' → 无损')}
        </span>
      </div>
      <div className="palette-strip">
        {colors.map((c, i) => (
          <div
            key={i}
            className="palette-chip"
            style={{ background: c.hex, flexGrow: Math.max(0.5, c.weight * 100) }}
            title={`${c.hex} · ${(c.weight * 100).toFixed(1)}%`}
          />
        ))}
      </div>
      <div className="hint" style={{ marginTop: 5 }}>{tr('前')} {colors.length} {tr('个主色覆盖')} {Math.min(100, coverage * 100).toFixed(1)}{tr('% 画面。')}{over256
          ? tr(' GIF 上限 256 色，超出部分会被压缩 —— 这正是普通工具掉色的根源。')
          : tr(' 色彩在此处可直接无损写入 GIF。')}
      </div>
    </div>
  );
}