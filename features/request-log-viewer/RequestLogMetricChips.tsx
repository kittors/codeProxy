import type { UsageMetricVariant } from "@code-proxy/domain";
import {
  formatFixedNumber,
  formatUsageMetricCost,
  formatUsageMetricNumber,
  formatUsageMetricTooltipCost,
  formatUsageMetricTooltipNumber,
  isUsageMetricCompact,
} from "@code-proxy/domain";
import { HoverTooltip, NumberFlow } from "@code-proxy/ui";

export function RequestLogUsageMetricValue({
  value,
  variant = "number",
  compact = false,
  animated = false,
  className,
}: {
  value: number;
  variant?: UsageMetricVariant;
  compact?: boolean;
  /** 仅汇总卡片开启 Satin NumberFlow 滚动，长表格历史行保持原生 tabular-nums。 */
  animated?: boolean;
  className?: string;
}) {
  const useCompact = compact && isUsageMetricCompact(value, variant);
  const formatDisplay = (raw: number) => {
    const itemCompact = compact && isUsageMetricCompact(raw, variant);
    return variant === "currency"
      ? itemCompact
        ? formatUsageMetricCost(raw)
        : formatUsageMetricTooltipCost(raw)
      : itemCompact
        ? formatUsageMetricNumber(raw)
        : formatFixedNumber(raw, { fractionDigits: 0 });
  };
  const display = formatDisplay(value);
  const tooltip =
    variant === "currency"
      ? formatUsageMetricTooltipCost(value)
      : formatUsageMetricTooltipNumber(value);

  return (
    <HoverTooltip
      content={tooltip}
      disabled={!useCompact}
      placement="top"
      className={useCompact ? "cursor-help" : undefined}
    >
      <span className={["block min-w-0 truncate", className].filter(Boolean).join(" ")}>
        {animated ? <NumberFlow value={value} format={formatDisplay} /> : display}
      </span>
    </HoverTooltip>
  );
}
