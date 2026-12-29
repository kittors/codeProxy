import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@code-proxy/ui";
import type { TimeRange } from "@features/monitor-widgets/monitor-constants";
import {
  FiguresCard,
  PeriodPanel,
  QuotaTank,
  RangeSwitch,
  ResetPanel,
  ServicePanel,
  SpendSection,
  describeExpiry,
  overallState,
  todaySpend,
  useDeckInView,
  type usePublicPanels,
} from "@features/portal-desk";
import type { ChartDataResponse, PublicUsageSummaryResponse } from "@features/portal-desk/data/types";

type Panels = ReturnType<typeof usePublicPanels>;

/** 「用量」：左边水箱，右边服务状态（管理员没公开时水箱占满整行），下面是自己的三个数，再往下是钱花在哪。 */
export function UsageTab({
  subjectKey,
  summary,
  readings,
  quotaReady,
  chartData,
  refreshing,
  failed,
  now,
  timeRange,
  onTimeRangeChange,
  status,
  resets,
  periods,
  expiresAt,
  showKeys,
  onRefresh,
  onRenew,
}: {
  /** 换了账号，水箱要从头来，不带着上一个账号选中的周期。 */
  subjectKey: string;
  summary: PublicUsageSummaryResponse | null;
  readings: Parameters<typeof QuotaTank>[0]["readings"];
  quotaReady: boolean;
  chartData: ChartDataResponse | null;
  refreshing: boolean;
  /** 图表没读到、也没有旧数据可显示。 */
  failed: boolean;
  now: number;
  timeRange: TimeRange;
  onTimeRangeChange: (value: TimeRange) => void;
  status: Panels["status"];
  /** Codex 额度重置：undefined 正在读（先占住位置），null 不给看。 */
  resets: Panels["resets"];
  /** 账号池的重置周期，同上。 */
  periods: Panels["periods"];
  expiresAt?: string | null;
  showKeys: boolean;
  onRefresh: () => void;
  /** 能自助充值时才有。 */
  onRenew?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const deckRef = useRef<HTMLDivElement | null>(null);
  useDeckInView(deckRef, subjectKey);

  const spend = useMemo(() => todaySpend(summary, chartData, now), [summary, chartData, now]);
  const expiry = describeExpiry(expiresAt, now, t, i18n.language);

  return (
    <>
      <div className="dk-hero" data-solo={status?.enabled ? undefined : ""}>
        <div ref={deckRef}>
          <QuotaTank
            key={subjectKey}
            readings={readings}
            spend={spend}
            display={summary?.display}
            shared={summary?.["quota-left"]?.some((item) => item.shared)}
            service={overallState(status)}
            loading={!quotaReady}
            refreshing={refreshing}
            onRefresh={onRefresh}
            expiry={expiry}
            now={now}
            expiryAction={
              onRenew ? (
                <Button
                  size="sm"
                  variant={expiry?.expired || expiry?.soon ? "primary" : "secondary"}
                  data-testid="portal-usage-renew-shortcut"
                  onClick={onRenew}
                >
                  {t("portal_desk.plans")}
                </Button>
              ) : undefined
            }
          />
        </div>
        <FiguresCard summary={summary} loading={!quotaReady} now={now} />
        {status?.enabled ? <ServicePanel status={status} /> : null}
      </div>
      {resets === null ? null : <ResetPanel resets={resets} now={now} />}
      {periods === null ? null : <PeriodPanel periods={periods} now={now} />}
      <SpendSection
        data={chartData}
        loading={!chartData && !failed}
        days={timeRange}
        rangeControl={<RangeSwitch value={timeRange} onChange={onTimeRangeChange} />}
        showKeys={showKeys}
        showYear
        now={now}
      />
    </>
  );
}
