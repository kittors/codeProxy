import { useTranslation } from "react-i18next";
import { Check, Cpu, Wallet } from "@code-proxy/ui/icons";
import { Card, DialogIcon, NumberFlow, NumberFlowText, formatUsd } from "@code-proxy/ui";

interface ModelsStatsCardsProps {
  stats: {
    modelCount: number;
    enabledCount: number;
    pricedCount: number;
  };
  totalCost: number;
}

const formatQuotaCost = (value: number): string => (value === 0 ? "$0.00" : formatUsd(value));

export function ModelsStatsCards({ stats, totalCost }: ModelsStatsCardsProps) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Card padding="compact" className="h-full" bodyClassName="mt-0 flex h-full flex-col">
        <div className="flex min-h-5 items-center gap-2 text-xs font-semibold text-sn-label3">
          {/* 标题前：图标着色为多彩时是图标块，单色时是线性图标、不垫图标块（同仪表盘的指标卡）。 */}
          <DialogIcon size="xs" className="hidden icon-hue:grid">
            <Cpu />
          </DialogIcon>
          <Cpu size={14} className="shrink-0 icon-hue:hidden" aria-hidden="true" />
          {t("models_page.available_models")}
        </div>
        <div className="mt-2 text-2xl leading-7 font-semibold tabular-nums text-sn-label">
          <NumberFlow value={stats.modelCount} format={(v) => Math.round(v).toLocaleString()} />
        </div>
      </Card>
      <Card padding="compact" className="h-full" bodyClassName="mt-0 flex h-full flex-col">
        <div className="flex min-h-5 items-center gap-2 text-xs font-semibold text-sn-label3">
          <DialogIcon size="xs" tone="emerald" className="hidden icon-hue:grid">
            <Check />
          </DialogIcon>
          <Check size={14} className="shrink-0 icon-hue:hidden" aria-hidden="true" />
          {t("models_page.enabled_models")}
        </div>
        <div className="mt-2 text-2xl leading-7 font-semibold tabular-nums text-sn-label">
          <NumberFlow value={stats.enabledCount} format={(v) => Math.round(v).toLocaleString()} />
        </div>
        <div className="mt-1 text-xs leading-4 text-sn-label3">
          <NumberFlowText
            effect="fade"
            template={t("models_page.priced_count", {
              count: stats.pricedCount,
              skipInterpolation: true,
            })}
            tokens={{ count: { value: stats.pricedCount, format: (v) => Math.round(v).toLocaleString() } }}
          />
        </div>
      </Card>
      <Card padding="compact" className="h-full" bodyClassName="mt-0 flex h-full flex-col">
        <div className="flex min-h-5 items-center gap-2 text-xs font-semibold text-sn-label3">
          {/* 费用沿用全站图表的「费用琥珀」，图标语义为钱包/费用。 */}
          <DialogIcon size="xs" tone="amber" className="hidden icon-hue:grid">
            <Wallet />
          </DialogIcon>
          <Wallet size={14} className="shrink-0 icon-hue:hidden" aria-hidden="true" />
          {t("models_page.quota_cost")}
        </div>
        <div className="mt-2 text-2xl leading-7 font-semibold tabular-nums text-sn-label">
          <NumberFlow value={totalCost} format={formatQuotaCost} />
        </div>
        <div className="mt-1 text-xs leading-4 text-sn-label3">
          {t("models_page.total_cost")}
        </div>
      </Card>
    </div>
  );
}
