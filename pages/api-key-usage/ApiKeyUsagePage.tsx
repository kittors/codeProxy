import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChevronDown, Gauge, KeyRound, LogOut, Wallet } from "@code-proxy/ui/icons";
import { apiKeyBillingApi, type APIKeyBillingOverview } from "@code-proxy/api-client";
import { Button, Callout, DropdownMenu, SkeletonSection } from "@code-proxy/ui";
import type { TimeRange } from "@features/monitor-widgets/monitor-constants";
import {
  DeskDock,
  DeskNav,
  DeskTop,
  QuotaChip,
  QuotaTank,
  RangeSwitch,
  RequestLedger,
  ServiceNotice,
  ServicePanel,
  SpendSection,
  buildQuotaReadings,
  describeExpiry,
  localDateKey,
  localizeLookupError,
  overallState,
  recentDailySpend,
  useDeskSkin,
  useIsPhone,
  useOutOfView,
  useServiceStatus,
  type DeskNavItem,
} from "@features/portal-desk";
import {
  fetchPublicChartData,
  fetchPublicLogs,
  fetchPublicUsageSummary,
} from "@features/portal-desk/data/publicUsageApi";
import { toLogRow } from "@features/portal-desk/data/toLogRow";
import type {
  ChartDataResponse,
  PublicLogItem,
  PublicQuotaScope,
  PublicUsageLimits,
} from "@features/portal-desk/data/types";
import { usePublicLogFilters } from "@features/portal-desk/data/usePublicLogFilters";
import { ApiKeyUsageKeyModal } from "./ApiKeyUsageKeyModal";
import { KeyEntry } from "./KeyEntry";

const KeyBillingPanel = lazy(() =>
  import("@features/portal-billing").then((m) => ({ default: m.KeyBillingPanel })),
);

const DEFAULT_PAGE_SIZE = 20;
// ponytail: plain localStorage key; no multi-account until users ask
const LAST_API_KEY_STORAGE_KEY = "apiKeyUsage.lastApiKey.v1";

type UsageTab = "usage" | "billing";

type StoredUsageKey = {
  apiKey: string;
  name?: string;
};

const readLookupKeyFromUrl = (): string => {
  try {
    const url = new URL(window.location.href);
    return (url.searchParams.get("api_key") || url.searchParams.get("key") || "").trim();
  } catch {
    return "";
  }
};

const readStoredUsageKey = (): StoredUsageKey | null => {
  try {
    const raw = window.localStorage.getItem(LAST_API_KEY_STORAGE_KEY);
    if (!raw) return null;
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw) as Partial<StoredUsageKey>;
      const apiKey = String(parsed.apiKey ?? "").trim();
      if (!apiKey) return null;
      const name = String(parsed.name ?? "").trim();
      return name ? { apiKey, name } : { apiKey };
    }
    const apiKey = raw.trim();
    return apiKey ? { apiKey } : null;
  } catch {
    return null;
  }
};

