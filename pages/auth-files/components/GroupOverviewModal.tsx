import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Activity, BarChart3, CalendarRange, FileStack, Gauge, LineChart, RefreshCw } from "@code-proxy/ui/icons";
import { VendorIcon } from "@code-proxy/assets";
import { formatInteger } from "@code-proxy/domain";
import { Button, DialogIcon, NumberFlow, iconHueClass, type Hue } from "@code-proxy/ui";
import { Modal } from "@code-proxy/ui";
import { Tabs, TabsList, TabsTrigger } from "@code-proxy/ui";
import { EChart } from "@code-proxy/ui";
import { QUOTA_HUE } from "../helpers/quotaSeriesColors";

/**
 * 四格指标：无边淡底 + 图标 + 墨色数值。弹窗本身是一层，指标格只用一层淡底分组。
 * 图标着色为多彩时图标垫身份色图标块，并且和下面的趋势图对得上：总调用是请求蓝（= 图里的柱子），
 * 周限是额度粉（= 图里第一条额度线）；文件数用文件类图标的橙、配额样本用统计类的翠绿。
 * 单色时是中性的线性图标。只给图标上色，数值保持墨色。
 */
function StatCard({
  icon,
  hue,
  label,
  value,
  help,
}: {
  icon: ReactNode;
  hue: Hue;
  label: ReactNode;
  value: ReactNode;
  help: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-xl border border-sn-line bg-sn-raised px-4 py-3">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="shrink-0 text-sn-label3 icon-hue:hidden [&_svg:is(.lucide,.sn-ic)]:size-[16px]"
        >
          {icon}
        </span>
        <DialogIcon tone={hue} size="sm" className="hidden icon-hue:grid">
          {icon}
        </DialogIcon>
        <p className="min-w-0 truncate text-xs font-medium text-sn-label3">{label}</p>
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-sn-label tabular-nums">{value}</div>
      <p className="mt-1 text-xs leading-5 text-sn-label3">{help}</p>
    </div>
  );
}
import type { AuthFilesGroupOverviewRow } from "@code-proxy/domain";
import type { GroupOverviewSummary } from "../hooks/groupOverviewWeekly";

interface GroupOverviewModalProps {
  open: boolean;
  onClose: () => void;
  groupOverviewTab: string;
  setGroupOverviewTab: (value: string) => void;
  groupOverviewTabs: string[];
  resolveProviderLabel: (providerKey: string) => string;
  groupOverviewLoading: boolean;
  groupTrendLoading: boolean;
  refreshGroupOverview: (targetGroup?: string) => Promise<void>;
  refreshGroupTrend: (targetGroup?: string) => Promise<void>;
  activeGroupTitle: string;
  activeGroupRows: AuthFilesGroupOverviewRow[];
  activeGroupOverview: GroupOverviewSummary;
  formatAveragePercent: (value: number | null) => string;
  groupOverviewChartOption: Record<string, unknown>;
}

