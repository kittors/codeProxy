import { cn } from "../../utils/selectStyles";

/**
 * 行内和按钮里的「进行中」：一条线分成两路，光点轮流走到头。颜色跟随文字，尺寸同其他图标。
 *
 * 旁边已经有文字说明状态时它是装饰，不传 `label`；单独出现、别处没有说明时传 `label` 给读屏。
 * 「刷新」按钮不用它：那里转的是刷新图标自己，表示这个按钮正在生效。
 */
export function BusyIcon({
  size = 16,
  label,
  className,
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      className={cn("rl-mini", className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      {...(label ? { role: "status", "aria-label": label } : { "aria-hidden": true })}
    >
      <path className="rl-mb" d="M2.5 12H8c6 0 4.5-7 10-7M8 12c6 0 4.5 7 10 7" />
      <path className="rl-mr" pathLength="100" d="M2.5 12H8c6 0 4.5-7 10-7" />
      <path className="rl-mr" pathLength="100" d="M2.5 12H8c6 0 4.5 7 10 7" />
      <circle className="rl-md" cx="20.5" cy="5" r="2" />
      <circle className="rl-md" cx="20.5" cy="19" r="2" />
    </svg>
  );
}
