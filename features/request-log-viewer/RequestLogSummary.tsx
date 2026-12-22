import {
  formatCompactNumber,
  formatInteger,
  formatPercent,
  formatUsd,
} from "@code-proxy/domain";
import { HoverTooltip, NumberFlow, Skeleton } from "@code-proxy/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/**
 * 标题下的一行汇总：跟随当前时间范围与筛选重算，悬停每一项看口径与精确值。
 * 数值占固定的最小宽度（等宽数字）：筛选后「1,354」变成「263」时后面几项不会往左挪。
 * 首次真正无数据加载中渲染与数值同宽同高的轻量 Satin 微骨架胶囊（绝不显示 — / -- 或假 0）；
 * 已有数据后切时间范围、筛选或刷新维持 stale-while-revalidate，原地保留旧值并由 NumberFlow 滚动过渡；
 * 真实无该指标（如 0 请求时的成功率、无缓存上报时的缓存命中率）按语义自然隐去，不留横线噪音。
 */

const formatRate = (value: number) => formatPercent(value);

function StatSkeleton({ widthClass = "w-10" }: { widthClass?: string }) {
  return (
    <Skeleton
      data-summary-skeleton="true"
      className={`h-3.5 ${widthClass}`}
      rounded="full"
    />
  );
}

function Stat({
  label,
  value,
  hint,
  width = "min-w-[5ch]",
}: {
  label: string;
  value: ReactNode;
  hint: ReactNode;
  width?: string;
}) {
  return (
    <HoverTooltip content={hint} placement="bottom">
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="text-sn-label3">{label}</span>
        <span className={`inline-flex items-center font-medium tabular-nums text-sn-label ${width}`}>
          {value}
        </span>
      </span>
    </HoverTooltip>
  );
}

export interface RequestLogSummaryStats {
  total: number;
  /** 0–100。 */
  successRate: number;
  totalTokens: number;
  totalCost: number;
  /** 缓存命中率（0–100）与它的口径；null 是没人报告缓存用量，自然隐去该项。 */
  cache?: { percent: number | null; label: string; hint: string };
}

export function RequestLogSummary({
  stats,
  pending,
}: {
  stats: RequestLogSummaryStats;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const hasCachePercent = stats.cache?.percent !== null && stats.cache?.percent !== undefined;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs" aria-live="polite">
      <Stat
        label={t("request_logs.summary_requests")}
        width="min-w-[6ch]"
        value={
          pending ? (
            <StatSkeleton widthClass="w-11" />
          ) : (
            <NumberFlow value={stats.total} format={(v) => formatCompactNumber(v)} />
          )
        }
        hint={
          pending
            ? t("request_logs.summary_requests_hint")
            : `${t("request_logs.summary_requests_hint")} · ${formatInteger(stats.total)}`
        }
      />
      {pending || stats.total > 0 ? (
        <Stat
          label={t("common.success_rate")}
          width="min-w-[5.5ch]"
          value={
            pending ? (
              <StatSkeleton widthClass="w-10" />
            ) : (
              <NumberFlow value={stats.successRate} format={formatRate} />
            )
          }
          hint={t("request_logs.summary_success_hint")}
        />
      ) : null}
      <Stat
        label={t("request_logs.col_total_token")}
        value={
          pending ? (
            <StatSkeleton widthClass="w-10" />
          ) : (
            <NumberFlow value={stats.totalTokens} format={(v) => formatCompactNumber(v)} />
          )
        }
        hint={
          pending
            ? t("request_logs.summary_tokens_hint")
            : `${t("request_logs.summary_tokens_hint")} · ${formatInteger(stats.totalTokens)}`
        }
      />
      <Stat
        label={t("request_logs.col_cost")}
        width="min-w-[7ch]"
        value={
          pending ? (
            <StatSkeleton widthClass="w-12" />
          ) : (
            <NumberFlow value={stats.totalCost} format={(v) => formatUsd(v)} />
          )
        }
        hint={t("request_logs.summary_cost_hint")}
      />
      {stats.cache && (pending || hasCachePercent) ? (
        <Stat
          label={stats.cache.label}
          value={
            pending ? (
              <StatSkeleton widthClass="w-10" />
            ) : (
              <NumberFlow value={stats.cache.percent as number} format={formatRate} />
            )
          }
          hint={stats.cache.hint}
        />
      ) : null}
    </div>
  );
}
