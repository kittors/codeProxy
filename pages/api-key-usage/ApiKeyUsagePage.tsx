import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, Gauge, Layers, Wallet } from "@code-proxy/ui/icons";
import { apiKeyBillingApi, type APIKeyBillingOverview } from "@code-proxy/api-client";
import { Button, Callout, SkeletonSection } from "@code-proxy/ui";
import type { TimeRange } from "@features/monitor-widgets/monitor-constants";
import {
  DeskDock,
  DeskMain,
  DeskNav,
  DeskTop,
  FiguresCard,
  QuotaChip,
  QuotaTank,
  RangeSwitch,
  RequestLedger,
  ServiceNotice,
  PeriodPanel,
  ResetPanel,
  ServicePanel,
  SpendSection,
  buildQuotaReadings,
  describeExpiry,
  localizeLookupError,
  overallState,
  readKeyFromUrl,
  todaySpend,
  useDeskSkin,
  useDeckInView,
  useIsPhone,
  useQuietRefresh,
  useScrubKeyFromUrl,
  usePublicPanels,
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
  PublicUsageSummaryResponse,
} from "@features/portal-desk/data/types";
import { usePublicLogFilters } from "@features/portal-desk/data/usePublicLogFilters";
import { keepTenant, PORTAL_PATH } from "@features/portal-links";
import { PortalModels, usePublicModels } from "@features/portal-models";
import { ApiKeyUsageKeyModal } from "./ApiKeyUsageKeyModal";
import { KeyEntry } from "./KeyEntry";
import { KeyMenu } from "./KeyMenu";

const KeyBillingPanel = lazy(() =>
  import("@features/portal-billing").then((m) => ({ default: m.KeyBillingPanel })),
);

const TutorialTab = lazy(() => import("@features/tutorials").then((m) => ({ default: m.TutorialTab })));

const DEFAULT_PAGE_SIZE = 20;
const NO_STATS = { total: 0, success_rate: 0, total_tokens: 0, total_cost: 0 };
// ponytail: plain localStorage key; no multi-account until users ask
const LAST_API_KEY_STORAGE_KEY = "apiKeyUsage.lastApiKey.v1";

type UsageTab = "usage" | "models" | "guide" | "billing";

