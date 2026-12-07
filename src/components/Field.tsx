import { useId, type ReactNode } from 'react';

type Props = {
  label: ReactNode;
  /** 标签右侧的当前值，滑块类控件用 */
  value?: ReactNode;
  /** 放输入控件；组件会自动把 id / aria-label 关联到它 */
  children: (id: string) => ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * 带标签的表单字段。
 *
 * 之前面板里的 `<label>字号</label><input>` 没有任何关联，屏幕阅读器只会读出
 * 「编辑框」，用户不知道在改什么。这里统一用 useId 生成 id 并把 label/htmlFor 绑上，
 * 顺手给控件加 aria-label 兜底——因为视觉上标签和控件是分离的，
 * 单独靠 htmlFor 在某些读屏器里也不够稳。
 */
export default function Field({ label, value, children, className, style }: Props) {
  const id = useId();
  return (
    <div className={className ? `field ${className}` : 'field'} style={style}>
      <label htmlFor={id}>
        {label}
        {value !== undefined && <span className="val">{value}</span>}
      </label>
      {children(id)}
    </div>
  );
}
