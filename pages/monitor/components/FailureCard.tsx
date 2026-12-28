import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OctagonAlert } from "@code-proxy/ui/icons";
import type { MonitorBreakdownRow, MonitorOverview } from "@code-proxy/api-client";
import {
  Button,
  Card,
  EmptyState,
  NumberFlow,
  NumberFlowText,
  ScrollArea,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@code-proxy/ui";
import { ErrorDetailModal } from "@features/log-content-viewer";
import { MeterBar, meterTone } from "@features/monitor-widgets/monitorVisuals";
import {
  formatMonitorCompact,
  formatMonitorDuration,
  formatMonitorLocalTime,
  formatMonitorPercent,
} from "../model/monitorFormat";
import type { MonitorFilterDimension } from "../model/monitorQueryState";
import { hasLoopGuardActivity, LoopGuardSummary } from "./LoopGuardSummary";
import { MonitorCardTitle } from "./MonitorCardTitle";

const SOURCE_DIMENSIONS: MonitorFilterDimension[] = ["channels", "models", "consumers"];
type FailureTab = MonitorFilterDimension | "recent";

/**
 * 失败分析：失败从哪里来（渠道 / 模型 / 门户用户），以及最近的失败请求，四个标签共用一块
 * 固定高度的地方，切换时卡片不会忽高忽低。
 * 不按 HTTP 状态码分类——流式请求中途失败时记下的状态仍是 200，那个分类会误导；
 * 上游报错原文在错误详情里，点开即看。
 */
export function FailureCard({
  overview,
  legacy,
  canViewDetail,
  activeFilters,
  onSelect,
}: {
  overview: MonitorOverview;
  legacy: boolean;
  canViewDetail: boolean;
  activeFilters: Record<MonitorFilterDimension, string[]>;
  onSelect: (dimension: MonitorFilterDimension, value: string) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<FailureTab>("channels");
  const [detail, setDetail] = useState<{ id: number; model: string } | null>(null);
  const current = overview.summary.current;
  const failureRate = current.requests > 0 ? (current.failed / current.requests) * 100 : 0;

  return (
    <Card
      title={
        <MonitorCardTitle
          icon={OctagonAlert}
          hue="rose"
          label={t("monitor_center.failures.title")}
          note={
            current.failed > 0 ? (
              <NumberFlowText
                effect="fade"
                template={t("monitor_center.failures.note", {
                  failed: "{{failed}}",
                  rate: "{{rate}}",
                })}
                tokens={{
                  failed: { value: current.failed, format: formatMonitorCompact },
                  rate: { value: failureRate, format: (v) => formatMonitorPercent(v) },
                }}
              />
            ) : undefined
          }
        />
      }
      actions={
        legacy || current.failed === 0 ? null : (
          <Tabs value={tab} onValueChange={(next) => setTab(next as FailureTab)} size="sm">
            <TabsList aria-label={t("monitor_center.failures.source_label")}>
              {SOURCE_DIMENSIONS.map((item) => (
                <TabsTrigger key={item} value={item}>
                  {t(`monitor_center.filter.${item}`)}
                </TabsTrigger>
              ))}
              <TabsTrigger value="recent">{t("monitor_center.failures.recent")}</TabsTrigger>
            </TabsList>
          </Tabs>
        )
      }
      className="flex h-full flex-col"
      bodyClassName="flex min-h-0 flex-1 flex-col gap-3"
    >
      {current.failed === 0 ? (
        <EmptyState
          compact
          scene="idle"
          title={t("monitor_center.failures.none")}
          description={current.requests > 0 ? t("monitor_center.failures.none_hint") : undefined}
          className="flex-1"
        />
      ) : legacy ? (
        <EmptyState
          compact
          scene="update"
          title={t("monitor_center.needs_upgrade")}
          description={t("monitor_center.failures.upgrade_hint", {
            failed: formatMonitorCompact(current.failed),
          })}
          className="flex-1"
        />
      ) : (
        <>
          {hasLoopGuardActivity(overview.loop_guard) ? (
            <LoopGuardSummary guard={overview.loop_guard} />
          ) : null}
          <div key={tab} className="mc-failure-body">
            {tab === "recent" ? (
              <RecentFailures
                failures={overview.recent_failures}
                onOpen={
                  canViewDetail ? (failure) => setDetail({ id: failure.id, model: failure.model }) : undefined
                }
              />
            ) : (
              <FailureSources
                dimension={tab}
                rows={overview[tab].rows}
                failedTotal={current.failed}
                active={activeFilters[tab]}
                onSelect={(value) => onSelect(tab, value)}
              />
            )}
          </div>
        </>
      )}
      <ErrorDetailModal
        open={detail !== null}
        logId={detail?.id ?? null}
        model={detail?.model}
        onClose={() => setDetail(null)}
      />
    </Card>
  );
}

/** 失败最多的几个来源。条形是它占全部失败的多少，右边另写它自己的失败率：量大和病重是两回事。 */
function FailureSources({
  dimension,
  rows,
  failedTotal,
  active,
  onSelect,
}: {
  dimension: MonitorFilterDimension;
  rows: MonitorBreakdownRow[];
  failedTotal: number;
  active: readonly string[];
  onSelect: (value: string) => void;
}) {
  const { t } = useTranslation();
  const sources = rows
    .filter((row) => row.failed > 0)
    .sort((a, b) => b.failed - a.failed || a.success_rate - b.success_rate)
    .slice(0, 5);
  const labelOf = (row: MonitorBreakdownRow) =>
    row.label ||
    (dimension === "channels"
      ? t("monitor_center.unknown_channel")
      : dimension === "consumers"
        ? t("monitor_center.unnamed_consumer")
        : row.key);

  if (sources.length === 0) {
    return (
      <EmptyState
        compact
        scene="idle"
        className="m-auto"
        title={t("monitor_center.failures.sources_empty")}
      />
    );
  }
  return (
    <ul aria-label={t("monitor_center.failures.sources")} className="mc-sources">
      {sources.map((row) => {
        const rowRate = row.requests > 0 ? (row.failed / row.requests) * 100 : 0;
        const share = failedTotal > 0 ? (row.failed / failedTotal) * 100 : 0;
        return (
          <li key={`${dimension}:${row.key}:${row.label}`}>
            <button
              type="button"
              disabled={row.key === ""}
              onClick={() => onSelect(row.key)}
              aria-pressed={row.key !== "" && active.includes(row.key)}
              title={row.key === "" ? undefined : t("monitor_center.click_to_filter")}
            >
              <span className="truncate text-sm text-sn-label">{labelOf(row)}</span>
              <span className="text-xs text-sn-label3 tabular-nums">
                <span className="text-sm font-semibold text-rose-600 dark:text-rose-300">
                  <NumberFlow value={row.failed} format={formatMonitorCompact} />
                </span>
                {" / "}
                <NumberFlow value={row.requests} format={formatMonitorCompact} />
              </span>
              <MeterBar pct={share} tone={meterTone("critical")} className="h-bar-sm" />
              <span className="text-xs text-sn-label3 tabular-nums">
                {t("monitor_center.failures.row_rate", { rate: formatMonitorPercent(rowRate, 1) })}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type RecentFailure = MonitorOverview["recent_failures"][number];

function RecentFailures({
  failures,
  onOpen,
}: {
  failures: readonly RecentFailure[];
  /** 没有查看正文的权限时不给「详情」。 */
  onOpen?: (failure: RecentFailure) => void;
}) {
  const { t } = useTranslation();
  if (failures.length === 0) {
    return (
      <EmptyState
        compact
        scene="inbox"
        className="m-auto"
        title={t("monitor_center.failures.recent_empty")}
      />
    );
  }
  return (
    <ScrollArea className="absolute inset-0" viewportClassName="h-full" scrollbarVisibility="hover">
      <ul aria-label={t("monitor_center.failures.recent")} className="mc-recent">
        {failures.map((failure) => (
          <li key={failure.id}>
            <span className="min-w-0">
              <span className="block truncate text-sm text-sn-label">{failure.model || "—"}</span>
              <span className="block truncate text-xs text-sn-label3">
                {[failure.channel || t("monitor_center.unknown_channel"), failure.consumer]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="text-right text-xs text-sn-label3 tabular-nums">
              <span className="block leading-5 text-sn-label2">
                {failure.latency_ms > 0 ? formatMonitorDuration(failure.latency_ms) : "—"}
              </span>
              <span className="block">{formatMonitorLocalTime(failure.timestamp)}</span>
            </span>
            {onOpen ? (
              <Button variant="ghost" size="xs" onClick={() => onOpen(failure)}>
                {t("monitor_center.failures.view_detail")}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}
