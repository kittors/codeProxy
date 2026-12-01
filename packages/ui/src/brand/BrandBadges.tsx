import type { CSSProperties, ReactNode } from "react";
import { Icon } from "satin-ui/react";
import { vendorBrand, vendorBrandStyle, VendorIcon } from "@code-proxy/assets";
import { cn } from "../utils/selectStyles";
import "./brandBadges.css";

/** 与 domain 的 PlanTier 同一组取值（ui 包不依赖 domain，这里单独声明）。 */
export type PlanBadgeTier = "free" | "entry" | "pro" | "max" | "ultra";
export type PlanBadgeVariant = "brand" | "subtle";

/**
 * 当前主题下的品牌变量，深浅色由 `dark:` 选出对应的一组；没有登记品牌色的厂商回落到墨色（中性）：
 * - `--brand` / `--brand-2`：品牌主色与第二色（深色界面里是亮一档的版本），用于描边、淡底的色源；
 * - `--brand-text`：淡底上的品牌色文字，深浅两套都在最深一档淡底上 ≥ 4.5:1。淡底上的字一律用它，
 *   不要拿 `--brand` / `--brand-fill` 当字色——它们在淡底上多数只有 3–4:1（见 vendorBrands 的说明）；
 * - `--brand-fill` / `--brand-fill-2`：实色与渐变底，白字对比度 ≥ 4.5:1；
 * - `--brand-on`：实色底上的文字色。
 */
const BRAND_VARS = [
  "[--brand:var(--brand-l,var(--color-ink))] dark:[--brand:var(--brand-d,var(--color-ink))]",
  "[--brand-2:var(--brand-2-l,var(--color-ink-3))] dark:[--brand-2:var(--brand-2-d,var(--color-ink-3))]",
  "[--brand-text:var(--brand-text-l,var(--color-ink))] dark:[--brand-text:var(--brand-text-d,var(--color-ink))]",
  "[--brand-fill:var(--brand-fill-l,var(--color-ink))] dark:[--brand-fill:var(--brand-fill-d,var(--color-ink))]",
  "[--brand-fill-2:var(--brand-fill-2-l,var(--color-ink-2))] dark:[--brand-fill-2:var(--brand-fill-2-d,var(--color-ink-2))]",
  "[--brand-on:var(--brand-on-l,var(--color-canvas))] dark:[--brand-on:var(--brand-on-d,var(--color-canvas))]",
].join(" ");

const brandStyle = (vendor: string | null | undefined, style?: CSSProperties): CSSProperties => {
  const colors = vendorBrand(vendor);
  return { ...(colors ? vendorBrandStyle(colors) : {}), ...style } as CSSProperties;
};

/**
 * 会员等级的样式：颜色来自厂商品牌色，由低到高越来越「隆重」——
 * - free：极淡的品牌底、偏灰的字；
 * - entry：品牌淡底 + 品牌色字；
 * - pro：品牌实色；
 * - max：品牌实色 + 闪电；多彩风格下是品牌主色到辅色的渐变 + 柔光；
 * - ultra：品牌实色 + 皇冠；多彩风格下是辅色—主色—辅色的双向渐变 + 光晕 + 流光。
 *
 * 渐变、光晕和流光只在「外观 → 配色风格」为多彩时出现（colorful: 变体，流光见 brandBadges.css）；
 * 简约风格里一张卡上它们是最抢眼的东西，比账号状态还显眼，所以只留品牌实色和图标。
 */
const TIER_CLASS: Record<PlanBadgeTier, string> = {
  free: "bg-[color-mix(in_oklab,var(--brand)_7%,transparent)] text-[color-mix(in_oklab,var(--brand-text)_70%,var(--color-ink-2))] dark:bg-[color-mix(in_oklab,var(--brand)_12%,transparent)]",
  entry:
    "bg-[color-mix(in_oklab,var(--brand)_13%,transparent)] text-[var(--brand-text)] dark:bg-[color-mix(in_oklab,var(--brand)_18%,transparent)]",
  pro: "bg-[var(--brand-fill)] text-[var(--brand-on)] colorful:shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]",
  max: "bg-[var(--brand-fill)] text-[var(--brand-on)] colorful:bg-[linear-gradient(120deg,var(--brand-fill),var(--brand-fill-2))] colorful:shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_2px_8px_-3px_color-mix(in_oklab,var(--brand)_70%,transparent)]",
  ultra:
    "brand-badge-shine bg-[var(--brand-fill)] text-[var(--brand-on)] colorful:bg-[linear-gradient(115deg,var(--brand-fill-2),var(--brand-fill)_48%,var(--brand-fill-2))] colorful:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25),inset_0_1px_0_rgb(255_255_255/0.28),0_3px_12px_-3px_color-mix(in_oklab,var(--brand)_80%,transparent)]",
};

