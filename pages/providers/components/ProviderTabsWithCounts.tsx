import { type ReactNode } from "react";
import { Cloud, SquareTerminal } from "@code-proxy/ui/icons";
import { VendorIcon } from "@code-proxy/assets";
import { NumberFlow, TabsList, TabsTrigger, brandVars } from "@code-proxy/ui";

export type ProviderTabId =
  | "gemini"
  | "claude"
  | "codex"
  | "opencode-go"
  | "cline"
  | "ollama-cloud"
  | "commandcode"
  | "vertex"
  | "bedrock"
  | "openai"
  | "ampcode";

export type ProviderTabMeta = {
  id: ProviderTabId;
  label: string;
  icon?: ReactNode;
  count: number | null;
};

// Command Code 和 Bedrock 无独立品牌 SVG，使用通用图标；其余供应商统一委托共享 VendorIcon（含暗色反色与双主题图标）。
function defaultProviderTabIcon(id: ProviderTabId): ReactNode {
  if (id === "commandcode") return <SquareTerminal size={16} />;
  if (id === "bedrock") return <Cloud size={16} />;
  return <VendorIcon modelId={id} size={16} />;
}

/**
 * tab 上的数量角标，都不描边。简约风格：当前 tab 用强调色实底，其余是卡片底色的白（深色是卡片色）
 * 小圆点，认厂商靠 tab 里的 logo。多彩风格跟着供应商的品牌色：当前 tab 用品牌实色，其余用品牌
 * 淡底；认不出品牌的（Bedrock、Command Code）回落到墨色。
 * 角标压在 tab 文字上，所以必须是不透明的实色（品牌淡底是和卡片底色混出来的实色），半透明会透出
 * 下面的字。
 */
const COUNT_BADGE_BASE =
  "absolute -right-0.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-2xs font-semibold leading-none tabular-nums";
const COUNT_BADGE_ACTIVE =
  "bg-sn-accent text-sn-on-primary colorful:bg-[var(--brand-fill)] colorful:text-[var(--brand-on)]";
const COUNT_BADGE_IDLE =
  "bg-sn-raised text-sn-label2 shadow-xs colorful:bg-[color-mix(in_oklab,var(--brand)_14%,var(--color-surface))] colorful:text-[var(--brand-text)] colorful:dark:bg-[color-mix(in_oklab,var(--brand)_26%,var(--color-surface))]";

type ProviderTabsWithCountsProps = {
  tabs: ProviderTabMeta[];
  value: ProviderTabId;
};

export function ProviderTabsWithCounts({ tabs, value }: ProviderTabsWithCountsProps) {
  return (
    <div className="flex min-w-0 max-w-full shrink-0">
      <TabsList>
        {tabs.map((tab) => {
          const icon = tab.icon ?? defaultProviderTabIcon(tab.id);
          const brand = brandVars(tab.id);
          const hasCount = tab.count !== null && tab.count > 0;
          return (
            <TabsTrigger key={tab.id} value={tab.id} className="!gap-1.5 !px-2">
              {icon}
              <span className={hasCount ? "relative inline-flex items-center pr-3.5" : "relative inline-flex items-center"}>
                {tab.label}
                {hasCount ? (
                  <span
                    style={brand.style}
                    className={[
                      brand.className,
                      COUNT_BADGE_BASE,
                      value === tab.id ? COUNT_BADGE_ACTIVE : COUNT_BADGE_IDLE,
                    ].join(" ")}
                  >
                    <NumberFlow effect="fade" value={tab.count!} format={(v) => String(Math.round(v))} />
                  </span>
                ) : null}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </div>
  );
}
