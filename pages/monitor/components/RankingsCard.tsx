import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Boxes, Network, Users, type SatinIconComponent } from "@code-proxy/ui/icons";
import type { MonitorOverview } from "@code-proxy/api-client";
import { Card, NumberFlowText, Tabs, TabsList, TabsTrigger } from "@code-proxy/ui";
import { formatMonitorCount, formatMonitorStamp } from "../model/monitorFormat";
import { MONITOR_CHANNEL_MIN_REQUESTS } from "../model/monitorHealth";
import { modelPerformanceCoverage } from "../model/modelPerformance";
import type { MonitorFilterDimension } from "../model/monitorQueryState";
import { ChannelRanking } from "./ChannelRanking";
import { ConsumerRanking } from "./ConsumerRanking";
import { ModelRanking } from "./ModelRanking";
import { MonitorCardTitle } from "./MonitorCardTitle";
import { successLevel } from "./monitorTheme";

const TABS: MonitorFilterDimension[] = ["models", "channels", "consumers"];
const LOOK: Record<MonitorFilterDimension, { icon: SatinIconComponent }> = {
  models: { icon: Boxes },
  channels: { icon: Network },
  consumers: { icon: Users },
};

/** 有多少渠道在出错：请求太少的不算，和表里的状态点同一套分档。 */
export const failingChannelCount = (overview: MonitorOverview): number =>
  overview.channels.rows.filter(
    (row) =>
      row.requests >= MONITOR_CHANNEL_MIN_REQUESTS && successLevel(row.success_rate) !== "normal",
  ).length;

/**
 * 三张排行（模型、渠道、门户用户）合在一张卡里，每次看一张、占满整行：并排放时每张都窄得
 * 放不下几列。渠道在出错时标签上带着个数，不用切过去才知道。
 */
export function RankingsCard({
  overview,
  legacy,
  isDark,
  selected,
  onSelect,
}: {
  overview: MonitorOverview;
  legacy: boolean;
  isDark: boolean;
  selected: Record<MonitorFilterDimension, string[]>;
  onSelect: (dimension: MonitorFilterDimension, value: string) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<MonitorFilterDimension>("models");
  const coverage = tab === "models" ? modelPerformanceCoverage(overview) : null;
  const failing = legacy ? 0 : failingChannelCount(overview);
  const shared = { overview, legacy, isDark, selected: selected[tab], onSelect };

  return (
    <Card
      title={
        <MonitorCardTitle
          icon={LOOK[tab].icon}
          label={t(`monitor_center.${tab}.title`)}
          note={
            legacy && tab === "channels" ? undefined : (
              <>
                <NumberFlowText
                  effect="fade"
                  template={t(`monitor_center.ranking.count_${tab}`, {
                    count: overview[tab].total,
                    skipInterpolation: true,
                  })}
                  tokens={{ count: { value: overview[tab].total, format: formatMonitorCount } }}
                />
                {coverage
                  ? ` · ${t("monitor_center.ranking.performance_coverage", { since: formatMonitorStamp(coverage) })}`
                  : null}
              </>
            )
          }
        />
      }
      actions={
        <Tabs value={tab} onValueChange={(next) => setTab(next as MonitorFilterDimension)} size="sm">
          <TabsList aria-label={t("monitor_center.ranking.view_label")}>
            {TABS.map((item) => (
              <TabsTrigger key={item} value={item}>
                {t(`monitor_center.filter.${item}`)}
                {item === "channels" && failing > 0 ? (
                  <span
                    className="mc-tab-alert"
                    title={t("monitor_center.ranking.failing_channels", { count: failing })}
                  >
                    {formatMonitorCount(failing)}
                  </span>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    >
      <div key={tab} className="mc-swap">
        {tab === "models" ? (
          <ModelRanking {...shared} />
        ) : tab === "channels" ? (
          <ChannelRanking {...shared} />
        ) : (
          <ConsumerRanking {...shared} />
        )}
      </div>
    </Card>
  );
}
