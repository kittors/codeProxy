import type { MonitorRealtime } from "@code-proxy/api-client";
import { surface } from "@code-proxy/ui";
import type { MonitorHealthReport } from "../model/monitorHealth";
import { HealthPanel } from "./HealthPanel";
import { LivePanel } from "./LivePanel";

/** 「现在正常吗」：左边是分数和扣分原因，右边是最近一小时每分钟的流量，一张卡读完。 */
export function NowCard({
  report,
  legacy,
  realtime,
  unavailable,
  isDark,
}: {
  report: MonitorHealthReport;
  legacy: boolean;
  realtime: MonitorRealtime | null;
  /** 后端没有实时接口。 */
  unavailable: boolean;
  isDark: boolean;
}) {
  return (
    <section className={`${surface({ radius: "xl" })} mc-now`}>
      <HealthPanel report={report} legacy={legacy} />
      <LivePanel realtime={realtime} unavailable={unavailable} isDark={isDark} />
    </section>
  );
}
