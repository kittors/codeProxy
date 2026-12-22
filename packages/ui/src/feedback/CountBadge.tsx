import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils/selectStyles";

export interface CountBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** 选中态使用主色实底；默认中性淡底。 */
  active?: boolean;
  /** 未选中态的底色：默认浅中性底（标题/导航），在浅灰轨道（如分段标签栏）上可用 raised。 */
  surface?: "subtle" | "raised";
  children: ReactNode;
}

/**
 * 标签页、导航与标题旁的计数角标：
 * 高 16px、最小宽 16px、左右内边距 4px、11/16、距前置文字 6px（ml-1.5），与文字同一中线。
 */
export function CountBadge({
  active = false,
  surface = "subtle",
  className,
  children,
  ...props
}: CountBadgeProps) {
  const toneClass = active
    ? "bg-sn-accent text-sn-on-primary"
    : surface === "raised"
      ? "bg-sn-raised text-sn-label2 shadow-xs"
      : "bg-sn-subtle text-sn-label2";

  return (
    <span
      {...props}
      className={cn(
        "ml-1.5 inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 align-middle text-2xs font-semibold tabular-nums whitespace-nowrap",
        toneClass,
        className,
      )}
    >
      {children}
    </span>
  );
}
