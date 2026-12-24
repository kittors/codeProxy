import { type ReactNode } from "react";
import { Cloud, SquareTerminal } from "@code-proxy/ui/icons";
import { VendorIcon } from "@code-proxy/assets";
import { CountBadge, NumberFlow, TabsList, TabsTrigger, brandVars, cn } from "@code-proxy/ui";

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
 * tab 上的数量角标，都不描边。简约风格：当前 tab 用强调色实底，其余是卡片底色（深色是卡片色）
 * 小角标，认厂商靠 tab 里的 logo。多彩风格跟着供应商的品牌色：当前 tab 用品牌实色，其余用品牌
 * 淡底；认不出品牌的（Bedrock、Command Code）回落到墨色。
 */
const COUNT_BADGE_ACTIVE =
  "colorful:bg-[var(--brand-fill)] colorful:text-[var(--brand-on)]";
const COUNT_BADGE_IDLE =
  "colorful:bg-[color-mix(in_oklab,var(--brand)_14%,var(--sn-raised))] colorful:text-[var(--brand-text)] colorful:dark:bg-[color-mix(in_oklab,var(--brand)_26%,var(--sn-raised))]";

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
            <TabsTrigger key={tab.id} value={tab.id} className="!gap-1 !px-2">
              <span className="hidden shrink-0 items-center min-[1400px]:inline-flex">{icon}</span>
              <span className="inline-flex items-center">
                {tab.label}
                {hasCount ? (
                  <CountBadge
                    active={value === tab.id}
                    surface="raised"
                    style={brand.style}
                    className={cn(
                      brand.className,
                      value === tab.id ? COUNT_BADGE_ACTIVE : COUNT_BADGE_IDLE,
                    )}
                  >
                    <NumberFlow effect="fade" value={tab.count!} format={(v) => String(Math.round(v))} />
                  </CountBadge>
                ) : null}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </div>
  );
}
