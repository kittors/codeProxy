import type { ReactNode } from "react";
import { cn } from "../utils/selectStyles";

export interface GridTwoLineCellProps {
  /** 第一行内容：固定高 20px（h-5 leading-5 flex items-center）。 */
  primary: ReactNode;
  /** 第二行内容：固定高 16px（h-4 leading-4 flex items-center）；省略或空时不占额外高度。 */
  secondary?: ReactNode;
  align?: "start" | "center" | "end";
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
  title?: string;
}

const ALIGN_ITEMS = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
} as const;

const ALIGN_JUSTIFY = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
} as const;

/**
 * 表格共用两行单元格（spec §8）：
 * 第一行固定 20px 高（h-5 leading-5），第二行固定 16px 高（h-4 leading-4），
 * 无额外间距；第二行放进度条或小徽标时同样占 16px 垂直居中。
 */
export function GridTwoLineCell({
  primary,
  secondary,
  align = "start",
  className,
  primaryClassName,
  secondaryClassName,
  title,
}: GridTwoLineCellProps) {
  const hasSecondary =
    secondary !== undefined && secondary !== null && secondary !== false && secondary !== "";
  return (
    <span
      title={title}
      className={cn("flex min-w-0 max-w-full flex-col", ALIGN_ITEMS[align], className)}
    >
      <span
        className={cn(
          "flex h-5 min-w-0 max-w-full items-center leading-5",
          ALIGN_JUSTIFY[align],
          primaryClassName,
        )}
      >
        {primary}
      </span>
      {hasSecondary ? (
        <span
          className={cn(
            "flex h-4 min-w-0 max-w-full items-center leading-4",
            ALIGN_JUSTIFY[align],
            secondaryClassName,
          )}
        >
          {secondary}
        </span>
      ) : null}
    </span>
  );
}
