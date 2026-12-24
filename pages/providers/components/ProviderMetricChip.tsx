import { type ReactNode } from "react";
import { formatInteger } from "@code-proxy/domain";
import { NumberFlow, Tag, type TagTone } from "@code-proxy/ui";

/**
 * 语义色调 danger 只给「失败」这种出了问题的数，两种配色风格都是红色淡底。
 * 色相名（模型蓝、排除红、成功绿）是类别色：基础样式与 neutral 一样是中性淡底（简约风格），
 * 多彩风格下才叠上对应的颜色；请求头这类计数始终中性。
 */
type MetricTone = "neutral" | "danger" | "blue" | "rose" | "emerald";

interface ProviderMetricChipProps {
  tone?: MetricTone;
  icon?: ReactNode;
  label: string;
  value?: number | string;
  title?: string;
}

const METRIC_TAG_TONE: Record<MetricTone, TagTone> = {
  neutral: "neutral",
  danger: "bad",
  blue: "neutral",
  rose: "neutral",
  emerald: "neutral",
};

const METRIC_COLORFUL_CLASS: Record<MetricTone, string> = {
  neutral: "",
  danger: "",
  blue: "colorful:!bg-blue-50 colorful:!text-blue-700 colorful:dark:!bg-blue-500/15 colorful:dark:!text-blue-200",
  rose: "colorful:!bg-rose-50 colorful:!text-rose-700 colorful:dark:!bg-rose-500/15 colorful:dark:!text-rose-200",
  emerald: "colorful:!bg-emerald-50 colorful:!text-emerald-700 colorful:dark:!bg-emerald-500/15 colorful:dark:!text-emerald-200",
};

export function ProviderMetricChip({
  tone = "neutral",
  icon,
  label,
  value,
  title,
}: ProviderMetricChipProps) {
  return (
    <Tag
      tone={METRIC_TAG_TONE[tone]}
      className={["min-w-0 max-w-full", METRIC_COLORFUL_CLASS[tone]].filter(Boolean).join(" ")}
      title={title}
    >
      {icon ? <span className="shrink-0">{icon}</span> : null}
      <span className="min-w-0 truncate">{label}</span>
      {value !== undefined ? (
        <span className="shrink-0 tabular-nums">
          {typeof value === "number" ? (
            <NumberFlow effect="fade" value={value} format={(v) => formatInteger(v)} />
          ) : (
            value
          )}
        </span>
      ) : null}
    </Tag>
  );
}
