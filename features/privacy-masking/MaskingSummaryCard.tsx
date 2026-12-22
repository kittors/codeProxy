import { useTranslation } from "react-i18next";
import { ShieldCheck, ShieldOff } from "@code-proxy/ui/icons";
import { AnimatedNumber, Button, EmptyState, NumberFlow, SegmentedControl, Skeleton, StatusTag, surface } from "@code-proxy/ui";
import type { MaskSummary } from "@code-proxy/api-client";
import { formatInteger } from "@code-proxy/domain";
import { formatCompact } from "./format";
import { MaskingDayBars } from "./MaskingDayBars";
import { MaskingFlow } from "./MaskingFlow";

/**
 * 观测页的头卡：这段时间没让上游看到的有多少（处数是主角，副指标是不同的值、请求数和被拦下的
 * 请求），每天各多少，以及从哪些客户端来、发往哪些渠道。
 *
 * 脱敏关着、也从没遮过任何东西时，不摆一个 0 出来让人以为「坏了」，而是说清现在请求原样发往
 * 上游，并给出打开的入口。门户只读、开不开由管理员决定：那里只说明，不给入口；流向图右边是上游
 * 厂商而不是渠道，不能点来筛选。
 */
export function MaskingSummaryCard({
  summary,
  enabled,
  days,
  onDays,
  selectedClient,
  selectedChannel,
  onSelect,
  onOpenSettings,
  scope = "tenant",
}: {
  summary: MaskSummary | null;
  enabled: boolean;
  days: 7 | 30;
  onDays: (days: 7 | 30) => void;
  selectedClient?: string;
  selectedChannel?: string;
  onSelect: (side: "client" | "channel", id: string) => void;
  onOpenSettings: () => void;
  scope?: "tenant" | "portal";
}) {
  const { t } = useTranslation();
  const card = `${surface({ radius: "xl" })} p-4`;

  if (summary && summary.requests === 0 && !enabled) {
    return (
      <section className={card}>
        <EmptyState
          icon={<ShieldOff size={20} aria-hidden="true" />}
          title={
            scope === "portal"
              ? t("privacy_masking.portal.off_title")
              : t("privacy_masking.off.title")
          }
          description={
            scope === "portal"
              ? t("privacy_masking.portal.off_desc")
              : t("privacy_masking.off.description")
          }
          action={
            scope === "portal" ? undefined : (
              <Button size="sm" variant="primary" onClick={onOpenSettings}>
                <ShieldCheck size={14} aria-hidden="true" />
                {t("privacy_masking.off.turn_on")}
              </Button>
            )
          }
        />
      </section>
    );
  }

  return (
    <section className={card} aria-labelledby="pm-summary-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="pm-summary-title" className="text-base leading-6 font-semibold text-sn-label">
            {t("privacy_masking.summary.title")}
          </h2>
          <p className="mt-0.5 text-xs leading-4 text-sn-label3">
            {enabled ? t("privacy_masking.summary.subtitle_on") : t("privacy_masking.summary.subtitle_off")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusTag tone={enabled ? "ok" : "neutral"}>
            {enabled ? t("privacy_masking.status_on") : t("privacy_masking.status_off")}
          </StatusTag>
          <SegmentedControl
            size="sm"
            ariaLabel={t("privacy_masking.range_aria")}
            value={String(days) as "7" | "30"}
            onChange={(value) => onDays(value === "30" ? 30 : 7)}
            options={[
              { value: "7", label: t("privacy_masking.range_7") },
              { value: "30", label: t("privacy_masking.range_30") },
            ]}
          />
        </div>
      </header>

      {summary ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:gap-8">
          <div className="flex min-w-0 flex-col gap-4">
            <div>
              <div className="flex items-baseline gap-2">
                <AnimatedNumber
                  value={summary.places}
                  format={(v) => formatInteger(v)}
                  className="text-4xl leading-10 font-semibold tracking-tight text-sn-label tabular-nums"
                />
              </div>
              <p className="mt-1 text-sm text-sn-label2">{t("privacy_masking.summary.places", { count: summary.places })}</p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sn-label3">
                <li className="flex items-center gap-1">
                  <span className="font-semibold text-sn-label tabular-nums">
                    <NumberFlow value={summary.distinct} format={formatCompact} />
                  </span>
                  <span>{t("privacy_masking.summary.distinct")}</span>
                </li>
                <li className="flex items-center gap-1">
                  <span className="font-semibold text-sn-label tabular-nums">
                    <NumberFlow value={summary.requests} format={formatCompact} />
                  </span>
                  <span>{t("privacy_masking.summary.requests")}</span>
                </li>
                {summary.blocked > 0 ? (
                  <li className="flex items-center gap-1">
                    <span className="font-semibold text-rose-600 tabular-nums dark:text-rose-300">
                      <NumberFlow value={summary.blocked} format={formatCompact} />
                    </span>
                    <span>{t("privacy_masking.summary.blocked")}</span>
                  </li>
                ) : null}
              </ul>
            </div>
            <MaskingDayBars days={summary.days} />
          </div>
          {summary.clients.length > 0 && summary.channels.length > 0 ? (
            <MaskingFlow
              clients={summary.clients}
              channels={summary.channels}
              selectedClient={selectedClient}
              selectedChannel={selectedChannel}
              onSelect={onSelect}
              channelsSelectable={scope !== "portal"}
            />
          ) : (
            <EmptyState compact title={t("privacy_masking.summary.nothing_yet")} />
          )}
        </div>
      ) : (
        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]" aria-hidden="true">
          <div className="space-y-3">
            <Skeleton className="h-12 w-44" rounded="lg" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-12 w-full" rounded="lg" />
          </div>
          <Skeleton className="h-40 w-full" rounded="lg" />
        </div>
      )}
    </section>
  );
}