export function GroupOverviewModal({
  open,
  onClose,
  groupOverviewTab,
  setGroupOverviewTab,
  groupOverviewTabs,
  resolveProviderLabel,
  groupOverviewLoading,
  groupTrendLoading,
  refreshGroupOverview,
  refreshGroupTrend,
  activeGroupTitle,
  activeGroupRows,
  activeGroupOverview,
  formatAveragePercent,
  groupOverviewChartOption,
}: GroupOverviewModalProps) {
  const { t } = useTranslation();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("auth_files.group_overview_modal_title")}
      description={t("auth_files.group_overview_modal_desc")}
      icon={<BarChart3 />}
      size="xl"
      bodyHeightClassName="max-h-[min(560px,calc(100dvh-160px))]"
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t("auth_files.close")}
        </Button>
      }
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={groupOverviewTab} onValueChange={setGroupOverviewTab} size="sm">
            <TabsList>
              {groupOverviewTabs.map((key) => (
                <TabsTrigger key={key} value={key}>
                  {/* 供应商页签带上厂商 logo，与文件列表的供应商筛选一致，按品牌色一眼认出是谁家。 */}
                  {key === "all" ? null : <VendorIcon modelId={key} size={14} />}
                  {key === "all"
                    ? t("auth_files.group_overview_current_results")
                    : resolveProviderLabel(key)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-sn-hover px-3 text-xs font-medium text-sn-label2">
              <CalendarRange
                size={14}
                aria-hidden="true"
                className={`text-sn-label3 ${iconHueClass(CalendarRange)}`}
              />
              {t("auth_files.group_overview_fixed_7_days")}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void refreshGroupOverview(groupOverviewTab);
                void refreshGroupTrend(groupOverviewTab);
              }}
              disabled={groupOverviewLoading || groupTrendLoading}
            >
              <RefreshCw
                size={14}
                className={groupOverviewLoading || groupTrendLoading ? "animate-spin" : ""}
              />
              {t("auth_files.refresh")}
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={<FileStack />}
            hue="orange"
            label={activeGroupTitle}
            value={
              <NumberFlow
                value={activeGroupRows.length}
                format={(v) => formatInteger(v)}
              />
            }
            help={t("auth_files.group_overview_file_count")}
          />
          <StatCard
            icon={<Activity />}
            hue="blue"
            label={t("auth_files.group_overview_total_calls_label")}
            value={
              <NumberFlow
                value={activeGroupOverview.totalCalls}
                format={(v) => formatInteger(v)}
              />
            }
            help={t("auth_files.group_overview_total_calls_help")}
          />
          <StatCard
            icon={<Gauge />}
            hue={QUOTA_HUE}
            label={
              (activeGroupOverview.weeklyFamilies?.length ?? 0) > 1
                ? t("auth_files.group_overview_weekly_limits_label")
                : t("auth_files.group_overview_avg_week_label")
            }
            value={
              (activeGroupOverview.weeklyFamilies?.length ?? 0) > 1 ? (
                <div className="space-y-1">
                  {activeGroupOverview.weeklyFamilies.map((family) => (
                    <div key={family.id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-xs font-normal text-sn-label3">
                        {family.label}
                      </span>
                      <span className="shrink-0 text-lg">
                        {family.usedPercent !== null && Number.isFinite(family.usedPercent) ? (
                          <NumberFlow
                            value={family.usedPercent}
                            format={(v) => formatAveragePercent(v)}
                          />
                        ) : (
                          formatAveragePercent(family.usedPercent)
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                (() => {
                  const pct =
                    activeGroupOverview.weeklyFamilies[0]?.usedPercent ??
                    activeGroupOverview.averageWeekly;
                  return pct !== null && Number.isFinite(pct) ? (
                    <NumberFlow value={pct} format={(v) => formatAveragePercent(v)} />
                  ) : (
                    formatAveragePercent(pct)
                  );
                })()
              )
            }
            help={
              (activeGroupOverview.weeklyFamilies?.length ?? 0) > 1
                ? t("auth_files.group_overview_weekly_limits_help")
                : t("auth_files.group_overview_avg_week_help")
            }
          />
          <StatCard
            icon={<LineChart />}
            hue="emerald"
            label={t("auth_files.group_overview_sample_count", {
              count: activeGroupOverview.quotaSampleCount,
            })}
            value={
              <NumberFlow
                value={activeGroupOverview.quotaSampleCount}
                format={(v) => formatInteger(v)}
              />
            }
            help={
              activeGroupOverview.quotaSampleCount > 0
                ? t("auth_files.group_overview_quota_ready")
                : t("auth_files.group_overview_no_quota")
            }
          />
        </div>

        <div className="min-h-0 flex-1">
          {activeGroupRows.length === 0 ? (
            <div className="grid place-items-center rounded-xl border border-sn-line bg-sn-raised px-4 py-12 text-center text-sm text-sn-label3">
              <BarChart3 size={20} className="mb-2 text-sn-label-off" aria-hidden="true" />
              {t("auth_files.group_overview_empty")}
            </div>
          ) : (
            <EChart option={groupOverviewChartOption} className="h-[320px] sm:h-[360px]" />
          )}
        </div>
      </div>
    </Modal>
  );
}
