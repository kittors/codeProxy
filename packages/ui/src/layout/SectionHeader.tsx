import type { ReactNode } from "react";

/**
 * 卡片和分区的头：左边标题加一行说明，右边操作，整体上下居中。
 *
 * 以前每张卡各写一份，有的按钮贴着第一行，有的贴着顶边，同一页里高低不一。
 * 头的高度至少 32px（一个 sm 按钮的高度），没有操作的卡和有操作的卡标题在同一条线上。
 */
export function SectionHeader({
  title,
  titleId,
  as: Heading = "h3",
  icon,
  meta,
  description,
  actions,
  headingProps,
  className,
}: {
  title?: ReactNode;
  titleId?: string;
  as?: "h2" | "h3" | "h4";
  /** 标题左边的图标，和整块文字居中。 */
  icon?: ReactNode;
  /** 标题右边的计数、状态标签或小注。 */
  meta?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  headingProps?: Record<`data-${string}`, string>;
  className?: string;
}) {
  return (
    <header
      data-section-header=""
      className={[
        "flex min-h-8 min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {title ? (
              <Heading
                id={titleId}
                className="min-w-0 text-base leading-6 font-semibold tracking-tight text-sn-label"
                {...headingProps}
              >
                {title}
              </Heading>
            ) : null}
            {meta ? <span className="text-xs leading-4 text-sn-label3">{meta}</span> : null}
          </div>
          {description ? (
            <p className="mt-0.5 text-xs leading-4 text-sn-label3">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
