import type { ButtonHTMLAttributes, HTMLAttributes, MouseEventHandler, ReactNode } from "react";
import { X } from "../icons";
import { brandVars, type PlanBadgeTier } from "../brand/BrandBadges";
import { cn } from "../utils/selectStyles";

export type TagTone = "neutral" | "brand" | "ok" | "warn" | "bad" | "info" | PlanBadgeTier;
export type TagSize = "default" | "compact";

interface TagBaseProps {
  /** 标签语义色：中性 / 品牌色 / 状态语义色（ok、warn、bad、info） / 套餐档位（free、entry、pro、max、ultra） */
  tone?: TagTone;
  /** 尺寸：默认 20px 高；compact 16px 高（仅用于密集表格第二行等 16px 槽位）。 */
  size?: TagSize;
  /** `brand` 或套餐档位对应的厂商标识，用于注入品牌色变量 */
  vendor?: string | null;
  /** 提供时在标签末尾渲染 12px 删除按钮 */
  onRemove?: () => void;
  /** 删除按钮的无障碍名称 */
  removeLabel?: string;
  /** 删除按钮是否禁用 */
  removeDisabled?: boolean;
  children: ReactNode;
}

export type TagProps = TagBaseProps &
  (
    | ({ onClick?: undefined } & Omit<HTMLAttributes<HTMLSpanElement>, keyof TagBaseProps | "onClick">)
    | ({ onClick: MouseEventHandler<HTMLButtonElement> } & Omit<
        ButtonHTMLAttributes<HTMLButtonElement>,
        keyof TagBaseProps | "onClick"
      >)
  );

const SIZE_CLASS: Record<TagSize, string> = {
  default: "h-5 px-2 text-xs leading-4",
  compact: "h-4 px-1.5 text-2xs leading-4",
};

const TONE_CLASS: Record<TagTone, string> = {
  neutral: "bg-sn-subtle text-sn-label2",
  ok: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  warn: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  bad: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  info: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  brand:
    "bg-sn-subtle text-sn-label2 colorful:bg-[color-mix(in_oklab,var(--brand)_11%,transparent)] colorful:text-[var(--brand-text)] colorful:dark:bg-[color-mix(in_oklab,var(--brand)_18%,transparent)]",
  free: "bg-sn-subtle text-sn-label3",
  entry: "border border-sn-line-control bg-sn-raised text-sn-label2",
  pro: "border border-[color-mix(in_oklab,var(--brand)_22%,var(--sn-line))] bg-[color-mix(in_oklab,var(--brand)_6%,var(--sn-raised))] text-[var(--brand-text)] dark:border-[color-mix(in_oklab,var(--brand)_30%,var(--sn-line))] dark:bg-[color-mix(in_oklab,var(--brand)_12%,var(--sn-raised))]",
  max: "border border-[color-mix(in_oklab,var(--brand)_28%,var(--sn-line))] bg-[color-mix(in_oklab,var(--brand)_8%,var(--sn-raised))] text-[var(--brand-text)] dark:border-[color-mix(in_oklab,var(--brand)_36%,var(--sn-line))] dark:bg-[color-mix(in_oklab,var(--brand)_14%,var(--sn-raised))]",
  ultra:
    "border border-[color-mix(in_oklab,var(--brand)_34%,var(--sn-line))] bg-[color-mix(in_oklab,var(--brand)_10%,var(--sn-raised))] text-[var(--brand-text)] dark:border-[color-mix(in_oklab,var(--brand)_42%,var(--sn-line))] dark:bg-[color-mix(in_oklab,var(--brand)_16%,var(--sn-raised))]",
};

function usesBrandColor(tone: TagTone): boolean {
  return tone === "brand" || tone === "pro" || tone === "max" || tone === "ultra";
}

/**
 * 分类标签（类型、能力、套餐、品牌）：
 * 默认与 StatusTag 同尺寸（高 20px、左右 8px、12/16、500、full 圆角），无圆点；
 * 支持 compact（16px 高，仅限密集表格第二行）、可点击（传 onClick）和可删除（传 onRemove）。
 */
export function Tag({
  tone = "neutral",
  size = "default",
  vendor,
  onRemove,
  removeLabel = "Remove",
  removeDisabled = false,
  className,
  style,
  children,
  ...props
}: TagProps) {
  const brand = usesBrandColor(tone) ? brandVars(vendor) : null;
  const mergedStyle = brand ? { ...brand.style, ...style } : style;
  const baseClass = cn(
    "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-medium tabular-nums",
    SIZE_CLASS[size],
    onRemove ? (size === "compact" ? "pr-1" : "pr-1.5") : null,
    brand?.className,
    TONE_CLASS[tone],
    className,
  );

  const removeButton = onRemove ? (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onRemove();
      }}
      disabled={removeDisabled}
      aria-label={removeLabel}
      className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sn-ring)] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <X size={12} aria-hidden="true" />
    </button>
  ) : null;

  if ("onClick" in props && typeof props.onClick === "function") {
    const { type = "button", ...buttonProps } = props;
    return (
      <button
        {...buttonProps}
        type={type}
        style={mergedStyle}
        className={cn(
          baseClass,
          "cursor-pointer transition-[filter,background-color,box-shadow] hover:brightness-95 focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--sn-ring)] disabled:cursor-not-allowed disabled:opacity-40",
        )}
      >
        {children}
      </button>
    );
  }

  return (
    <span {...(props as HTMLAttributes<HTMLSpanElement>)} style={mergedStyle} className={baseClass}>
      {children}
      {removeButton}
    </span>
  );
}
