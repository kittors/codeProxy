import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Trash2 } from "@code-proxy/ui/icons";
import { configApi, usageApi } from "@code-proxy/api-client";
import type {
  ClearUsageLogsPayload,
  UsageChannelFilterOption,
  UsageLogItem,
  UsageLogsResponse,
} from "@code-proxy/api-client/endpoints/usage";
import {
  cacheRatePercent,
  clearPageSnapshots,
  preparePageSnapshot,
  readCacheRate,
  readPageSnapshot,
} from "@code-proxy/domain";
import {
  Button,
  MaskToggleButton,
  PageHeader,
  useLocalStorage,
  useSensitiveDataMasking,
  useToast,
  type GridFilters,
  RefreshButton,
} from "@code-proxy/ui";
import { ErrorDetailModal, LogContentModal } from "@features/log-content-viewer";
import {
  REQUEST_LOG_GRID_IDS,
  useRequestLogGridPrefs,
  DEFAULT_REQUEST_LOG_PAGE_SIZE,
  EMPTY_REQUEST_LOG_KEY_FACET,
  REQUEST_LOG_FACET_RANK_KEY,
  RequestLogFilterBar,
  RequestLogGrid,
  RequestLogSummary,
  RequestLogsTimeRangeSelector,
  buildChannelFacetOptions,
  buildClientFacetOptions,
  buildKeyFacetOptions,
  buildModelFacetOptions,
  buildRequestLogGridColumns,
  buildStatusFacetOptions,
  guardFilterVisible,
  guardKindsOfFilter,
  isRequestLogFacetRank,
  itemsCarryClientFields,
  rankFacetOptions,
  readRequestLogKeyFacet,
  requestLogQueryFromFilters,
  toRequestLogsRow,
  type GuardFilterValue,
  type RequestLogClientsSupport,
  type RequestLogFacet,
  type RequestLogFacetRank,
  type RequestLogKeyFacet,
  type RequestLogsRow,
  type TimeRange,
} from "@features/request-log-viewer";
import { useCan } from "@app/providers/useCan";
import { ClearDatabaseLogsDialog, DEFAULT_CLEAR_OPTIONS } from "./ClearDatabaseLogsDialog";

const DEFAULT_LOG_STATS: UsageLogsResponse["stats"] = {
  total: 0,
  success_rate: 0,
  total_tokens: 0,
  total_cost: 0,
  cache_rate: 0,
};

const isRequestCancelled = (err: unknown, signal?: AbortSignal) =>
  signal?.aborted || (err instanceof Error && err.message === "Request was cancelled");

type FilterOptions = {
  models: string[];
  channels: string[];
  channel_options: UsageChannelFilterOption[];
  statuses: string[];
  client_names: string[];
  client_name_counts: Record<string, number>;
  totals?: UsageLogsResponse["filters"]["totals"];
};

const EMPTY_FILTER_OPTIONS: FilterOptions = {
  models: [],
  channels: [],
  channel_options: [],
  statuses: ["success", "failed"],
  client_names: [],
  client_name_counts: {},
};

const readFilterOptions = (resp: UsageLogsResponse): FilterOptions => ({
  models: resp.filters?.models ?? [],
  channels: resp.filters?.channels ?? [],
  channel_options: resp.filters?.channel_options ?? [],
  statuses: resp.filters?.statuses ?? ["success", "failed"],
  client_names: resp.filters?.client_names ?? [],
  client_name_counts: resp.filters?.client_name_counts ?? {},
  totals: resp.filters?.totals,
});

const readStats = (resp: UsageLogsResponse): UsageLogsResponse["stats"] => ({
  ...DEFAULT_LOG_STATS,
  ...resp.stats,
});

const supportsClients = (resp: UsageLogsResponse): boolean =>
  resp.capabilities?.requestLogClients === true || itemsCarryClientFields(resp.items ?? []);

// The API client fills every capability, but a response that declares nothing is, by definition,
// from a backend that predates loop protection.
const readGuardFacet = (resp: UsageLogsResponse) => ({
  supported: resp.capabilities?.loopGuard === true,
  kinds: resp.filters?.guard_kinds ?? [],
});

