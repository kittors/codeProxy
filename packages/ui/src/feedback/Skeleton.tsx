import type { HTMLAttributes } from "react";

/**
 * 基于 Satin `.sn-sk` 的骨架屏占位：
 * 整列共用一道视口级微光扫过（纯 CSS，1.6s 节奏），尊重 prefers-reduced-motion。
 */
export function Skeleton({
  className,
  rounded = "md",
  ...rest
}: HTMLAttributes<HTMLSpanElement> & {
  className?: string;
  rounded?: "sm" | "md" | "lg" | "full";
}) {
  const roundedClass = {
    sm: "rounded-sm",
    md: "rounded-lg",
    lg: "rounded-2xl",
    full: "rounded-full",
  }[rounded];

  return (
    <span
      aria-hidden
      {...rest}
      className={["sn-sk", roundedClass, className].filter(Boolean).join(" ")}
    />
  );
}

/** 表格/列表的多行骨架。行宽递减，更贴近真实文本块节奏。 */
export function SkeletonLines({ rows = 3, className }: { rows?: number; className?: string }) {
  const widths = ["w-full", "w-11/12", "w-9/12", "w-10/12", "w-8/12"];
  return (
    <div className={["space-y-2.5", className].filter(Boolean).join(" ")} role="presentation">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={`h-3.5 ${widths[index % widths.length]}`} />
      ))}
    </div>
  );
}

/**
 * 页面/弹窗区域的轻量结构骨架：替代裸文字「加载中...」大白洞与居中转圈卡片。
 * 采用纯透底色与极细 1px 分隔线，按标题 + 设置/列表行节奏呈现内容轮廓。
 */
export function SkeletonSection({
  rows = 4,
  header = true,
  className,
  label,
}: {
  rows?: number;
  header?: boolean;
  className?: string;
  label?: string;
}) {
  const titleWidths = ["w-28", "w-36", "w-24", "w-32", "w-40"];
  const subtitleWidths = ["w-56", "w-44", "w-64", "w-48", "w-52"];
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={["space-y-4", className].filter(Boolean).join(" ")}
    >
      {header ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" rounded="sm" />
          <Skeleton className="h-3 w-64" rounded="sm" />
        </div>
      ) : null}
      <div className="divide-y divide-[var(--sn-line)] rounded-xl border border-sn-line bg-sn-raised">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className={`h-3.5 ${titleWidths[index % titleWidths.length]}`} rounded="sm" />
              <Skeleton
                className={`h-3 ${subtitleWidths[index % subtitleWidths.length]}`}
                rounded="sm"
              />
            </div>
            <Skeleton className="h-7 w-20 shrink-0" rounded="md" />
          </div>
        ))}
      </div>
    </div>
  );
}
