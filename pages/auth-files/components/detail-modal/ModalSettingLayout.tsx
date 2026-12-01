import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { HoverTooltip } from "@code-proxy/ui";

export type ModalSettingControlWidth = "auto" | "sm" | "md" | "lg" | "full";

const CONTROL_GRID_CLASS: Record<Exclude<ModalSettingControlWidth, "full">, string> = {
  auto: "sm:grid-cols-[minmax(0,1fr)_auto]",
  sm: "sm:grid-cols-[minmax(0,1fr)_10rem]",
  md: "sm:grid-cols-[minmax(0,1fr)_21rem]",
  lg: "sm:grid-cols-[minmax(0,1fr)_21rem]",
};

/** 遵循 Satin 1.5–1.75px 圆头描边规范的圆圈问号图标（Satin 内置图标库无 help-circle，CircleHelp 原指向 info）。 */
function HelpCircleGlyph() {
  return (
    <svg
      width={13}
      height={13}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="sn-ic"
      aria-hidden="true"
      data-icon="help-circle"
    >
      <circle cx="12" cy="12" r="9.5" className="sn-ic-d" />
      <path d="M9.4 9.25a2.7 2.7 0 0 1 5.2 1c0 1.75-2.6 2.35-2.6 3.5" />
      <circle cx="12" cy="16.9" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * 精巧 `?` 详细说明触发器：无框纯图标 ghost，悬停或键盘聚焦弹出 Satin Tooltip。
 * 用于收纳较长的技术背景/规则说明，避免在弹窗内堆砌大段灰字。
 */
export function FieldInfoTooltip({
  content,
  label,
}: {
  content: ReactNode;
  label?: string;
}) {
  const { t } = useTranslation();
  if (!content) return null;
  const ariaLabel = label ?? t("auth_files.detail_more_info");
  return (
    <HoverTooltip content={content} placement="top">
      <button
        type="button"
        aria-label={ariaLabel}
        className="sn-btn sn-ghost sn-ibtn !size-5 !min-h-0 !min-w-0 shrink-0 rounded-full !p-0 text-sn-label3 hover:text-sn-label focus-visible:text-sn-label"
      >
        <HelpCircleGlyph />
      </button>
    </HoverTooltip>
  );
}

/**
 * 弹窗设置页分组：纯通透底色 + 精炼分区标题 + 1px 细分割线，严禁在白弹窗里套灰底卡片。
 */
export function ModalSettingSection({
  title,
  action,
  children,
  testId,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section className="min-w-0" data-testid={testId}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold text-sn-label3">{title}</h3>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="divide-y divide-sn-line border-t border-sn-line">{children}</div>
    </section>
  );
}

/**
 * 弹窗设置行：左标题 + `?` 详细说明 + 一句话短提示，右紧凑定宽控件（彻底消除满宽面条下拉框）。
 */
export function ModalSettingRow({
  label,
  htmlFor,
  description,
  infoTooltip,
  error,
  control,
  controlWidth = "md",
  children,
  className,
  testId,
}: {
  label: ReactNode;
  htmlFor?: string;
  description?: ReactNode;
  infoTooltip?: ReactNode;
  error?: ReactNode;
  control?: ReactNode;
  controlWidth?: ModalSettingControlWidth;
  children?: ReactNode;
  className?: string;
  testId?: string;
}) {
  const LabelTag = htmlFor ? "label" : "span";
  const isFull = controlWidth === "full";
  return (
    <div
      className={["min-w-0 py-3.5", className].filter(Boolean).join(" ")}
      data-testid={testId}
    >
      <div
        className={[
          "grid min-w-0 gap-x-8 gap-y-2.5",
          isFull
            ? "grid-cols-1"
            : ["grid-cols-1 sm:items-center", CONTROL_GRID_CLASS[controlWidth]].join(" "),
        ].join(" ")}
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <LabelTag
              {...(htmlFor ? { htmlFor } : {})}
              className="text-sm font-medium text-sn-label"
            >
              {label}
            </LabelTag>
            {infoTooltip ? <FieldInfoTooltip content={infoTooltip} /> : null}
          </div>
          {description ? (
            <p className="mt-0.5 text-xs leading-5 text-sn-label3">{description}</p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-1 text-xs leading-5 text-sn-danger">
              {error}
            </p>
          ) : null}
        </div>
        {control ? (
          <div
            className={[
              "min-w-0",
              controlWidth === "auto" ? "sm:justify-self-end" : "sm:w-full",
            ].join(" ")}
          >
            {control}
          </div>
        ) : null}
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}
