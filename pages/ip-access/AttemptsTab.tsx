import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ipAccessApi,
  type AuthAttempt,
  type AuthAttemptWindow,
} from "@code-proxy/api-client";
import { Download } from "@code-proxy/ui/icons";
import {
  Button,
  FilterBar,
  GRID_WIDTH,
  DataGrid,
  DataGridPagination,
  StatusTag,
  useToast,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { parseAttemptQuery } from "./attemptQuery";
import { WindowSelect } from "./WindowSelect";

const PAGE_SIZE_OPTIONS = [20, 50, 100];
const OUTCOMES = ["", "failure", "throttled", "blocked", "success", "auto_banned", "would_ban"];
const SURFACES = ["", "admin_login", "portal_login", "portal_signup", "management_key", "refresh", "request"];

const OUTCOME_STATUS_TONE: Record<string, StatusTagTone> = {
  failure: "bad",
  throttled: "warn",
  blocked: "bad",
  auto_banned: "bad",
  would_ban: "neutral",
  success: "ok",
};

// 「已拦截 / 已自动封禁」沿用墨色实底和失败的红色区分开（墨色不是装饰色）。
const OUTCOME_EXTRA_CLASS: Record<string, string> = {
  blocked: "bg-sn-label text-sn-workspace dark:bg-white/20 dark:text-sn-label",
  auto_banned: "bg-sn-label text-sn-workspace dark:bg-white/20 dark:text-sn-label",
};

export function AttemptsTab({
  ipFilter,
  refreshToken,
}: {
  ipFilter: string;
  refreshToken: number;
}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [items, setItems] = useState<AuthAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [query, setQuery] = useState(ipFilter);
  const { ip, username } = useMemo(() => parseAttemptQuery(query), [query]);
  const [outcome, setOutcome] = useState("");
  const [surface, setSurface] = useState("");
  const [window_, setWindow] = useState<AuthAttemptWindow>("24h");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setQuery(ipFilter);
  }, [ipFilter]);

  const load = useCallback(
    async (nextPage: number, size: number) => {
      setLoading(true);
      try {
        const response = await ipAccessApi.attempts({
          ip: ip || undefined,
          username: username || undefined,
          surface: surface || undefined,
          outcome: outcome || undefined,
          window: window_,
          page: nextPage,
          size,
        });
        setItems(response.items ?? []);
        setTotal(response.total ?? 0);
        setPage(response.page || nextPage);
        setPageSize(response.size || size);
        setLoadError(null);
      } catch (error) {
        // 读不到时表格显示出错态和「重试」，不是一张看起来「没有记录」的空表。
        setLoadError(error instanceof Error ? error.message : "");
      } finally {
        setLoading(false);
      }
    },
    [ip, outcome, surface, username, window_],
  );

  useEffect(() => {
    void load(1, pageSize);
    // Filter changes always reset to page 1; page navigation calls load directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ip, outcome, surface, username, window_, refreshToken]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const filtered = Boolean(ip || username || surface || outcome);
  const clearFilters = () => {
    setQuery("");
    setSurface("");
    setOutcome("");
  };

  // The export mirrors the active filters: exporting something other than what
  // is on screen is the kind of surprise that makes an export untrustworthy.
  const exportAttempts = useCallback(async () => {
    setExporting(true);
    try {
      await ipAccessApi.exportAttempts({
        ip: ip || undefined,
        username: username || undefined,
        surface: surface || undefined,
        outcome: outcome || undefined,
        window: window_,
      });
    } catch (error) {
      notify({
        type: "error",
        message: error instanceof Error ? error.message : t("ip_access.export_failed"),
      });
    } finally {
      setExporting(false);
    }
  }, [ip, notify, outcome, surface, t, username, window_]);

  const columns = useMemo<DataGridColumn<AuthAttempt>[]>(
    () => [
      {
        id: "time",
        header: t("ip_access.col_time"),
        width: GRID_WIDTH.timestamp,
        minWidth: 152,
        cell: (item) => {
          const parsed = item.occurred_at ? Date.parse(item.occurred_at) : Number.NaN;
          return Number.isFinite(parsed) ? new Date(parsed).toLocaleString(i18n.language) : "—";
        },
      },
      {
        id: "ip",
        header: t("ip_access.col_source"),
        width: 160,
        minWidth: 120,
        overflowTooltip: true,
        cell: (item) => (
          <span className="min-w-0 truncate text-sm">
            <span className="font-mono leading-none">{item.ip || "—"}</span>
            {item.ip && !item.trusted ? ` (${t("ip_access.untrusted_short")})` : ""}
          </span>
        ),
      },
      {
        id: "outcome",
        header: t("ip_access.col_outcome"),
        width: GRID_WIDTH.compact,
        minWidth: 96,
        cell: (item) =>
          item.outcome && OUTCOMES.includes(item.outcome) ? (
            <StatusTag
              tone={OUTCOME_STATUS_TONE[item.outcome] ?? "neutral"}
              className={OUTCOME_EXTRA_CLASS[item.outcome]}
            >
              {t(`ip_access.outcome_${item.outcome}`)}
            </StatusTag>
          ) : (
            <span className="text-sn-label3">{item.outcome || "—"}</span>
          ),
      },
      {
        id: "surface",
        header: t("ip_access.col_surface"),
        width: GRID_WIDTH.compact,
        minWidth: 96,
        cell: (item) =>
          item.surface
            ? t(`ip_access.surface_${item.surface}`, { defaultValue: item.surface })
            : "—",
      },
      {
        id: "username",
        header: t("ip_access.col_username"),
        width: 144,
        minWidth: 108,
        overflowTooltip: true,
        cell: (item) => item.username || "—",
      },
      {
        id: "reason",
        header: t("ip_access.col_reason"),
        width: 220,
        minWidth: 140,
        grow: 1,
        overflowTooltip: true,
        cell: (item) => (
          <span className="text-sm text-sn-label2">{item.reason || "—"}</span>
        ),
      },
      {
        id: "ua",
        header: t("ip_access.col_user_agent"),
        width: 220,
        minWidth: 140,
        grow: 1,
        overflowTooltip: true,
        cell: (item) => (
          <span className="text-xs text-sn-label3">{item.user_agent || "—"}</span>
        ),
      },
    ],
    [i18n.language, t],
  );

  return (
    <>
      <FilterBar
        className="shrink-0 pb-3"
        leading={<WindowSelect value={window_} onChange={setWindow} />}
        search={{
          value: query,
          onChange: setQuery,
          placeholder: t("ip_access.attempt_search_placeholder"),
        }}
        filters={[
          {
            id: "outcome",
            label: t("ip_access.col_outcome"),
            allLabel: t("ip_access.outcome_all"),
            value: outcome,
            onChange: setOutcome,
            options: OUTCOMES.filter(Boolean).map((value) => ({
              value,
              label: t(`ip_access.outcome_${value}`),
            })),
          },
          {
            id: "surface",
            label: t("ip_access.col_surface"),
            allLabel: t("ip_access.surface_all"),
            value: surface,
            onChange: setSurface,
            options: SURFACES.filter(Boolean).map((value) => ({
              value,
              label: t(`ip_access.surface_${value}`),
            })),
          },
        ]}
        end={
          <Button
            variant="secondary"
            onClick={() => void exportAttempts()}
            disabled={exporting}
            aria-busy={exporting}
          >
            <Download size={16} aria-hidden="true" />
            {t("ip_access.export_csv")}
          </Button>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col">
        <DataGrid<AuthAttempt>
          fill
          fitColumns
          id="ip-access-attempts"
          label={t("ip_access.tab_attempts")}
          rows={items}
          columns={columns}
          rowKey={(item) => String(item.id)}
          loading={loading}
          error={loadError === null ? null : loadError || t("ip_access.load_failed")}
          onRetry={() => void load(page, pageSize)}
          empty={
            filtered
              ? {
                  title: t("ip_access.no_attempts"),
                  action: (
                    <Button size="sm" onClick={clearFilters}>
                      {t("common.clear_filters")}
                    </Button>
                  ),
                }
              : { title: t("ip_access.no_attempts") }
          }
          resetScrollKey={`${page}|${pageSize}|${ip}|${username}|${surface}|${outcome}|${window_}`}
          footer={
            <DataGridPagination
              page={page}
              pageSize={pageSize}
              total={total}
              pending={loading && items.length === 0 && total === 0}
              onPageChange={(next) => void load(Math.max(1, Math.min(next, totalPages)), pageSize)}
              onPageSizeChange={(size) => void load(1, size)}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
            />
          }
        />
      </div>


    </>
  );
}
