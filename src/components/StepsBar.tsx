import { useEditor } from '../store/editor';
import { tr } from '../lib/i18n';

/**
 * 简单版的三步引导条：加内容 → 拖动调整 → 导出。
 *
 * 简单版把时间轴、关键帧、变换数值这些都藏起来了，界面上剩下的东西需要一句话
 * 告诉用户「接下来该干什么」，否则他看到的是一堆没有顺序的按钮。
 *
 * 当前步骤跟着现场走：画布空 → 第 1 步；选中了图层 → 第 2 步；否则 → 第 3 步。
 *
 * 这里只做引导，不放导出按钮：顶栏右上角已经有一个，再摆一个会在同一屏出现两个
 * 一模一样的主按钮，反而让人犹豫该点哪个。
 */
export default function StepsBar() {
  const layerCount = useEditor((s) => s.scene.layers.length);
  const selectedId = useEditor((s) => s.selectedLayerId);

  const current = layerCount === 0 ? 1 : selectedId ? 2 : 3;
  const steps = [
    { n: 1, label: tr('加内容'), hint: tr('左侧点一下，或直接拖文件进来') },
    { n: 2, label: tr('拖动调整'), hint: tr('在画布上拖动图层，右侧改文字和颜色') },
    { n: 3, label: tr('导出 GIF'), hint: tr('右上角导出，尺寸体积自动合规') },
  ];

  return (
    <div className="steps-bar" role="list" aria-label={tr('三步做出 GIF')}>
      {steps.map((s) => (
        <div
          key={s.n}
          role="listitem"
          className={`step ${current === s.n ? 'on' : ''} ${current > s.n ? 'done' : ''}`}
          aria-current={current === s.n ? 'step' : undefined}
        >
          <span className="step-n">{s.n}</span>
          <span className="step-text">
            <b>{s.label}</b>
            <span className="step-hint">{s.hint}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
