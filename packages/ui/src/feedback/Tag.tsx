import type { HTMLAttributes, ReactNode } from "react";
import { brandVars, type PlanBadgeTier } from "../brand/BrandBadges";
import { cn } from "../utils/selectStyles";

export type TagTone = "neutral" | "brand" | PlanBadgeTier;

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  /** 标签语义色：中性 / 品牌色 / 现有套餐档位（free、entry、pro、max、ultra） */
  tone?: TagTone;
  /** `brand` 或套餐档位对应的厂商标识，用于注入品牌色变量 */
  vendor?: string | null;
  children: ReactNode;
}

const TONE_CLASS: Record<TagTone, string> = {
  neutral: "bg-sn-subtle text-sn-label2",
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
 * 与 StatusTag 同尺寸（高 20px、左右 8px、12/16、500、full 圆角），无圆点。
 */
export function Tag({
  tone = "neutral",
  vendor,
  className,
  style,
  children,
  ...props
}: TagProps) {
  const brand = usesBrandColor(tone) ? brandVars(vendor) : null;

  return (
    <span
      {...props}
      style={brand ? { ...brand.style, ...style } : style}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-medium tabular-nums",
        brand?.className,
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
