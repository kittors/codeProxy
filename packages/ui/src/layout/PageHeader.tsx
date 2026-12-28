import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils/selectStyles";
import "./quiet.css";

export interface PageHeaderProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** 页面主标题（`h2`，18/24，600；与侧栏菜单同名，标题前不放图标）。 */
  title: ReactNode;
  /** 标题旁的状态或计数（可选）。 */
  meta?: ReactNode;
  /** 标题下方说明（13/20，次要色，离标题 4px；没有时不占位）。 */
  description?: ReactNode;
  /** 右侧操作区（桌面与标题第一行同一中线；<640 时换到标题下方左对齐可换行）。 */
  actions?: ReactNode;
  /** 第三行插槽（标签页或筛选条，离上方 12px）。 */
  children?: ReactNode;
}

/**
 * 全站管理页统一页头（spec §5）：
 * - 第一行最小高 32px，标题与操作同一中线；
 * - 第二行说明离标题 4px；
 * - 第三行标签页或筛选条离上方 12px；
 * - 整体离下方正文 16px。
 */
export function PageHeader({
  title,
  meta,
  description,
  actions,
  children,
  className,
  ...rest
}: PageHeaderProps) {
  const isTextDescription = typeof description === "string" || typeof description === "number";

  return (
    <div
      {...rest}
      data-page-header=""
      className={cn("mb-4 shrink-0 min-w-0", className)}
    >
      <div className="grid min-w-0 sm:min-h-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-3">
        <div className="order-1 flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="min-w-0 truncate text-xl leading-6 font-semibold tracking-tight text-[var(--sn-label)]">
            {title}
          </h2>
          {meta != null && meta !== false ? (
            <div className="flex shrink-0 items-center gap-2">{meta}</div>
          ) : null}
        </div>
        {description != null && description !== false ? (
          isTextDescription ? (
            <p className="order-2 mt-1 text-sm leading-5 text-[var(--sn-label3)] sm:order-3 sm:col-span-2">{description}</p>
          ) : (
            <div className="order-2 mt-1 text-sm leading-5 text-[var(--sn-label3)] sm:order-3 sm:col-span-2">{description}</div>
          )
        ) : null}
        {actions != null && actions !== false ? (
          <div
            data-page-header-actions=""
            className="order-3 mt-2 flex flex-wrap items-center justify-start gap-2 sm:order-2 sm:mt-0 sm:shrink-0 sm:justify-end"
          >
            {actions}
          </div>
        ) : null}
      </div>

      {children != null && children !== false ? (
        <div className="mt-3 min-w-0">{children}</div>
      ) : null}
    </div>
  );
}
