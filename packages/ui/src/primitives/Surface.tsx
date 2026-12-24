import { type PropsWithChildren } from "react";

export type SurfaceRadius = "md" | "lg" | "xl" | "2xl" | "3xl" | "full";
export type SurfaceTone = "card" | "raised" | "inset" | "plain" | "panel";

// Tailwind must see full class strings — keep these maps static.
// 对齐 spec §4：页面级容器圆角统一 12px（rounded-xl），嵌套子容器 8px（rounded-lg）。
const RADIUS: Record<SurfaceRadius, string> = {
  md: "rounded-lg",
  lg: "rounded-lg",
  xl: "rounded-xl",
  "2xl": "rounded-xl",
  "3xl": "rounded-xl",
  full: "rounded-full",
};

/**
 * Satin 原生表面边框与分层：
 * - 所有容器表面统一采用通透主底色（浅色纯白 / 暗色深石墨 `--sn-raised`）+ 极细 1px 分隔线（`--sn-line`），
 *   彻底消除弹窗/卡片内部堆叠大片浅灰底块（`bg-sn-subtle` 套娃）；
 * - 不透明表面同步导出 `--sn-backdrop`，确保内部冻结列与所在容器底色严丝合缝。
 */
const EDGE = "border border-sn-line";

const TONE: Record<SurfaceTone, string> = {
  card: "bg-sn-raised [--sn-backdrop:var(--sn-raised)]",
  raised: "bg-sn-raised [--sn-backdrop:var(--sn-raised)]",
  inset: "bg-sn-raised [--sn-backdrop:var(--sn-raised)]",
  plain: "bg-sn-raised [--sn-backdrop:var(--sn-raised)]",
  panel: "bg-sn-raised [--sn-backdrop:var(--sn-raised)]",
};

const EDGED_TONES = new Set<SurfaceTone>(["card", "raised", "inset", "plain", "panel"]);

export type SurfaceOptions = {
  tone?: SurfaceTone;
  radius?: SurfaceRadius;
  /** Drop the hairline border for surfaces that only need the fill. */
  bordered?: boolean;
};

/**
 * 全站容器表面唯一真源（对齐 Satin `.sn-panel`：12px 圆角、1px `--sn-line` 细描边、纯平实面底）。
 */
export const surface = ({ tone = "card", radius = "xl", bordered = true }: SurfaceOptions = {}) =>
  [RADIUS[radius], bordered && EDGED_TONES.has(tone) ? EDGE : null, TONE[tone]]
    .filter(Boolean)
    .join(" ");

export function Surface({
  tone,
  radius,
  bordered,
  className,
  children,
}: PropsWithChildren<SurfaceOptions & { className?: string }>) {
  return (
    <div className={[surface({ tone, radius, bordered }), className].filter(Boolean).join(" ")}>
      {children}
    </div>
  );
}
