import { Fragment, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  formatCompactNumber,
  formatDurationMs,
  formatInteger,
  formatRate,
  formatUsd,
  isDistinctModelIdentity,
} from "@code-proxy/domain";
import { Button, EmptyState, GridFacetFilter, Skeleton, isGridFilterActive, setGridFilter, type GridFilters } from "@code-proxy/ui";
import { ChevronDown, ChevronLeft, ChevronRight, ListFilter } from "@code-proxy/ui/icons";
import { REQUEST_LOG_PAGE_SIZES, type RequestLogsRow } from "@features/request-log-viewer";
import { computeOutputTokensPerSecond } from "@features/request-log-viewer/requestLogMetrics";
import type { PublicLogFilters } from "../data/usePublicLogFilters";
import { useQuietRefresh } from "../data/useQuietRefresh";
import { VendorMark } from "../shell/VendorMark";
import { vendorTint } from "../shell/brand";
import { formatDayHeading } from "../shell/deskTime";
import { RefreshButton } from "../shell/RefreshButton";
import { SegSwitch } from "../shell/SegSwitch";
import { cacheShare, clientLabel, groupByDay, promptUse, timing } from "./ledgerRows";
import { RequestReceipt } from "./RequestReceipt";
import "../styles/ledger.css";

type StatusTab = "all" | "success" | "failed";

function statusOf(filters: GridFilters): StatusTab {
  const value = filters.status;
  if (value?.type !== "options" || value.values.length !== 1) return "all";
  const only = value.values[0];
  return only === "success" || only === "failed" ? only : "all";
}

const hasFilters = (filters: GridFilters) => Object.keys(filters).length > 0;

/** 手机上收进筛选键里的那几项；成功、失败一直在外面。 */
const FACETS = ["model", "identity", "agent"] as const;

/** 花费很小的请求多写两位，否则一整列都是 $0.00。 */
const formatCost = (value: number) => (value > 0 && value < 0.0001 ? "<$0.0001" : formatUsd(value));