const writeStoredUsageKey = (value: StoredUsageKey | null): void => {
  try {
    if (!value?.apiKey.trim()) {
      window.localStorage.removeItem(LAST_API_KEY_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      LAST_API_KEY_STORAGE_KEY,
      JSON.stringify({
        apiKey: value.apiKey.trim(),
        ...(value.name?.trim() ? { name: value.name.trim() } : {}),
      }),
    );
  } catch {
    // ignore storage failures
  }
};

export function ApiKeyUsagePage() {
  const { t } = useTranslation();
  useDeskSkin();
  const isPhone = useIsPhone();

  const bootstrap = useMemo(() => {
    const fromUrl = readLookupKeyFromUrl();
    if (fromUrl) return { apiKey: fromUrl } satisfies StoredUsageKey;
    return readStoredUsageKey();
  }, []);

  const [apiKeyInput, setApiKeyInput] = useState(bootstrap?.apiKey ?? "");
  const [queriedKey, setQueriedKey] = useState(bootstrap?.apiKey ?? "");
  const [apiKeyName, setApiKeyName] = useState(bootstrap?.name ?? "");
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<UsageTab>("usage");
  const [timeRange, setTimeRange] = useState<TimeRange>(7);

  const [rawItems, setRawItems] = useState<PublicLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [stats, setStats] = useState({
    total: 0,
    success_rate: 0,
    total_tokens: 0,
    total_cost: 0,
  });
  const logFilters = usePublicLogFilters();

  const abortControllerRef = useRef<AbortController | null>(null);
  const fetchIdRef = useRef(0);
  const paginationInFlightRef = useRef(false);
  const restoredLookupFetchedRef = useRef(false);

  const [quotaLimits, setQuotaLimits] = useState<PublicUsageLimits | null>(null);
  const [quotaScopes, setQuotaScopes] = useState<PublicQuotaScope[]>([]);
  const [quotaReady, setQuotaReady] = useState(false);
  // 后端对不存在的 Key 也回 200 加空数据，只有汇总里的 found 说得出它在不在（停用的也是 false）。
  const [keyFound, setKeyFound] = useState<boolean | null>(null);
  // 已经进到结果页。从输入页提交时要等查到了才进去，别先闪一下空页面再退回来。
  const [entered, setEntered] = useState(Boolean(bootstrap?.apiKey));
  const [billingOverview, setBillingOverview] = useState<APIKeyBillingOverview | null>(null);
  const [chartData, setChartData] = useState<ChartDataResponse | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const chartAbortControllerRef = useRef<AbortController | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const summaryAbortControllerRef = useRef<AbortController | null>(null);
  const summaryFetchIdRef = useRef(0);
  const billingFetchIdRef = useRef(0);

  const resetResults = useCallback(() => {
    abortControllerRef.current?.abort();
    summaryAbortControllerRef.current?.abort();
    chartAbortControllerRef.current?.abort();
    fetchIdRef.current += 1;
    summaryFetchIdRef.current += 1;
    billingFetchIdRef.current += 1;
    paginationInFlightRef.current = false;
    setLoading(false);
    setError(null);
    setRawItems([]);
    setTotalCount(0);
    setCurrentPage(1);
    setLastUpdatedAt(null);
    setStats({ total: 0, success_rate: 0, total_tokens: 0, total_cost: 0 });
    logFilters.reset();
    setApiKeyName("");
    setQuotaLimits(null);
    setQuotaScopes([]);
    setQuotaReady(false);
    setKeyFound(null);
    setBillingOverview(null);
    setChartData(null);
    setChartLoading(false);
  }, [logFilters.reset]);

  const fetchBillingOverview = useCallback(async (apiKey: string) => {
    const trimmed = apiKey.trim();
    if (!trimmed) return;
    const myId = ++billingFetchIdRef.current;
    try {
      const ov = await apiKeyBillingApi.overview(trimmed);
      if (myId !== billingFetchIdRef.current) return;
      setBillingOverview(ov);
    } catch {
      // Older backends without key-scoped billing return 404; degrade silently.
      if (myId !== billingFetchIdRef.current) return;
      setBillingOverview(null);
    }
  }, []);

  const fetchQuotaLimits = useCallback(async (apiKey: string) => {
    const trimmed = apiKey.trim();
    if (!trimmed) return;
    summaryAbortControllerRef.current?.abort();
    const controller = new AbortController();
    summaryAbortControllerRef.current = controller;
    const myFetchId = ++summaryFetchIdRef.current;
    try {
      const summary = await fetchPublicUsageSummary({
        apiKey: trimmed,
        signal: controller.signal,
      });
      if (myFetchId !== summaryFetchIdRef.current || controller.signal.aborted) return;
      setQuotaLimits(summary.limits ?? null);
      setQuotaScopes(summary["quota-scopes"] ?? []);
      setKeyFound(summary.found !== false);
    } catch {
      if (myFetchId !== summaryFetchIdRef.current || controller.signal.aborted) return;
      setQuotaLimits(null);
      setQuotaScopes([]);
    } finally {
      if (summaryAbortControllerRef.current === controller && !controller.signal.aborted) {
        summaryAbortControllerRef.current = null;
        setQuotaReady(true);
      }
    }
  }, []);

  const fetchChart = useCallback(async (apiKey: string, days: number) => {
    const trimmed = apiKey.trim();
    if (!trimmed) return;
    chartAbortControllerRef.current?.abort();
    const controller = new AbortController();
    chartAbortControllerRef.current = controller;
    setChartLoading(true);
    try {
      const data = await fetchPublicChartData({ apiKey: trimmed, days, signal: controller.signal });
      if (!controller.signal.aborted) setChartData(data);
    } catch {
      // 图表读不到时保留上一份；Key 本身有没有问题由请求明细那条请求说明。
    } finally {
      if (!controller.signal.aborted) setChartLoading(false);
    }
  }, []);

  const fetchLogs = useCallback(
    async (apiKey: string, page: number, size?: number) => {
      const trimmed = apiKey.trim();
      if (!trimmed || paginationInFlightRef.current) return;
      paginationInFlightRef.current = true;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const myFetchId = ++fetchIdRef.current;

      setLoading(true);
      setError(null);

      try {
        const resp = await fetchPublicLogs({
          apiKey: trimmed,
          page,
          size: size ?? pageSize,
          days: timeRange,
          models: logFilters.query.models,
          statuses: logFilters.query.statuses,
          clientNames: logFilters.query.clientNames,
          signal: controller.signal,
        });
        if (myFetchId !== fetchIdRef.current) return;

        const nextName = resp.api_key_name?.trim() ?? "";
        setRawItems(resp.items ?? []);
        setTotalCount(resp.total ?? 0);
        setCurrentPage(page);
        setStats(
          resp.stats ?? {
            total: 0,
            success_rate: 0,
            total_tokens: 0,
            total_cost: 0,
          },
        );
        logFilters.readResponse(resp);
        setLastUpdatedAt(Date.now());
        setApiKeyName(nextName);
        writeStoredUsageKey({ apiKey: trimmed, ...(nextName ? { name: nextName } : {}) });
        setKeyModalOpen(false);
        void fetchQuotaLimits(trimmed);
        void fetchBillingOverview(trimmed);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (myFetchId !== fetchIdRef.current) return;
        setError(localizeLookupError(t, err, "apikey_lookup.query_failed"));
        setRawItems([]);
        setTotalCount(0);
        setStats({ total: 0, success_rate: 0, total_tokens: 0, total_cost: 0 });
        setQuotaLimits(null);
        setQuotaScopes([]);
      } finally {
        paginationInFlightRef.current = false;
        if (myFetchId === fetchIdRef.current) setLoading(false);
      }
    },
    [fetchBillingOverview, fetchQuotaLimits, logFilters.query, logFilters.readResponse, pageSize, t, timeRange],
  );

  const rows = useMemo(() => rawItems.map((item) => toLogRow(item)), [rawItems]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handlePageChange = useCallback(
    (page: number) => {
      if (!queriedKey) return;
      fetchLogs(queriedKey, Math.max(1, Math.min(page, totalPages)));
    },
    [fetchLogs, queriedKey, totalPages],
  );

  const handlePageSizeChange = useCallback(
    (newSize: number) => {
      setPageSize(newSize);
      if (queriedKey) fetchLogs(queriedKey, 1, newSize);
    },
    [fetchLogs, queriedKey],
  );

  const handleSubmit = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      const next = apiKeyInput.trim();
      if (!next) return;
      setQueriedKey(next);
      // Drop previous key label immediately so a stale localStorage/account name cannot flash.
      setApiKeyName("");
      setActiveTab("usage");
      logFilters.reset();
      writeStoredUsageKey({ apiKey: next });
      setQuotaReady(false);
      setKeyFound(null);
      setChartData(null);
      fetchLogs(next, 1);
      void fetchChart(next, timeRange);
    },
    [apiKeyInput, fetchChart, fetchLogs, logFilters.reset, timeRange],
  );

  const handleLogout = useCallback(() => {
    writeStoredUsageKey(null);
    setQueriedKey("");
    setApiKeyInput("");
    resetResults();
    setEntered(false);
    setKeyModalOpen(false);
  }, [resetResults]);

  const handleRefresh = useCallback(() => {
    if (!queriedKey) return;
    void fetchQuotaLimits(queriedKey);
    void fetchChart(queriedKey, timeRange);
    fetchLogs(queriedKey, 1);
  }, [fetchChart, fetchLogs, fetchQuotaLimits, queriedKey, timeRange]);

  // 首次加载由下面恢复上次的 Key 或提交表单触发，这里只管换时间范围、换筛选。
  const settledRef = useRef(false);
  useEffect(() => {
    if (queriedKey && settledRef.current) fetchLogs(queriedKey, 1);
  }, [timeRange, logFilters.filters]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (queriedKey && settledRef.current) void fetchChart(queriedKey, timeRange);
    settledRef.current = true;
  }, [timeRange]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!bootstrap?.apiKey || restoredLookupFetchedRef.current) return;
    restoredLookupFetchedRef.current = true;
    void fetchQuotaLimits(bootstrap.apiKey);
    void fetchBillingOverview(bootstrap.apiKey);
    void fetchChart(bootstrap.apiKey, timeRange);
    fetchLogs(bootstrap.apiKey, 1);
  }, [bootstrap, fetchBillingOverview, fetchChart, fetchLogs, fetchQuotaLimits, timeRange]);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has("api_key")) {
        url.searchParams.delete("api_key");
        changed = true;
      }
      if (url.searchParams.has("key")) {
        url.searchParams.delete("key");
        changed = true;
      }
      if (changed) window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore
    }
  }, []);

  const showBillingTab = Boolean(
    billingOverview && (billingOverview.enabled || billingOverview.has_billing_info),
  );
  const now = lastUpdatedAt ?? Date.now();
  const expiry = describeExpiry(billingOverview?.target?.expires_at, now, t);
  const readings = useMemo(() => buildQuotaReadings(quotaLimits, quotaScopes, now), [quotaLimits, quotaScopes, now]);
  const spend = useMemo(() => {
    const today = localDateKey(new Date(now));
    return {
      today: chartData ? (chartData.heatmap_series?.find((point) => point.date === today)?.cost ?? 0) : null,
      recentDaily: recentDailySpend(chartData?.heatmap_series, now),
    };
  }, [chartData, now]);
  const status = useServiceStatus(queriedKey && lastUpdatedAt !== null ? { apiKey: queriedKey, portal: false } : null);
  const deckOutOfView = useOutOfView(deckRef, `${activeTab}|${queriedKey}`);

  // 一次都没查成功过（Key 无效、网络不通）就留在输入页，把原因说在那里；别进到一个空的结果页。
  const settled = Boolean(queriedKey) && lastUpdatedAt !== null && quotaReady;
  const failed = Boolean(error) && lastUpdatedAt === null;
  const missing =
    settled && !loading && keyFound === false && stats.total === 0 && Object.keys(logFilters.filters).length === 0;
  useEffect(() => {
    if (missing) writeStoredUsageKey(null);
    if (missing || failed) setEntered(false);
    else if (settled) setEntered(true);
  }, [failed, missing, settled]);
  const hasResult = Boolean(queriedKey) && entered;

  const displayName = apiKeyName || (queriedKey ? t("apikey_lookup.unnamed_key") : "");
  const nav: DeskNavItem<UsageTab>[] = [
    { id: "usage", label: t("portal_desk.nav.usage"), icon: Gauge },
    { id: "billing", label: t("apikey_lookup.billing_tab"), icon: Wallet },
  ];
  const navProps = { label: t("apikey_usage.title"), items: nav, active: activeTab, onChange: setActiveTab };
  const showNav = hasResult && showBillingTab;

  return (
    <div className="dk-page" data-dock={showNav && isPhone ? "" : undefined}>
      <DeskTop
        title={t("apikey_usage.title")}
        testId="apikey-usage-header"
        compact={hasResult}
        center={showNav && !isPhone ? <DeskNav {...navProps} /> : null}
      >
        {hasResult ? (
          <>
            <QuotaChip
              readings={readings}
              visible={deckOutOfView}
              onClick={() => {
                setActiveTab("usage");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button type="button" aria-label={displayName} data-testid="apikey-usage-key-menu" className="dk-who">
                  <span>{displayName}</span>
                  <ChevronDown size={14} />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={8} className="min-w-44">
                  <DropdownMenu.Item
                    data-testid="apikey-usage-switch-key"
                    onSelect={() => {
                      setApiKeyInput("");
                      setKeyModalOpen(true);
                    }}
                  >
                    <KeyRound size={16} />
                    {t("apikey_usage.switch_key")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item data-testid="apikey-usage-logout" onSelect={handleLogout}>
                    <LogOut size={16} />
                    {t("apikey_usage.logout")}
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </>
        ) : (
          <Link to="/apikey-lookup" className="dk-who">
            <span>{t("portal_desk.to_portal")}</span>
          </Link>
        )}
      </DeskTop>

      {!hasResult ? (
        <main className="dk-wrap dk-main">
          <KeyEntry
            value={apiKeyInput}
            error={error ?? (missing ? t("portal_desk.entry.key_not_found") : null)}
            loading={loading || (Boolean(queriedKey) && !settled && !failed)}
            onChange={(value) => {
              setApiKeyInput(value);
              if (queriedKey) {
                setQueriedKey("");
                resetResults();
              }
            }}
            onSubmit={handleSubmit}
          />
        </main>
      ) : (
        <main className="dk-wrap dk-main">
          <div className="dk-notices">
          {error ? (
            <Callout tone="danger" role="alert">
              {error}
            </Callout>
          ) : null}
          {keyFound === false ? (
            <Callout tone="warning">
              {t("portal_desk.key_disabled")}
            </Callout>
          ) : null}
          <ServiceNotice status={status} />
          </div>

          {activeTab === "usage" ? (
            <>
              <div className="dk-hero" data-solo={status?.enabled ? undefined : ""}>
                <div ref={deckRef}>
                  <QuotaTank
                    readings={readings}
                    spend={spend}
                    service={keyFound === false ? "down" : overallState(status)}
                    loading={!quotaReady}
                    refreshing={loading || chartLoading}
                    onRefresh={handleRefresh}
                    expiry={expiry}
                    now={now}
                    expiryAction={
                      showBillingTab ? (
                        <Button
                          size="sm"
                          variant={expiry?.expired || expiry?.soon ? "primary" : "secondary"}
                          data-testid="apikey-usage-renew"
                          onClick={() => setActiveTab("billing")}
                        >
                          {t("billing.view_plans_and_renew")}
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
                {status?.enabled ? <ServicePanel status={status} /> : null}
              </div>
              <SpendSection
                data={chartData}
                loading={chartLoading || (loading && !chartData)}
                days={timeRange}
                rangeControl={<RangeSwitch value={timeRange} onChange={setTimeRange} />}
                showKeys={false}
                showYear={false}
                now={now}
              />
              <RequestLedger
                title={t("portal_desk.ledger_title")}
                logFilters={logFilters}
                identity="none"
                stats={stats}
                lastUpdatedAt={lastUpdatedAt}
                loading={loading}
                rows={rows}
                page={currentPage}
                pageSize={pageSize}
                total={totalCount}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
                rangeControl={<RangeSwitch value={timeRange} onChange={setTimeRange} />}
              />
            </>
          ) : null}

          {activeTab === "billing" && showBillingTab ? (
            <Suspense fallback={<SkeletonSection rows={4} label={t("common.loading")} />}>
              <KeyBillingPanel
                apiKey={queriedKey}
                initialOverview={billingOverview}
                onOverviewUpdated={setBillingOverview}
                onOrderFulfilled={() => {
                  void fetchBillingOverview(queriedKey);
                  void fetchQuotaLimits(queriedKey);
                }}
              />
            </Suspense>
          ) : null}
        </main>
      )}

      {showNav && isPhone ? <DeskDock {...navProps} /> : null}

      <ApiKeyUsageKeyModal
        t={t}
        open={keyModalOpen}
        value={apiKeyInput}
        error={keyModalOpen ? error : null}
        loading={loading}
        onChange={(value) => {
          setApiKeyInput(value);
          setError(null);
        }}
        onSubmit={handleSubmit}
        onClose={() => setKeyModalOpen(false)}
      />
    </div>
  );
}