/**
 * 会员徽章（PRO 20X、MAX 5X、PLUS……）：厂商品牌色 × 等级档位。
 * 同一档在不同厂商之间颜色不同（Codex 蓝紫、Claude 珊瑚橙、Gemini 蓝……），同一厂商的不同档
 * 一眼分得出高低；文字仍写明套餐名，颜色只是帮助扫读。
 */
export function PlanBadge({
  vendor,
  tier,
  variant = "brand",
  children,
  className,
  ...rest
}: {
  /** 厂商或供应商类型（codex、claude、gemini-cli、xai……），决定品牌色。 */
  vendor: string | null | undefined;
  tier: PlanBadgeTier;
  /**
   * 展示变体：
   * - brand（默认）：列表/卡片用，厂商品牌色 × 等级档位；
   * - subtle：弹窗顶栏等克制场景用，中性 1px 细描边微标，无高饱和渐变与皇冠图标。
   */
  variant?: PlanBadgeVariant;
  children: ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLSpanElement>, "children" | "className">) {
  const icon =
    variant === "subtle"
      ? null
      : tier === "ultra" ? (
      <svg
        width={10}
        height={10}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-icon="crown"
        className="sn-ic relative shrink-0"
      >
        <path d="M3 18h18l1-11-5.5 4.5L12 5 6.5 11.5 1 7l2 11z" />
      </svg>
    ) : tier === "max" ? (
      <Icon name="zap" size={10} className="relative shrink-0" />
    ) : null;
  const appearanceClass =
    variant === "subtle"
      ? "rounded-md border border-sn-line-control bg-transparent px-1.5 py-0.5 text-2xs font-medium tracking-normal text-sn-label2"
      : cn(
          "rounded-md px-1.5 py-px text-2xs font-bold tracking-wide",
          TIER_CLASS[tier],
        );
  return (
    <span
      {...rest}
      data-plan-tier={tier}
      data-plan-variant={variant}
      style={brandStyle(vendor, rest.style)}
      className={cn(
        BRAND_VARS,
        "relative inline-flex shrink-0 items-center gap-1 overflow-hidden whitespace-nowrap uppercase",
        appearanceClass,
        className,
      )}
    >
      {icon}
      <span className="relative">{children}</span>
    </span>
  );
}

/**
 * 供应商标签（codex、claude、gemini-cli……）：多彩风格下是品牌色淡底 + 品牌色文字，扫一眼就分得出
 * 是谁家的号；简约风格下是中性淡底，认厂商靠 logo（一张账号卡上供应商标签、会员徽章、用量标签
 * 各染一种颜色，是简约风格要避免的）。
 *
 * logo 默认不画：有的调用点把 VendorIcon 直接当内容放进来（只显示图标的紧凑卡片），有的是计数
 * 胶囊；要「logo + 名字」的调用点显式传 withLogo。
 */
export function ProviderTag({
  vendor,
  children,
  withLogo = false,
  className,
  ...rest
}: {
  vendor: string | null | undefined;
  children: ReactNode;
  /** 在文字前放厂商 logo。 */
  withLogo?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLSpanElement>, "children" | "className">) {
  return (
    <span
      {...rest}
      style={brandStyle(vendor, rest.style)}
      className={cn(
        BRAND_VARS,
        "inline-flex shrink-0 items-center gap-1 rounded-md bg-sn-label/[0.05] px-1.5 py-px text-2xs font-medium whitespace-nowrap text-sn-label2 dark:bg-white/[0.07]",
        "colorful:bg-[color-mix(in_oklab,var(--brand)_11%,transparent)] colorful:text-[var(--brand-text)] colorful:dark:bg-[color-mix(in_oklab,var(--brand)_18%,transparent)]",
        className,
      )}
    >
      {withLogo && vendor ? (
        // 没有 logo 的厂商 VendorIcon 什么也不渲染：空的这层要收起，不然多出一截间距。
        <span className="inline-flex shrink-0 items-center empty:hidden" aria-hidden="true">
          <VendorIcon modelId={vendor} size={11} />
        </span>
      ) : null}
      {children}
    </span>
  );
}

/** 供应商品牌色的 CSS 变量与类名，给需要自定义外观的地方（卡片强调条、进度条……）复用。 */
export function brandVars(vendor: string | null | undefined): {
  className: string;
  style: CSSProperties;
} {
  return { className: BRAND_VARS, style: brandStyle(vendor) };
}
