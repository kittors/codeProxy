import { useTranslation } from "react-i18next";
import { formatInteger, formatUsd } from "@code-proxy/domain";
import { NumberFlow, Skeleton } from "@code-proxy/ui";

/** 标题下面的一行数：以前是三张大卡片，占掉半屏却只有四个数字。 */
export function ModelsSummary({
  loading,
  stats,
  totalCost,
}: {
  /** 还没读到时不写 0，免得看着像真的一个都没有。 */
  loading: boolean;
  stats: { modelCount: number; enabledCount: number; pricedCount: number };
  totalCost: number;
}) {
  const { t } = useTranslation();
  const items = [
    {
      key: "count",
      label: t("models_page.col_model"),
      value: stats.modelCount,
      format: formatInteger,
    },
    {
      key: "enabled",
      label: t("models_page.enabled"),
      value: stats.enabledCount,
      format: formatInteger,
    },
    {
      key: "priced",
      label: t("models_page.priced"),
      value: stats.pricedCount,
      format: formatInteger,
    },
    { key: "cost", label: t("models_page.quota_cost"), value: totalCost, format: formatUsd },
  ];
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1">
      {items.map((item) => (
        <div key={item.key} className="flex items-center gap-1.5">
          <dt>{item.label}</dt>
          <dd className="font-medium text-sn-label tabular-nums">
            {loading ? (
              <Skeleton className="h-3 w-8" />
            ) : (
              <NumberFlow value={item.value} format={(value) => item.format(value)} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
