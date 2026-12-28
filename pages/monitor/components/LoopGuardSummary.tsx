import { useTranslation } from "react-i18next";
import { Info, ShieldCheck } from "@code-proxy/ui/icons";
import { HoverTooltip, NumberFlow } from "@code-proxy/ui";
import type { MonitorLoopGuard } from "@code-proxy/api-client";
import { formatMonitorCompact, formatMonitorCost } from "../model/monitorFormat";

/**
 * Whether loop protection stopped anything in the window. A backend without it sends
 * no summary at all, and one with it sends zeros for tenants that never turned a check
 * on: neither gets a section that only says "0".
 */
export const hasLoopGuardActivity = (guard: MonitorLoopGuard | null): guard is MonitorLoopGuard =>
  guard !== null && guard.reply_loops + guard.tool_loops > 0;

/**
 * What loop protection stopped, as part of the failure analysis: its interceptions are
 * failed requests of their own kind, counted in the failures above them, and a reader
 * who sees them there should know they were stopped on purpose.
 *
 * The saving is the backend's estimate and covers answered tool-call loops only; a row
 * with nothing to show is left out rather than shown as zero.
 */
export function LoopGuardSummary({ guard }: { guard: MonitorLoopGuard }) {
  const { t } = useTranslation();
  const rows = [
    {
      key: "reply_loops",
      label: t("monitor_center.loop_guard.reply_loops"),
      value: guard.reply_loops,
    },
    {
      key: "tool_loops",
      label: t("monitor_center.loop_guard.tool_loops"),
      value: guard.tool_loops,
    },
  ].filter((row) => row.value > 0);

  return (
    <section aria-label={t("monitor_center.loop_guard.title")} className="mc-loop">
      <h4>
        <ShieldCheck size={14} className="shrink-0 self-center" aria-hidden="true" />
        {t("monitor_center.loop_guard.title")}
        <HoverTooltip content={t("monitor_center.loop_guard.hint")}>
          <span tabIndex={0} role="note" aria-label={t("monitor_center.loop_guard.hint")}>
            <Info size={12} aria-hidden="true" />
          </span>
        </HoverTooltip>
      </h4>
      <dl>
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd>
              <NumberFlow value={row.value} format={formatMonitorCompact} />
            </dd>
          </div>
        ))}
        {guard.estimated_saved_cost > 0 ? (
          <div>
            <dt>{t("monitor_center.loop_guard.saved")}</dt>
            <dd>
              <NumberFlow value={guard.estimated_saved_cost} format={formatMonitorCost} />
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
