import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Check, RefreshCw, X, type SatinIconComponent } from "@code-proxy/ui/icons";
import type {
  AlertDeliveryStatus,
  AlertEvent,
  AlertEventDelivery,
  AlertSeverity,
} from "@code-proxy/api-client";
import { formatInteger } from "@code-proxy/domain";
import { Button, DataGrid, NumberFlowText, StatusTag, surface, type DataGridColumn, type StatusTagTone } from "@code-proxy/ui";
import { formatEventTime } from "./eventFormat";

const SEVERITY_TONE: Record<AlertSeverity, StatusTagTone> = {
  info: "neutral",
  warning: "warn",
  critical: "bad",
};

const DELIVERY_TONE: Record<AlertDeliveryStatus, { tone: StatusTagTone; icon: SatinIconComponent }> = {
  sent: { tone: "ok", icon: Check },
  failed: { tone: "bad", icon: X },
};

function DeliveryItem({ delivery }: { delivery: AlertEventDelivery }) {
  const { t } = useTranslation();
  // 状态不只靠颜色和图标：读屏和黑白打印都要能读出「发出去了没有」。
  const tone = DELIVERY_TONE[delivery.status] ?? DELIVERY_TONE.failed;
  const Icon = tone.icon;
  const reason = delivery.error;
  return (
    <li className="min-w-0">
      <StatusTag tone={tone.tone} dot={false} className="max-w-full">
        <Icon size={12} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{delivery.channel_name || delivery.channel_id}</span>
        <span className="sr-only">
          {t(`alerts_page.events.delivery.${delivery.status}`, {
            defaultValue: delivery.status,
          })}
        </span>
      </StatusTag>
      {reason ? (
        <span className="mt-0.5 block break-words text-2xs leading-4 text-sn-label3" title={reason}>
          {reason}
        </span>
      ) : null}
    </li>
  );
}

/**
 * 「最近记录」：后端留最近 200 条，这里取最新的一页。每行是一次告警（或一次测试发送）和它在各个通道上
 * 的投递结果；失败的通道把后端给的简短原因写在旁边，不需要翻服务端日志。
 */
export function EventsPanel({
  items,
  total,
  error,
  loading,
  onReload,
}: {
  /** null：还没读到过。 */
  items: AlertEvent[] | null;
  total: number;
  error: string;
  loading: boolean;
  onReload: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const columns = useMemo<DataGridColumn<AlertEvent>[]>(() => {
    const header = (column: string) => t(`alerts_page.events.column.${column}`);
    return [
      {
        id: "time",
        skeleton: "text",
        header: header("time"),
        width: 128,
        cell: (event) => {
          const time = formatEventTime(event.at, locale);
          return (
            <time dateTime={event.at} title={time.full} className="whitespace-nowrap tabular-nums text-sn-label2">
              {time.short}
            </time>
          );
        },
      },
      {
        id: "rule",
        header: header("rule"),
        width: 144,
        cell: (event) => (
          <span className="truncate whitespace-nowrap text-sn-label">
            {t(`alerts_page.events.rule.${event.rule}`, { defaultValue: event.rule })}
          </span>
        ),
      },
      {
        id: "severity",
        header: header("severity"),
        width: 96,
        cell: (event) => (
          <StatusTag tone={SEVERITY_TONE[event.severity] ?? SEVERITY_TONE.info}>
            {t(`alerts_page.events.severity.${event.severity}`, { defaultValue: event.severity })}
          </StatusTag>
        ),
      },
      {
        id: "subject",
        header: header("subject"),
        width: 176,
        overflowTooltip: (event) => event.subject.name || event.subject.id,
        cell: (event) => (
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sn-label">{event.subject.name || event.subject.id}</span>
            <span className="text-2xs text-sn-label3">
              {t(`alerts_page.events.subject.${event.subject.kind}`, {
                defaultValue: event.subject.kind,
              })}
            </span>
          </span>
        ),
      },
      {
        id: "title",
        header: header("title"),
        width: 200,
        grow: true,
        // 正文最多两行，被截掉时悬停看全文。
        overflowTooltip: (event) => (event.text && event.text !== event.title ? event.text : null),
        cell: (event) => (
          <span className="flex min-w-0 flex-col py-1">
            <span className="font-medium text-sn-label">{event.title}</span>
            {event.text && event.text !== event.title ? (
              <span className="mt-0.5 line-clamp-2 text-xs leading-5 text-sn-label3">{event.text}</span>
            ) : null}
          </span>
        ),
      },
      {
        id: "deliveries",
        header: header("deliveries"),
        width: 176,
        overflowTooltip: false,
        cell: (event) => {
          const deliveries = event.deliveries ?? [];
          return deliveries.length === 0 ? (
            <span className="text-xs text-sn-label3">{t("alerts_page.events.delivery.none")}</span>
          ) : (
            <ul className="min-w-0 space-y-1.5 py-1">
              {deliveries.map((delivery) => (
                <DeliveryItem key={`${delivery.channel_id}:${delivery.status}`} delivery={delivery} />
              ))}
            </ul>
          );
        },
      },
    ];
  }, [locale, t]);

  return (
    <section
      aria-labelledby="alerts-events-title"
      className={`p-4 [--sn-inner-radius:var(--radius-lg)] ${surface({ radius: "xl" })}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="alerts-events-title" className="text-sm font-semibold text-sn-label">
            {t("alerts_page.events.title")}
          </h3>
          <p className="mt-0.5 text-xs text-sn-label3">
            {items && items.length > 0 ? (
              <NumberFlowText
                template={t("alerts_page.events.summary", {
                  shown: "{{shown}}",
                  total: "{{total}}",
                })}
                tokens={{
                  shown: { value: items.length, format: (v) => formatInteger(v) },
                  total: { value: total, format: (v) => formatInteger(v) },
                }}
              />
            ) : (
              t("alerts_page.events.desc")
            )}
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={loading}
          aria-busy={loading}
          onClick={onReload}
        >
          <RefreshCw
            size={14}
            aria-hidden="true"
            className={loading ? "motion-reduce:animate-none motion-safe:animate-spin" : ""}
          />
          {t("alerts_page.events.refresh")}
        </Button>
      </header>

      {/* 卡片里的小表：不再套外框，按行收高。首次读取是骨架，读不到时错误和「重试」落在同一个框里。 */}
      <div className="mt-3">
        <DataGrid<AlertEvent>
          frame={false}
          label={t("alerts_page.events.title")}
          columns={columns}
          rows={items ?? []}
          rowKey={(event) => event.id}
          loading={items === null && !error}
          error={error ? t("alerts_page.events.load_failed", { error }) : null}
          onRetry={onReload}
          empty={{
            title: t("alerts_page.events.empty_title"),
            description: t("alerts_page.events.empty_desc"),
          }}
        />
      </div>
    </section>
  );
}