const DEFAULT_TIME_RANGE: TimeRange = 7;
/** 只存刚打开时的默认视图（近 7 天、第一页、不筛选）：再进来时页面总是从它开始。 */
const DEFAULT_VIEW_SNAPSHOT = "request-logs";

/**
 * 请求日志（计划 104）：标题与汇总、独立的筛选区、铺满剩余高度的 DataGrid（表头吸顶、时间与状态
 * 冻结、行展开看完整详情、分页固定在框底）。服务端分页、按时间倒序；筛选状态只有一份 GridFilters，
 * 分面按钮、表头筛选、芯片都改它，发请求时换成查询参数。
 */
export function RequestLogsPage() {
  const { t } = useTranslation();
  const can = useCan();
  const canClear = can("request_logs.delete");
  // 错误详情也是从正文里读的，和输入、输出同一个权限。
  const canReadContent = can("request_logs.content.read");
  const { notify } = useToast();
  const [masked, setMasked] = useSensitiveDataMasking();

  const [content, setContent] = useState<{
    open: boolean;
    logId: number | null;
    model: string;
    tab: "input" | "output";
  }>({ open: false, logId: null, model: "", tab: "input" });
  const [errorModal, setErrorModal] = useState<{ open: boolean; logId: number | null; model: string }>(
    { open: false, logId: null, model: "" },
  );
  const [requestBodyStorageEnabled, setRequestBodyStorageEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void configApi
      .getRequestLogBodyStorage()
      .then((enabled) => {
        if (!cancelled) setRequestBodyStorageEnabled(enabled);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const openContent = useCallback((row: RequestLogsRow, tab: "input" | "output") => {
    setContent({ open: true, logId: Number(row.id), model: row.displayModel || row.model, tab });
  }, []);
  const openError = useCallback((row: RequestLogsRow) => {
    setErrorModal({ open: true, logId: Number(row.id), model: row.displayModel || row.model });
  }, []);

  // 上次打开时的第一页：先画出来，新的一页照常去取（loading 仍为 true，表格只显示正在刷新）。
  const [initial] = useState(() => readPageSnapshot<UsageLogsResponse>(DEFAULT_VIEW_SNAPSHOT));
  const [rawItems, setRawItems] = useState<UsageLogItem[]>(initial?.data.items ?? []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => initial?.savedAt ?? Date.now());
  const [totalCount, setTotalCount] = useState(initial?.data.total ?? 0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_REQUEST_LOG_PAGE_SIZE);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>(() =>
    initial ? readFilterOptions(initial.data) : EMPTY_FILTER_OPTIONS,
  );
  // The key facet, and the vocabulary (key ids or the older secrets) the last response offered it
  // in. The ref lets a request be built in that vocabulary without making every response re-create
  // fetchLogs.
  const [keyFacet, setKeyFacet] = useState<RequestLogKeyFacet>(() =>
    initial ? readRequestLogKeyFacet(initial.data) : EMPTY_REQUEST_LOG_KEY_FACET,
  );
  const keyFacetRef = useRef<RequestLogKeyFacet>(keyFacet);
  const [stats, setStats] = useState<UsageLogsResponse["stats"]>(() =>
    initial ? readStats(initial.data) : DEFAULT_LOG_STATS,
  );
  const [hasResponse, setHasResponse] = useState(initial !== null);
  // Whether the logs endpoint carries the caller fields: null until a response came back.
  const [clientsFromLogs, setClientsFromLogs] = useState<boolean | null>(() =>
    initial ? supportsClients(initial.data) : null,
  );

  const [timeRange, setTimeRange] = useState<TimeRange>(DEFAULT_TIME_RANGE);
  const [filters, setFilters] = useState<GridFilters>({});
  // Loop protection: the choice, and what the last response said about it (whether the backend
  // has it, which kinds the other filters leave).
  const [guardFilter, setGuardFilter] = useState<GuardFilterValue>("all");
  const [guardFacet, setGuardFacet] = useState<{ supported: boolean; kinds: string[] }>(() =>
    initial ? readGuardFacet(initial.data) : { supported: false, kinds: [] },
  );
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);
  const [clearOptions, setClearOptions] = useState<ClearUsageLogsPayload>(DEFAULT_CLEAR_OPTIONS);

  const requestSeqRef = useRef(0);
  const requestAbortRef = useRef<AbortController | null>(null);

  // Agent 列：日志接口的 capabilities 声明了 request-log-clients（或行上带了这几个字段）就是支持。
  // 第一页回来前还不知道，列先占位（列顺序在首次挂载时定下，晚到的列会被排到最后），确认是旧后端才去掉。
  const clients: RequestLogClientsSupport =
    clientsFromLogs === true ? "supported" : clientsFromLogs === false ? "unsupported" : "pending";

  const rows = useMemo<RequestLogsRow[]>(() => rawItems.map((item) => toRequestLogsRow(item)), [rawItems]);

  const [storedRank, setFacetRank] = useLocalStorage<RequestLogFacetRank>(
    REQUEST_LOG_FACET_RANK_KEY,
    "requests",
  );
  const facetRank = isRequestLogFacetRank(storedRank) ? storedRank : "requests";
  const facetOptions = useMemo(() => {
    const { totals } = filterOptions;
    return {
      identity: rankFacetOptions(
        buildKeyFacetOptions(keyFacet, t, masked),
        totals?.api_key_ids,
        facetRank,
      ),
      model: rankFacetOptions(
        buildModelFacetOptions(filterOptions.models),
        totals?.models,
        facetRank,
      ),
      channel: rankFacetOptions(
        buildChannelFacetOptions(
          filterOptions.channel_options.length > 0
            ? filterOptions.channel_options
            : filterOptions.channels.map((value) => ({ value, label: value })),
          masked,
        ),
        totals?.channels,
        facetRank,
      ),
      agent: rankFacetOptions(
        buildClientFacetOptions(filterOptions.client_names, filterOptions.client_name_counts, t),
        totals?.client_names,
        facetRank,
      ),
      status: buildStatusFacetOptions(filterOptions.statuses, t),
    };
  }, [facetRank, filterOptions, keyFacet, masked, t]);

  const columns = useMemo(
    () =>
      buildRequestLogGridColumns(t, {
        identity: "user",
        masked,
        clients,
        now: loadedAt,
        facets: facetOptions,
        onOpenContent: canReadContent ? openContent : undefined,
        onOpenError: canReadContent ? openError : undefined,
      }),
    [canReadContent, clients, facetOptions, loadedAt, masked, openContent, openError, t],
  );
  const { containerRef: responsiveGridRef, prefs: responsivePrefs } = useRequestLogGridPrefs(
    REQUEST_LOG_GRID_IDS.page,
    columns,
  );

  const facets = useMemo<RequestLogFacet[]>(
    () => [
      { columnId: "identity", label: t("request_logs.col_user_key"), options: facetOptions.identity },
      { columnId: "model", label: t("request_logs.col_model"), options: facetOptions.model },
      { columnId: "channel", label: t("request_logs.col_channel"), options: facetOptions.channel },
      ...(clients === "supported"
        ? [{ columnId: "agent" as const, label: t("request_logs.col_agent"), options: facetOptions.agent }]
        : []),
    ],
    [clients, facetOptions, t],
  );

  const clearFilters = useCallback(() => {
    setFilters({});
    setGuardFilter("all");
  }, []);

  const fetchLogs = useCallback(
    async (page: number, size: number) => {
      requestAbortRef.current?.abort();
      const controller = new AbortController();
      requestAbortRef.current = controller;
      const seq = ++requestSeqRef.current;
      setLoading(true);
      const isDefaultView =
        page === 1 &&
        size === DEFAULT_REQUEST_LOG_PAGE_SIZE &&
        timeRange === DEFAULT_TIME_RANGE &&
        guardFilter === "all" &&
        Object.keys(filters).length === 0;
      const saveSnapshot = preparePageSnapshot<UsageLogsResponse>(DEFAULT_VIEW_SNAPSHOT);

      try {
        const resp: UsageLogsResponse = await usageApi.getUsageLogs(
          {
            page,
            size,
            days: timeRange,
            ...requestLogQueryFromFilters(filters, keyFacetRef.current, clients === "supported"),
            guard_kinds: guardKindsOfFilter(guardFilter),
          },
          { signal: controller.signal },
        );

        if (seq !== requestSeqRef.current || controller.signal.aborted) return;

        if (isDefaultView) saveSnapshot(resp);
        setRawItems(resp.items ?? []);
        setTotalCount(resp.total ?? 0);
        setCurrentPage(page);
        setLoadError(null);
        setLoadedAt(Date.now());
        setHasResponse(true);
        const facet = readRequestLogKeyFacet(resp);
        if (facet.byId !== keyFacetRef.current.byId && filters.identity) {
          // The backend changed vocabulary under an open page (upgraded, or rolled back): the
          // selection names keys the new facet does not know.
          setFilters((prev) => {
            const next = { ...prev };
            delete next.identity;
            return next;
          });
        }
        keyFacetRef.current = facet;
        setKeyFacet(facet);
        const clientsSupported = supportsClients(resp);
        setClientsFromLogs(clientsSupported);
        if (!clientsSupported && filters.agent) {
          setFilters((prev) => {
            const next = { ...prev };
            delete next.agent;
            return next;
          });
        }
        const guard = readGuardFacet(resp);
        setGuardFacet(guard);
        // A backend that lost loop protection under an open page (rolled back) would answer every
        // request to a filter it ignores, which would read as "nothing was stopped".
        if (!guard.supported) setGuardFilter("all");
        setFilterOptions(readFilterOptions(resp));
        setStats(readStats(resp));
      } catch (err) {
        if (seq !== requestSeqRef.current || isRequestCancelled(err, controller.signal)) return;
        setLoadError(err instanceof Error ? err.message : t("request_logs.refresh_failed"));
      } finally {
        if (requestAbortRef.current === controller) requestAbortRef.current = null;
        if (seq === requestSeqRef.current && !controller.signal.aborted) setLoading(false);
      }
    },
    [clients, filters, guardFilter, t, timeRange],
  );

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      requestAbortRef.current?.abort();
    };
  }, []);

  // Fetch page 1 when the range or a filter changes.
  useEffect(() => {
    void fetchLogs(1, pageSize);
  }, [timeRange, filters, guardFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClearDatabaseLogs = useCallback(async () => {
    setClearingLogs(true);
    try {
      const result = await usageApi.clearUsageLogs(clearOptions);
      // 刚清掉的日志和用量不能在别的页面上又闪出来。
      clearPageSnapshots();
      await fetchLogs(1, pageSize);
      notify({
        type: "success",
        message: clearOptions.clear_request_records
          ? t("request_logs.clear_database_logs_success_records", { count: result.deleted_logs })
          : t("request_logs.clear_database_logs_success_content"),
      });
      setConfirmClearOpen(false);
    } catch (err) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("request_logs.clear_database_logs_failed"),
      });
    } finally {
      setClearingLogs(false);
    }
  }, [clearOptions, fetchLogs, notify, pageSize, t]);

  const statsPending = !hasResponse;
  const cacheView = readCacheRate(stats);
  const guardVisible = guardFilterVisible(guardFacet.supported, guardFacet.kinds, guardFilter);

  return (
    <section data-page-fill="always" className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title={t("shell.nav_request_logs")}
        description={
          <RequestLogSummary
            pending={statsPending}
            stats={{
              total: stats.total,
              successRate: stats.success_rate,
              totalTokens: stats.total_tokens,
              totalCost: stats.total_cost,
              cache: {
                percent: cacheRatePercent(cacheView, stats.total > 0),
                label: t(
                  cacheView.kind === "hit_rate" ? "request_logs.cache_hit_rate" : "request_logs.cache_rate",
                ),
                hint: t(
                  cacheView.kind === "hit_rate"
                    ? "request_logs.summary_cache_hit_hint"
                    : "request_logs.summary_cache_share_hint",
                ),
              },
            }}
          />
        }
        actions={
          <>
            <RequestLogsTimeRangeSelector value={timeRange} onChange={setTimeRange} />
            <MaskToggleButton
              size="md"
              variant="ghost"
              masked={masked}
              onToggle={() => setMasked((prev) => !prev)}
            />
            {canClear ? (
              <Button
                variant="ghost-danger"
                size="md"
                onClick={() => {
                  setClearOptions(DEFAULT_CLEAR_OPTIONS);
                  setConfirmClearOpen(true);
                }}
                disabled={loading || clearingLogs}
                aria-label={t("request_logs.clear_database_logs")}
                title={t("request_logs.clear_database_logs")}
              >
                <Trash2 size={16} aria-hidden="true" />
              </Button>
            ) : null}
            <RefreshButton
              // 刷新回到第一页：日志按时间倒序，新请求都在第一页。
              onClick={() => void fetchLogs(1, pageSize)}
              busy={loading}
            />
          </>
        }
      />

      <div ref={responsiveGridRef} className="flex min-h-0 flex-1 flex-col gap-3">
      <RequestLogFilterBar
        columns={columns}
        filters={filters}
        onFiltersChange={setFilters}
        facets={facets}
        prefs={responsivePrefs}
        onClear={clearFilters}
        rank={filterOptions.totals && { value: facetRank, onChange: setFacetRank }}
        guard={
          guardVisible
            ? { value: guardFilter, kinds: guardFacet.kinds, onChange: setGuardFilter }
            : undefined
        }
      />

      {/*
        表格区域 — flex-1 占满标题、筛选之外剩下的高度，表格 fill 铺满它：加载、空、行少、行多都是
        同一个框，分页和横向滚动条不随行数移动，数据回来时也不跳。不写 min-h 保底：页面高度被窗口
        钉死，窗口一矮，保底高度只会把表格和分页挤出页面之外。
      */}
      <div className="flex min-h-0 flex-1 flex-col">
        <RequestLogGrid
          id={REQUEST_LOG_GRID_IDS.page}
          label={t("request_logs.table_caption")}
          columns={columns}
          rows={rows}
          loading={loading}
          error={loadError}
          onRetry={() => void fetchLogs(currentPage, pageSize)}
          filters={filters}
          onFiltersChange={setFilters}
          extraFilterLabels={
            guardFilter !== "all"
              ? [`${t("request_logs.guard_filter_label")}：${t(`request_logs.guard_filter_${guardFilter}`)}`]
              : []
          }
          onClearFilters={clearFilters}
          prefs={responsivePrefs}
          masked={masked}
          onOpenContent={canReadContent ? openContent : undefined}
          onOpenError={canReadContent ? openError : undefined}
          page={currentPage}
          pageSize={pageSize}
          total={totalCount}
          pending={statsPending}
          onPageChange={(page) => void fetchLogs(page, pageSize)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            void fetchLogs(1, size);
          }}
          resetScrollKey={`${currentPage}|${pageSize}|${timeRange}|${JSON.stringify(filters)}|${guardFilter}`}
        />
      </div>
      </div>

      <LogContentModal
        open={content.open}
        logId={content.logId}
        displayModel={content.model}
        initialTab={content.tab}
        onClose={() => setContent((prev) => ({ ...prev, open: false }))}
        showRequestDetails
        showBodyContent={requestBodyStorageEnabled}
      />
      <ErrorDetailModal
        open={errorModal.open}
        logId={errorModal.logId}
        model={errorModal.model}
        onClose={() => setErrorModal((prev) => ({ ...prev, open: false }))}
      />
      <ClearDatabaseLogsDialog
        open={confirmClearOpen}
        options={clearOptions}
        busy={clearingLogs}
        onOptionsChange={setClearOptions}
        onConfirm={() => void handleClearDatabaseLogs()}
        onClose={() => {
          if (!clearingLogs) setConfirmClearOpen(false);
        }}
      />
    </section>
  );
}
