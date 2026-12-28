import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Timer } from "@code-proxy/ui/icons";
import type { MonitorOverview } from "@code-proxy/api-client";
import {
  Card,
  EChart,
  EmptyState,
  NumberFlow,
  NumberFlowText,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@code-proxy/ui";
import { createLatencyOption } from "../charts/latencyOption";
import {
  formatMonitorCompact,
  formatMonitorDuration,
  formatMonitorStamp,
} from "../model/monitorFormat";
import { MonitorCardTitle } from "./MonitorCardTitle";

type LatencyMetric = "total" | "first_token";

const PERCENTILES = [
  { key: "p50_ms", label: "P50" },
  { key: "p90_ms", label: "P90" },
  { key: "p95_ms", label: "P95" },
  { key: "p99_ms", label: "P99" },
] as const;

/**
 * 耗时分布：分位数 + 直方图。平均值会被少数长请求拉偏，P95 / P99 才是用户感受到的「慢」。
 * 分位数来自请求明细，明细比汇总保留得短；时间窗超出明细保留期时在卡片底部写明覆盖范围。
 */
export function LatencyCard({
  overview,
  legacy,
  isDark,
}: {
  overview: MonitorOverview;
  legacy: boolean;
  isDark: boolean;
}) {
  const { t } = useTranslation();
  const [metric, setMetric] = useState<LatencyMetric>("total");
  const stats = overview.latency[metric];
  const option = useMemo(
    () =>
      createLatencyOption(stats, overview.latency.bounds_ms, isDark, {
        requests: t("monitor_center.series.requests"),
        share: t("monitor_center.latency.share"),
      }),
    [isDark, overview.latency.bounds_ms, stats, t],
  );

  const coverage = overview.latency.coverage_start;
  const rangeStart = Date.parse(overview.range.start);
  // 明细最早一条比时间窗起点晚一小时以上，说明更早的明细已过保留期。
  const truncated =
    Boolean(coverage) &&
    Number.isFinite(rangeStart) &&
    Date.parse(coverage) - rangeStart > 3_600_000;

  return (
    <Card
      title={<MonitorCardTitle icon={Timer} hue="indigo" label={t("monitor_center.latency.title")} />}
      actions={
        legacy ? null : (
          <Tabs value={metric} onValueChange={(next) => setMetric(next as LatencyMetric)} size="sm">
            <TabsList aria-label={t("monitor_center.latency.metric_label")}>
              <TabsTrigger value="total">{t("monitor_center.latency.total")}</TabsTrigger>
              <TabsTrigger value="first_token">
                {t("monitor_center.latency.first_token")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )
      }
      className="flex h-full flex-col"
      bodyClassName="flex min-h-0 flex-1 flex-col gap-4"
    >
      {legacy ? (
        <EmptyState
          compact
          scene="update"
          title={t("monitor_center.needs_upgrade")}
          description={t("monitor_center.latency.upgrade_hint")}
          className="flex-1"
        />
      ) : stats.samples === 0 ? (
        <EmptyState
          compact
          scene="chart"
          title={t(`monitor_center.latency.empty_${metric}`)}
          description={t("monitor_center.latency.empty_hint")}
          className="flex-1"
        />
      ) : (
        <>
          {/*
            四个分位数是一行「标签 + 数值」，不再各垫一块彩色底、P95 再描一圈：卡片里又是四个小框，
            层级就多了一层。P95 仍是重点，标签用强调色，与下面直方图里标着 P95 的那根实色柱子呼应。
          */}
          <dl className="grid grid-cols-4 gap-3">
            {PERCENTILES.map((item) => (
              <div key={item.key} className="min-w-0">
                <dt
                  className={`text-2xs font-semibold tracking-wide ${item.key === "p95_ms" ? "text-sn-accent-ink colorful:text-indigo-600 colorful:dark:text-indigo-300" : "text-sn-label3"}`}
                >
                  {item.label}
                </dt>
                <dd className="mt-1 text-lg leading-6 font-semibold tabular-nums text-sn-label">
                  <NumberFlow value={stats[item.key]} format={formatMonitorDuration} />
                </dd>
              </div>
            ))}
          </dl>
          <EChart option={option} className="h-48 flex-auto" notMerge />
          <p className="text-xs text-sn-label3">
            <NumberFlowText
              effect="fade"
              template={t("monitor_center.latency.summary", {
                avg: "{{avg}}",
                max: "{{max}}",
                samples: "{{samples}}",
              })}
              tokens={{
                avg: { value: stats.avg_ms, format: formatMonitorDuration },
                max: { value: stats.max_ms, format: formatMonitorDuration },
                samples: { value: stats.samples, format: formatMonitorCompact },
              }}
            />
            {truncated
              ? ` · ${t("monitor_center.latency.coverage", { since: formatMonitorStamp(coverage) })}`
              : null}
          </p>
        </>
      )}
    </Card>
  );
}