function LedgerRow({
  row,
  open,
  slowest,
  showKey,
  showClient,
  showCost,
  onToggle,
  footer,
  columns,
}: {
  row: RequestLogsRow;
  open: boolean;
  slowest: number;
  showKey: boolean;
  showClient: boolean;
  showCost: boolean;
  onToggle: () => void;
  footer?: ReactNode;
  columns: number;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const use = promptUse(row);
  const cached = cacheShare(use);
  const time = timing(row);
  const speed = computeOutputTokensPerSecond(row);
  const upstream = isDistinctModelIdentity(row.model, row.upstreamModel) ? row.upstreamModel : "";
  const clock = Number.isFinite(row.timestampMs)
    ? new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(row.timestampMs)
    : row.timestamp;
  const width = (ms: number) => `${slowest > 0 ? Math.max(1.5, (ms / slowest) * 100) : 0}%`;
  return (
    <>
      <tr
        className="dk-row"
        data-open={open ? "" : undefined}
        data-failed={row.failed ? "" : undefined}
        onClick={(event) => {
          // 选中文字、点行内按钮都不算「点这一行」。
          if ((event.target as HTMLElement).closest("button, a") || window.getSelection()?.toString()) return;
          onToggle();
        }}
      >
        <td className="dk-c-time">{clock}</td>
        <td className="dk-c-model">
          <span className="dk-model dk-branded" style={vendorTint(row.model)}>
            <span className="dk-tile" aria-hidden="true">
              <VendorMark id={row.model} size={20} />
            </span>
            <span className="dk-model-name">
              <span title={row.model}>{row.model || "—"}</span>
              {row.failed ? (
                <small data-bad="">
                  {t(row.guardKind ? "portal_desk.row_stopped" : "portal_desk.row_failed")}
                </small>
              ) : row.upstreamModelMismatch && row.upstreamResponseModel ? (
                <small>
                  {t("portal_desk.row_answered_by", { model: row.upstreamResponseModel })}
                </small>
              ) : upstream ? (
                <small>{t("portal_desk.row_routed_to", { model: upstream })}</small>
              ) : null}
            </span>
          </span>
        </td>
        {showKey ? <td className="dk-c-key">{row.apiKeyOwnName || row.apiKeyName || row.maskedApiKey}</td> : null}
        {showClient ? (
          <td className="dk-c-client">
            {clientLabel(row, t)}
            {row.clientVersion ? <small>{row.clientVersion}</small> : null}
          </td>
        ) : null}
        <td className="dk-c-in dk-num" title={formatInteger(use.prompt)}>
          <span className="dk-cap">{t("portal_desk.col.input")}</span>
          {formatCompactNumber(use.prompt)}
          {cached === null ? null : (
            <small className="dk-cached">
              {t("portal_desk.cached_share", { percent: Math.floor(cached * 100) })}
              <i aria-hidden="true">
                <b style={{ width: `${cached * 100}%` }} />
              </i>
            </small>
          )}
        </td>
        <td className="dk-c-out dk-num" title={formatInteger(row.outputTokens)}>
          <span className="dk-cap">{t("portal_desk.col.output")}</span>
          {formatCompactNumber(row.outputTokens)}
          <small>{speed === null ? null : formatRate(speed, { unit: " tok/s" })}</small>
        </td>
        <td className="dk-c-took">
          <span className="dk-took">
            <span className="dk-num">{time.total > 0 ? formatDurationMs(time.total, { fixedSecondsDigits: 1 }) : "—"}</span>
            <small>{time.first === null ? null : t("portal_desk.first_after", { time: formatDurationMs(time.first, { fixedSecondsDigits: 1 }) })}</small>
          </span>
          <span className="dk-took-bar" aria-hidden="true">
            <i style={{ width: width(time.first ?? time.total) }} data-wait="" />
            {time.first === null ? null : <i style={{ width: width(time.total - time.first) }} />}
          </span>
        </td>
        {showCost ? <td className="dk-c-cost dk-num">{formatCost(row.cost)}</td> : null}
        <td className="dk-c-more">
          <button
            type="button"
            aria-expanded={open}
            aria-label={t(open ? "portal_desk.row_close" : "portal_desk.row_open", { model: row.model, time: clock })}
            onClick={onToggle}
          >
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </td>
      </tr>
      {open ? (
        <tr className="dk-row-detail">
          <td colSpan={columns}>
            <RequestReceipt row={row} costs={showCost} footer={footer} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/**
 * 请求明细。一行一次请求：什么时候、哪个模型、多少 Token、等了多久、花了多少；点开是小票。
 * 同一份 <table> 在手机上由 CSS 排成两行一条，不另写一套。
 */
export function RequestLedger({
  title,
  logFilters,
  identity,
  stats,
  lastUpdatedAt,
  loading,
  rows,
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  rangeControl,
  onRefresh,
  onQuietRefresh,
  renderDetailFooter,
}: {
  title: string;
  logFilters: PublicLogFilters;
  identity: "key" | "none";
  stats: { total: number; success_rate: number; total_tokens: number; total_cost: number };
  /** 这一页数据回来的时刻；null 是还没回来过。 */
  lastUpdatedAt: number | null;
  loading: boolean;
  rows: readonly RequestLogsRow[];
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  rangeControl?: ReactNode;
  /** 单独成页时给一个刷新键；和水箱同页时用水箱旁边那颗。 */
  onRefresh?: () => void;
  /** 不出声地重读这一页：不转圈、不变淡，新请求自己出现在最上面。 */
  onQuietRefresh?: () => Promise<unknown>;
  renderDetailFooter?: (row: RequestLogsRow) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  const [openId, setOpenId] = useState<string | null>(null);
  const { filters, setFilters, options, clients, costs: showCost } = logFilters;
  const days = useMemo(() => groupByDay(rows), [rows]);
  const slowest = useMemo(() => Math.max(0, ...rows.map((row) => row.latencyMs ?? 0)), [rows]);
  const showKey = identity === "key" && options.identity.length > 1;
  const showClient = clients === "supported";
  const columns = 6 + (showKey ? 1 : 0) + (showClient ? 1 : 0) + (showCost ? 1 : 0);
  const pending = lastUpdatedAt === null;
  const now = lastUpdatedAt ?? Date.now();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const filtered = hasFilters(filters);
  const facetsId = useId();
  const facetCount = FACETS.filter((id) => isGridFilterActive(filters[id])).length;
  // 只有手机会收起来（见 ledger.css）；带着筛选条件进来时先摊开，免得看不出为什么少了几条。
  const [facetsOpen, setFacetsOpen] = useState(facetCount > 0);
  const root = useRef<HTMLElement | null>(null);
  // 看着展开的小票、翻到了后面几页、已经往下读了一段时都停着：新的行插进来会把正在看的内容顶走。
  useQuietRefresh(
    onQuietRefresh && page === 1 && openId === null && !pending
      ? async () => {
          if ((root.current?.getBoundingClientRect().top ?? 0) > -120) await onQuietRefresh();
        }
      : null,
    `${lastUpdatedAt ?? 0}`,
  );
  const go = (next: number) => {
    setOpenId(null);
    onPageChange(next);
  };

  return (
    <section ref={root} className="dk-ledger" data-testid="portal-ledger" aria-label={title}>
      <header className="dk-head">
        <h3 className="dk-title">{title}</h3>
        {!pending && total > 0 ? (
          <p className="dk-ledger-sum">
            {t(showCost ? "portal_desk.ledger_sum" : "portal_desk.ledger_sum_plain", {
              total: formatInteger(stats.total),
              rate: `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(Math.floor(stats.success_rate * 10) / 10)}%`,
              cost: formatUsd(stats.total_cost),
            })}
          </p>
        ) : null}
        <div className="dk-head-end">
          {rangeControl}
          {onRefresh ? <RefreshButton busy={loading} onClick={onRefresh} /> : null}
        </div>
      </header>
      <div className="dk-filters">
        <SegSwitch<StatusTab>
          label={t("request_logs.filter_status")}
          value={statusOf(filters)}
          onChange={(next) =>
            setFilters(setGridFilter(filters, "status", next === "all" ? undefined : { type: "options", values: [next] }))
          }
          options={[
            { value: "all", label: t("request_logs.status_all") },
            { value: "success", label: t("request_logs.status_success") },
            { value: "failed", label: t("request_logs.status_failed") },
          ]}
        />
        <button
          type="button"
          className="dk-icon-btn dk-filters-toggle"
          aria-label={t("portal_desk.filters")}
          aria-expanded={facetsOpen}
          aria-controls={facetsId}
          onClick={() => setFacetsOpen((value) => !value)}
        >
          <ListFilter size={16} />
          {facetCount > 0 ? <b>{facetCount}</b> : null}
        </button>
        <div id={facetsId} className="dk-facets" data-open={facetsOpen ? "" : undefined}>
          <GridFacetFilter columnId="model" label={t("request_logs.col_model")} options={options.model} filters={filters} onFiltersChange={setFilters} />
          {showKey ? (
            <GridFacetFilter columnId="identity" label={t("request_logs.col_key_name")} options={options.identity} filters={filters} onFiltersChange={setFilters} />
          ) : null}
          {showClient ? (
            <GridFacetFilter columnId="agent" label={t("portal_desk.col.client")} options={options.agent} filters={filters} onFiltersChange={setFilters} />
          ) : null}
          {filtered ? (
            <button type="button" className="dk-more" onClick={() => setFilters({})}>
              {t("request_logs.clear_filters")}
            </button>
          ) : null}
        </div>
      </div>

      {pending ? (
        <div className="dk-ledger-wait" role="status" aria-label={t("common.loading")}>
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="block h-14 w-full rounded-2xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState
            fill
            scene="search"
            title={t("request_logs.no_match_title")}
            description={t("portal_desk.no_match_hint")}
            action={
              <Button size="sm" onClick={() => setFilters({})}>
                {t("request_logs.clear_filters")}
              </Button>
            }
          />
        ) : (
          <EmptyState
            fill
            scene="inbox"
            title={t("portal_desk.no_requests")}
            description={t("portal_desk.no_requests_hint")}
          />
        )
      ) : (
        <div className="dk-card dk-ledger-card">
          <table className="dk-table" aria-busy={loading} data-cols={`${showKey ? "k" : ""}${showClient ? "c" : ""}`}>
            <thead>
              <tr>
                <th className="dk-c-time">{t("portal_desk.col.time")}</th>
                <th className="dk-c-model">{t("portal_desk.col.model")}</th>
                {showKey ? <th className="dk-c-key">{t("portal_desk.col.key")}</th> : null}
                {showClient ? <th className="dk-c-client">{t("portal_desk.col.client")}</th> : null}
                <th className="dk-c-in dk-num">{t("portal_desk.col.input")}</th>
                <th className="dk-c-out dk-num">{t("portal_desk.col.output")}</th>
                <th className="dk-c-took">{t("portal_desk.col.took")}</th>
                {showCost ? <th className="dk-c-cost dk-num">{t("portal_desk.col.cost")}</th> : null}
                <th className="dk-c-more">
                  <span className="sr-only">{t("portal_desk.col.detail")}</span>
                </th>
              </tr>
            </thead>
            {days.map((day) => (
              <tbody key={day.key}>
                <tr className="dk-day">
                  <th colSpan={columns} scope="rowgroup">
                    {Number.isFinite(day.atMs) ? formatDayHeading(day.atMs, now, language) : "—"}
                  </th>
                </tr>
                {day.rows.map((row) => (
                  <Fragment key={row.id}>
                    <LedgerRow
                      row={row}
                      open={openId === row.id}
                      slowest={slowest}
                      showKey={showKey}
                      showClient={showClient}
                      showCost={showCost}
                      columns={columns}
                      onToggle={() => setOpenId((current) => (current === row.id ? null : row.id))}
                      footer={openId === row.id ? renderDetailFooter?.(row) : undefined}
                    />
                  </Fragment>
                ))}
              </tbody>
            ))}
          </table>
          <footer className="dk-pager">
            <p>
              {t("portal_desk.pager", {
                from: formatInteger((page - 1) * pageSize + 1),
                to: formatInteger(Math.min(total, page * pageSize)),
                total: formatInteger(total),
              })}
            </p>
            <div className="dk-pager-size">
              <span>{t("portal_desk.per_page")}</span>
              <SegSwitch
                label={t("portal_desk.per_page")}
                value={pageSize}
                onChange={(size) => {
                  setOpenId(null);
                  onPageSizeChange(size);
                }}
                options={REQUEST_LOG_PAGE_SIZES.map((size) => ({ value: size as number, label: String(size) }))}
              />
            </div>
            <div className="dk-pager-go">
              <Button size="sm" disabled={page <= 1 || loading} onClick={() => go(page - 1)}>
                <ChevronLeft size={16} />
                {t("portal_desk.prev_page")}
              </Button>
              <span>{t("portal_desk.page_of", { page: formatInteger(page), pages: formatInteger(pages) })}</span>
              <Button size="sm" disabled={page >= pages || loading} onClick={() => go(page + 1)}>
                {t("portal_desk.next_page")}
                <ChevronRight size={16} />
              </Button>
            </div>
          </footer>
        </div>
      )}
    </section>
  );
}
