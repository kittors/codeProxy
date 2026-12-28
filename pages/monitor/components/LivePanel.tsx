import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { RadioTower } from "@code-proxy/ui/icons";
import type { MonitorRealtime } from "@code-proxy/api-client";
import { AnimatedNumber, EChart, EmptyState, Skeleton } from "@code-proxy/ui";
import { createRealtimeOption } from "../charts/realtimeOption";
import {
  formatMonitorCompact,
  formatMonitorDuration,
  formatMonitorPercent,
} from "../model/monitorFormat";
import { MonitorCardTitle } from "./MonitorCardTitle";
import { successTextClass } from "./monitorTheme";

interface LiveStat {
  key: string;
  label: string;
  value: number;
  format: (value: number) => string;
  className?: string;
  /** 没有样本时自然隐去该空统计项，不显示 — 或 0。 */
  empty?: boolean;
}

/** 实时流量：最近 60 分钟、每分钟的请求（成功 / 失败）与当前吞吐，15 秒刷新一次。 */
export function LivePanel({
  realtime,
  unavailable,
  isDark,
}: {
  realtime: MonitorRealtime | null;
  unavailable: boolean;
  isDark: boolean;
}) {
  const { t } = useTranslation();
  const option = useMemo(
    () =>
      realtime
        ? createRealtimeOption(realtime.points, isDark, {
            success: t("monitor_center.series.success"),
            failed: t("monitor_center.series.failed"),
            tokens: t("monitor_center.series.tokens"),
            latency: t("monitor_center.series.latency_avg"),
            inProgress: t("monitor_center.live.in_progress"),
          })
        : null,
    [isDark, realtime, t],
  );

  const title = (
    <h3 className="mc-title">
      <MonitorCardTitle
        icon={RadioTower}
        hue="blue"
        label={t("monitor_center.live.title")}
        note={t("monitor_center.live.note")}
      />
    </h3>
  );

  if (unavailable) {
    return (
      <div className="mc-live">
        {title}
        <EmptyState
          compact
          scene="update"
          title={t("monitor_center.needs_upgrade")}
          description={t("monitor_center.live.upgrade_hint")}
        />
      </div>
    );
  }

  const last5m = realtime?.last_5m;
  const stats: LiveStat[] = realtime
    ? [
        {
          key: "rpm",
          label: t("monitor_center.live.current_rpm"),
          value: realtime.current_rpm,
          format: (value) => formatMonitorCompact(value),
        },
        {
          key: "peak",
          label: t("monitor_center.live.peak_rpm"),
          value: realtime.peak_rpm,
          format: (value) => formatMonitorCompact(value),
        },
        {
          key: "tpm",
          label: t("monitor_center.live.current_tpm"),
          value: realtime.current_tpm,
          format: (value) => formatMonitorCompact(value),
        },
        {
          key: "success",
          label: t("monitor_center.live.success_5m"),
          value: last5m?.success_rate ?? 0,
          format: (value) => formatMonitorPercent(value, value >= 99.995 ? 0 : 2),
          className: successTextClass(last5m?.success_rate ?? 0, last5m?.requests ?? 0),
          empty: !last5m?.requests,
        },
        {
          key: "latency",
          label: t("monitor_center.live.latency_5m"),
          value: last5m?.latency_avg_ms ?? 0,
          format: (value) => formatMonitorDuration(value),
          empty: !last5m?.latency_avg_ms,
        },
      ]
    : [];

  return (
    <div className="mc-live">
      {title}
      {realtime ? (
        <dl className="mc-live-stats">
          {stats
            .filter((stat) => !stat.empty)
            .map((stat) => (
              <div key={stat.key}>
                <dt>{stat.label}</dt>
                <dd className={stat.className ?? "text-sn-label"}>
                  <AnimatedNumber value={stat.value} format={stat.format} />
                </dd>
              </div>
            ))}
        </dl>
      ) : (
        <div className="mc-live-stats">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-11" rounded="lg" />
          ))}
        </div>
      )}
      <div className="mc-live-chart">
        {option ? (
          // 高度跟着左边的健康评分走：图表铺满剩下的地方，两边底边对齐。
          <div className="absolute inset-0">
            <EChart option={option} className="h-full" replaceMerge="series" />
          </div>
        ) : (
          <Skeleton className="h-full" rounded="lg" />
        )}
      </div>
    </div>
  );
}
