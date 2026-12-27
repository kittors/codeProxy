import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@code-proxy/ui";
import type { TimeRange } from "@features/monitor-widgets/monitor-constants";
import {
  QuotaTank,
  RangeSwitch,
  ServicePanel,
  SpendSection,
  describeExpiry,
  localDateKey,
  overallState,
  recentDailySpend,
  useOutOfView,
  type useServiceStatus,
} from "@features/portal-desk";
import type { ChartDataResponse } from "@features/portal-desk/data/types";

/** 「用量」：左边水箱，右边服务状态（管理员没公开时水箱占满整行），往下是钱花在哪。 */
export function UsageTab({
  subjectKey,
  readings,
  quotaReady,
  chartData,
  refreshing,
  failed,
  now,
  timeRange,
  onTimeRangeChange,
  status,
  expiresAt,
  showKeys,
  onRefresh,
  onRenew,
  onDeckVisibleChange,
}: {
  /** 换了账号，水箱要从头来，不带着上一个账号选中的周期。 */
  subjectKey: string;
  readings: Parameters<typeof QuotaTank>[0]["readings"];
  quotaReady: boolean;
  chartData: ChartDataResponse | null;
  refreshing: boolean;
  /** 图表没读到、也没有旧数据可显示。 */
  failed: boolean;
  now: number;
  timeRange: TimeRange;
  onTimeRangeChange: (value: TimeRange) => void;
  status: ReturnType<typeof useServiceStatus>[0];
  expiresAt?: string | null;
  showKeys: boolean;
  onRefresh: () => void;
  /** 能自助充值时才有。 */
  onRenew?: () => void;
  /** 水箱滚出屏幕后，顶栏接着显示额度。 */
  onDeckVisibleChange: (visible: boolean) => void;
}) {
  const { t } = useTranslation();
  const deckRef = useRef<HTMLDivElement | null>(null);
  const outOfView = useOutOfView(deckRef, subjectKey);
  useEffect(() => {
    onDeckVisibleChange(!outOfView);
    return () => onDeckVisibleChange(false);
  }, [onDeckVisibleChange, outOfView]);

  const spend = useMemo(() => {
    const today = localDateKey(new Date(now));
    return {
      today: chartData ? (chartData.heatmap_series?.find((point) => point.date === today)?.cost ?? 0) : null,
      recentDaily: recentDailySpend(chartData?.heatmap_series, now),
    };
  }, [chartData, now]);
  const expiry = describeExpiry(expiresAt, now, t);

  return (
    <>
      <div className="dk-hero" data-solo={status?.enabled ? undefined : ""}>
        <div ref={deckRef}>
          <QuotaTank
            key={subjectKey}
            readings={readings}
            spend={spend}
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
        {status?.enabled ? <ServicePanel status={status} /> : null}
      </div>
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
