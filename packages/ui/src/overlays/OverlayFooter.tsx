import type { ReactNode } from "react";

/**
 * 弹窗、确认框、抽屉、一次性凭证弹窗共用的页脚布局。
 * 左侧可放一句说明，右侧为「取消」（描边）+ 主操作，按钮间距 8px；
 * 窄屏下按钮平分整行，桌面端靠右对齐（无左侧说明时占满整行以兼容两端分布写法）。
 */
export function OverlayFooter({
  start,
  className,
  children,
}: {
  start?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  if (!children && !start) return null;

  return (
    <div
      data-slot="overlay-footer"
      className={[
        "flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5",
        start ? "justify-between" : "justify-end",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {start ? (
        <div className="min-w-0 flex-1 text-xs leading-4 text-sn-label3">{start}</div>
      ) : null}
      {children ? (
        <div
          className={[
            "flex flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:[&>button]:flex-1",
            start ? "ml-auto" : "w-full",
          ].join(" ")}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