type StoredUsageKey = {
  apiKey: string;
  name?: string;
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
  const { t, i18n } = useTranslation();
  const { search } = useLocation();
  useDeskSkin();
  const isPhone = useIsPhone();

  const bootstrap = useMemo(() => {
    const fromUrl = readKeyFromUrl("api_key", "key");
    if (fromUrl) return { apiKey: fromUrl } satisfies StoredUsageKey;
    return readStoredUsageKey();
  }, []);

  const [apiKeyInput, setApiKeyInput] = useState(bootstrap?.apiKey ?? "");
  const [queriedKey, setQueriedKey] = useState(bootstrap?.apiKey ?? "");
  const [apiKeyName, setApiKeyName] = useState(bootstrap?.name ?? "");
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const keyModalOpenRef = useRef(false);
  keyModalOpenRef.current = keyModalOpen;
  const [activeTab, setActiveTab] = useState<UsageTab>("usage");
  const [timeRange, setTimeRange] = useState<TimeRange>(7);

  const [rawItems, setRawItems] = useState<PublicLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [stats, setStats] = useState(NO_STATS);
  const logFilters = usePublicLogFilters();

  const abortControllerRef = useRef<AbortController | null>(null);
  const fetchIdRef = useRef(0);
  const paginationInFlightRef = useRef(false);
  const restoredLookupFetchedRef = useRef(false);

  const [summary, setSummary] = useState<PublicUsageSummaryResponse | null>(null);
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
    setStats(NO_STATS);
    logFilters.reset();
    setApiKeyName("");
    setSummary(null);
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

  // 三个读取都返回读成没有。quiet 是后台更新和下拉刷新：不转圈，读不到就留着上一份，由调用方决定说不说；
  // 被更新的一次读取顶掉的不算失败，那一次会把数据带回来。
  const fetchQuotaLimits = useCallback(async (apiKey: string, quiet = false): Promise<boolean> => {
    const trimmed = apiKey.trim();
    if (!trimmed) return false;
    summaryAbortControllerRef.current?.abort();
    const controller = new AbortController();
    summaryAbortControllerRef.current = controller;
    const myFetchId = ++summaryFetchIdRef.current;
    try {
      const next = await fetchPublicUsageSummary({
        apiKey: trimmed,
        signal: controller.signal,
      });
      if (myFetchId !== summaryFetchIdRef.current || controller.signal.aborted) return true;
      setSummary(next);
      setKeyFound(next.found !== false);
      return true;
    } catch {
      if (myFetchId !== summaryFetchIdRef.current || controller.signal.aborted) return true;
      if (quiet) return false;
      setSummary(null);
      return false;
    } finally {
      if (summaryAbortControllerRef.current === controller && !controller.signal.aborted) {
        summaryAbortControllerRef.current = null;
        setQuotaReady(true);
      }
    }
  }, []);

  const fetchChart = useCallback(async (apiKey: string, days: number, quiet = false): Promise<boolean> => {
    const trimmed = apiKey.trim();
    if (!trimmed) return false;
    chartAbortControllerRef.current?.abort();
    const controller = new AbortController();
    chartAbortControllerRef.current = controller;
    if (!quiet) setChartLoading(true);
    try {
      const data = await fetchPublicChartData({ apiKey: trimmed, days, signal: controller.signal });
      if (!controller.signal.aborted) setChartData(data);
      return true;
    } catch {
      // 图表读不到时保留上一份；Key 本身有没有问题由请求明细那条请求说明。
      return controller.signal.aborted;
    } finally {
      if (!controller.signal.aborted) setChartLoading(false);
    }
  }, []);

  const fetchLogs = useCallback(
    async (apiKey: string, page: number, size?: number, quiet = false): Promise<boolean> => {
      const trimmed = apiKey.trim();
      if (!trimmed || paginationInFlightRef.current) return quiet;
      // 静默更新不占位：正读着时用户翻页、换筛选，直接顶掉它。
      paginationInFlightRef.current = !quiet;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const myFetchId = ++fetchIdRef.current;

      if (!quiet) {
        setLoading(true);
        setError(null);
      }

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
        if (myFetchId !== fetchIdRef.current) return true;

        const nextName = resp.api_key_name?.trim() ?? "";
        setRawItems(resp.items ?? []);
        setTotalCount(resp.total ?? 0);
        setCurrentPage(page);
        setStats(resp.stats ?? NO_STATS);
        logFilters.readResponse(resp);
        setLastUpdatedAt(Date.now());
        setApiKeyName(nextName);
        writeStoredUsageKey({ apiKey: trimmed, ...(nextName ? { name: nextName } : {}) });
        if (quiet) {
          // 用户可能正开着「换一把 Key」在输入，别替他关掉。
          setError((prev) => (keyModalOpenRef.current ? prev : null));
          return true;
        }
        setKeyModalOpen(false);
        void fetchQuotaLimits(trimmed);
        void fetchBillingOverview(trimmed);
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return true;
        if (quiet || myFetchId !== fetchIdRef.current) return false;
        setError(localizeLookupError(t, err, "apikey_lookup.query_failed"));
        setRawItems([]);
        setTotalCount(0);
        setStats(NO_STATS);
        setSummary(null);
        return false;
      } finally {
        if (myFetchId === fetchIdRef.current) {
          paginationInFlightRef.current = false;
          setLoading(false);
        }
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

  useScrubKeyFromUrl();

  const showBillingTab = Boolean(
    billingOverview && (billingOverview.enabled || billingOverview.has_billing_info),
  );
  const now = lastUpdatedAt ?? Date.now();
  const expiry = describeExpiry(billingOverview?.target?.expires_at, now, t, i18n.language);
  const readings = useMemo(() => buildQuotaReadings(summary?.limits, summary?.["quota-scopes"], now), [summary, now]);
  const spend = useMemo(() => todaySpend(summary, chartData, now), [summary, chartData, now]);
  const publicSubject = queriedKey && lastUpdatedAt !== null ? { apiKey: queriedKey, portal: false } : null;
  const { notices, status, resets, periods, readNow } = usePublicPanels(publicSubject);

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
  // 水箱要等查到结果才出现，所以要把它算进去，否则量不到，顶栏那格读数会一直挂着。
  useDeckInView(deckRef, `${activeTab}|${queriedKey}|${hasResult}`);

  // 管理员能把模型那一页关掉；停用的 Key 问不到模型。旧后端没说，照样给看。
  const showModels = summary?.features?.models !== false && keyFound !== false;
  const models = usePublicModels(queriedKey, hasResult && (activeTab === "models" || activeTab === "guide"));
  const modelIds = useMemo(() => models.models.map((model) => model.id), [models.models]);
  const guideSubject = useMemo(() => ({ apiKey: queriedKey, portal: false }), [queriedKey]);
  const guideKey = useMemo(
    () => ({ id: "queried", name: apiKeyName, key: queriedKey }),
    [apiKeyName, queriedKey],
  );
  const available: Record<UsageTab, boolean> = {
    usage: true,
    models: showModels,
    guide: summary?.features?.["setup-guide"] === true && keyFound !== false,
    billing: showBillingTab,
  };
  const lost = hasResult && quotaReady && !available[activeTab];
  useEffect(() => {
    if (lost) setActiveTab("usage");
  }, [lost]);

  const billingRef = useRef<{ refresh: () => Promise<boolean> } | null>(null);
  const readDeck = async () =>
    (await Promise.all([fetchQuotaLimits(queriedKey, true), fetchChart(queriedKey, timeRange, true)])).every(Boolean);
  const readLedger = () => fetchLogs(queriedKey, currentPage, undefined, true);
  // 请求明细自己看时机（见 RequestLedger）：正在读的时候不能把行顶走。
  useQuietRefresh(hasResult && activeTab === "usage" ? readDeck : null, `${queriedKey}|${timeRange}`);
  /** 下拉刷新：把当前标签整页重读一遍。 */
  const pullRefresh = async () => {
    readNow();
    if (activeTab === "billing") return (await billingRef.current?.refresh()) ?? true;
    if (activeTab === "models") return models.refresh({ quiet: true });
    return (await Promise.all([readDeck(), readLedger()])).every(Boolean);
  };

  const displayName = apiKeyName || (queriedKey ? t("apikey_lookup.unnamed_key") : "");
  const pages: DeskNavItem<UsageTab>[] = [
    { id: "usage", label: t("portal_desk.nav.usage"), icon: Gauge },
    { id: "models", label: t("portal_desk.nav.models"), short: t("portal_desk.nav.models_short"), icon: Layers },
    { id: "guide", label: t("portal_desk.nav.guide"), short: t("portal_desk.nav.guide_short"), icon: BookOpen },
    { id: "billing", label: t("apikey_lookup.billing_tab"), icon: Wallet },
  ];
  const nav = pages.filter(({ id }) => available[id]);
  const navProps = { label: t("apikey_usage.title"), items: nav, active: activeTab, onChange: setActiveTab };
  const showNav = hasResult && nav.length > 1;
  const goHome = () => {
    setActiveTab("usage");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="dk-page" data-dock={showNav && isPhone ? "" : undefined}>
      <DeskTop
        title={t("apikey_usage.title")}
        testId="apikey-usage-header"
        compact={hasResult}
        onHome={hasResult ? goHome : undefined}
        center={showNav && !isPhone ? <DeskNav {...navProps} /> : null}
        lead={hasResult ? <QuotaChip readings={readings} onClick={goHome} /> : null}
      >
        {hasResult ? (
          <KeyMenu
            displayName={displayName}
            onSwitchKey={() => {
              setApiKeyInput("");
              setKeyModalOpen(true);
            }}
            onLogout={handleLogout}
          />
        ) : (
          <Link to={keepTenant(PORTAL_PATH, search)} className="dk-who">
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
        <DeskMain onRefresh={pullRefresh}>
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
          <ServiceNotice notices={notices} unreadOnly={activeTab !== "usage"} />
          </div>

          {activeTab === "usage" ? (
            <>
              <div className="dk-hero" data-solo={status?.enabled ? undefined : ""}>
                <div ref={deckRef}>
                  <QuotaTank
                    readings={readings}
                    spend={spend}
                    display={summary?.display}
                    shared={summary?.["quota-left"]?.some((item) => item.shared)}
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
                <FiguresCard summary={summary} loading={!quotaReady} now={now} />
                {status?.enabled ? <ServicePanel status={status} /> : null}
              </div>
              {resets ? <ResetPanel resets={resets} now={now} /> : null}
              {periods ? <PeriodPanel periods={periods} now={now} /> : null}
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
                onQuietRefresh={readLedger}
              />
            </>
          ) : null}

          {activeTab === "models" && showModels ? <PortalModels key={queriedKey} source={models} /> : null}
          {activeTab === "guide" && available.guide ? (
            <Suspense fallback={<SkeletonSection />}>
              <TutorialTab
                subject={guideSubject}
                baseUrl={`${window.location.origin}/v1`}
                keys={[guideKey]}
                current={guideKey}
                models={modelIds}
              />
            </Suspense>
          ) : null}

          {activeTab === "billing" && showBillingTab ? (
            <Suspense fallback={<SkeletonSection rows={4} label={t("common.loading")} />}>
              <KeyBillingPanel
                ref={billingRef}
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
        </DeskMain>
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
