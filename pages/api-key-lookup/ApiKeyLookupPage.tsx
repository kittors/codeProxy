import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  NO_ACCESS_POLICY_CAPABILITIES,
  normalizeEndUser,
  portalApi,
  type AccessPolicyCapabilities,
  type EndUser,
  type EndUserAPIKey,
  type SavedPortalAccount,
} from "@code-proxy/api-client";
import type { LoginFailure } from "@features/login-lock";
import { describeLoginFailure } from "../login/loginErrors";
import { Button, Callout, GitHubRepoLink, Modal, SecretRevealModal, useToast } from "@code-proxy/ui";
import { FileText, Gauge, Key, Layers, ShieldAlert, ShieldCheck, Wallet } from "@code-proxy/ui/icons";
import { PortalAccessFreezes } from "@features/access-freeze";
import type { TimeRange } from "@features/monitor-widgets/monitor-constants";
import {
  DeskDock,
  DeskMain,
  DeskNav,
  DeskTop,
  QuotaChip,
  RangeSwitch,
  RequestLedger,
  ServiceNotice,
  buildQuotaReadings,
  localizeLookupError,
  readKeyFromUrl,
  useDeskSkin,
  useIsPhone,
  useQuietRefresh,
  useScrubKeyFromUrl,
  useQuotaResets,
  useServiceStatus,
  type DeskNavItem,
} from "@features/portal-desk";
import {
  fetchAvailableModels,
  fetchPublicChartData,
  fetchPublicLogs,
  fetchPublicUsageSummary,
  type PublicModelItem,
} from "@features/portal-desk/data/publicUsageApi";
import { toLogRow } from "@features/portal-desk/data/toLogRow";
import type {
  ChartDataResponse,
  PublicLogItem,
  PublicQuotaScope,
  PublicUsageLimits,
} from "@features/portal-desk/data/types";
import { usePublicLogFilters } from "@features/portal-desk/data/usePublicLogFilters";
import { AccountMenu } from "./components/AccountMenu";
import { ManageKeysTabContent } from "./components/ManageKeysTabContent";
import { ModelsTabContent } from "./components/ModelsTabContent";
import { PortalChangePasswordModal } from "./components/PortalChangePasswordModal";
import { PortalDeleteKeyModal } from "./components/PortalDeleteKeyModal";
import { PortalKeyEditor, type PortalKeyEditorState } from "./components/PortalKeyEditor";
import { PortalKeyPeriodQuotaResetModal } from "./components/PortalKeyPeriodQuotaResetModal";
import { PortalLanding } from "./components/PortalLanding";
import { PortalLoginForm } from "./components/PortalLoginForm";
import { PortalRouteTimeline } from "./components/PortalRouteTimeline";
import { PortalSelfServiceTabs } from "./components/PortalSelfServiceTabs";
import { UsageTab } from "./components/UsageTab";
import { NO_PORTAL_GRANTS, portalGrantsOf, portalTabAvailable, publicSubjectOf, type PortalGrants } from "./portalGrants";
import { switchableAccounts } from "./switchableAccounts";
import { isPinnedLookupTab, type ApiKeyLookupTab } from "./tabs";
import "./styles/portal.css";
import {
  clearStoredChartCache,
  readStoredChartCache,
  readStoredModelsCache,
  samePublicModelArray,
  writeStoredChartCache,
  writeStoredModelsCache,
} from "./lookupCache";

const DEFAULT_PAGE_SIZE = 20;
const NO_STATS = { total: 0, success_rate: 0, total_tokens: 0, total_cost: 0 };

type UsageLookupSubject =
  | { mode: "portal"; apiKey: ""; cacheKey: string }
  | { mode: "legacy"; apiKey: string; cacheKey: string };

// ── Page Component ──────────────────────────────────────────────────────────

export function ApiKeyLookupPage() {
  const { t } = useTranslation();
  useDeskSkin();
  const isPhone = useIsPhone();

  const initialLookupKey = useMemo(() => readKeyFromUrl("api_key"), []);
  const [queriedKey, setQueriedKey] = useState(initialLookupKey);
  const [operationalKeyId, setOperationalKeyId] = useState("");
  const [apiKeyName, setApiKeyName] = useState("");
  const [portalUser, setPortalUser] = useState<EndUser | null>(null);
  const [portalKeys, setPortalKeys] = useState<EndUserAPIKey[]>([]);
  const [savedPortalAccounts, setSavedPortalAccounts] = useState<SavedPortalAccount[]>(() =>
    portalApi.listSavedAccounts(),
  );
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<LoginFailure | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current: "", next: "" });
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [secretOnce, setSecretOnce] = useState<string | null>(null);
  const [keyEditor, setKeyEditor] = useState<PortalKeyEditorState>(null);
  const [portalCaps, setPortalCaps] = useState<AccessPolicyCapabilities>(NO_ACCESS_POLICY_CAPABILITIES);
  const [portalGrants, setPortalGrants] = useState<PortalGrants>(NO_PORTAL_GRANTS);
  const [resetSpendingTarget, setResetSpendingTarget] = useState<EndUserAPIKey | null>(null);
  const [deleteKeyTarget, setDeleteKeyTarget] = useState<EndUserAPIKey | null>(null);
  const [portalKeysBusy, setPortalKeysBusy] = useState(false);
  const { notify } = useToast();
  const [portalKeysLoading, setPortalKeysLoading] = useState(false);

  const usageSubject = useMemo<UsageLookupSubject | null>(() => {
    if (portalUser) {
      return { mode: "portal", apiKey: "", cacheKey: `account:${portalUser.id}` };
    }
    const apiKey = queriedKey.trim();
    return apiKey ? { mode: "legacy", apiKey, cacheKey: apiKey } : null;
  }, [portalUser, queriedKey]);
  const usageReady = usageSubject !== null;
  // 添加账号用弹窗；没登录时登录就在落地页上。
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  // ── Tab state ──
  const [activeTab, setActiveTab] = useState<ApiKeyLookupTab>("usage");
  // 敏感词、隐私脱敏标签只给有权限（后端支持）的账号：退出、切换账号或权限被收回后不再停在它上面。
  useEffect(() => {
    if (!portalTabAvailable(activeTab, Boolean(portalUser), portalGrants)) setActiveTab("usage");
  }, [activeTab, portalUser, portalGrants]);

  // ── Logs state (server-side pagination) ──
  const [rawItems, setRawItems] = useState<PublicLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  // ── Chart state ──
  const [chartData, setChartData] = useState<ChartDataResponse | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [quotaLimits, setQuotaLimits] = useState<PublicUsageLimits | null>(null);
  const [quotaScopes, setQuotaScopes] = useState<PublicQuotaScope[]>([]);
  const [quotaReady, setQuotaReady] = useState(false);
  // 额度、节奏、到期都按上次读到数据的时刻算；用渲染时刻的话每次重绘都会变。
  const [readAt, setReadAt] = useState(() => Date.now());
  const chartCacheRef = useRef<Record<string, ChartDataResponse>>({});
  const portalKeySyncIdRef = useRef(0);
  const chartAbortControllerRef = useRef<AbortController | null>(null);
  const chartFetchIdRef = useRef(0);
  const summaryAbortControllerRef = useRef<AbortController | null>(null);
  const summaryFetchIdRef = useRef(0);

  // ── Models state ──
  const [availableModels, setAvailableModels] = useState<PublicModelItem[]>([]);
  const portalModelCatalog = useMemo(() => availableModels.map((model) => ({ value: model.id })), [availableModels]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelsSearchFilter, setModelsSearchFilter] = useState("");
  const modelsCacheRef = useRef<Record<string, PublicModelItem[]>>({});

  // ── Filters ──
  const [timeRange, setTimeRange] = useState<TimeRange>(7);
  const logFilters = usePublicLogFilters();

  // ── Backend stats + filter options ──
  const [stats, setStats] = useState(NO_STATS);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fetchIdRef = useRef(0);
  const paginationInFlightRef = useRef(false);
  const restoredLookupFetchedRef = useRef(false);
  const suppressAccountMenuFocusRestoreRef = useRef(false);

  // ================================================================
  //  Logs fetching (with infinite scroll support)
  // ================================================================

  const fetchLogs = useCallback(
    async (subject: UsageLookupSubject, page: number, size?: number, quiet = false): Promise<boolean> => {
      if (paginationInFlightRef.current) return quiet;
      // 静默更新不占位：正读着时用户翻页、换筛选，直接顶掉它。
      paginationInFlightRef.current = !quiet;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const myFetchId = ++fetchIdRef.current;

      if (!quiet) setLoading(true);
      if (!quiet) setError(null);

      try {
        const resp = await fetchPublicLogs({
          apiKey: subject.apiKey,
          portalAccount: subject.mode === "portal",
          page,
          size: size ?? pageSize,
          days: timeRange,
          ...logFilters.query,
          signal: controller.signal,
        });

        if (myFetchId !== fetchIdRef.current) return true;

        setError(null);
        setRawItems(resp.items ?? []);
        setTotalCount(resp.total ?? 0);
        setCurrentPage(page);
        setStats(resp.stats ?? NO_STATS);
        logFilters.readResponse(resp);
        setLastUpdatedAt(Date.now());
        setApiKeyName(resp.api_key_name?.trim() ?? "");
        return true;
      } catch (err) {
        // 被更新的一次读取顶掉的不算失败：那一次会把数据带回来。
        if (err instanceof DOMException && err.name === "AbortError") return true;
        if (quiet || myFetchId !== fetchIdRef.current) return false;

        const message = localizeLookupError(t, err, "apikey_lookup.query_failed");
        setError(message);
        setRawItems([]);
        setTotalCount(0);
        setStats(NO_STATS);
        return false;
      } finally {
        if (myFetchId === fetchIdRef.current) {
          paginationInFlightRef.current = false;
          setLoading(false);
        }
      }
    },
    [logFilters.query, logFilters.readResponse, pageSize, t, timeRange],
  );

  // ================================================================
  //  Chart data fetching (with caching)
  // ================================================================

  const fetchQuotaLimits = useCallback(async (subject: UsageLookupSubject, quiet = false): Promise<boolean> => {
    summaryAbortControllerRef.current?.abort();
    const controller = new AbortController();
    summaryAbortControllerRef.current = controller;
    const myFetchId = ++summaryFetchIdRef.current;
    try {
      const summary = await fetchPublicUsageSummary({
        apiKey: subject.apiKey,
        portalAccount: subject.mode === "portal",
        signal: controller.signal,
      });
      if (myFetchId !== summaryFetchIdRef.current || controller.signal.aborted) return true;
      setQuotaLimits(summary.limits ?? null);
      setQuotaScopes(summary["quota-scopes"] ?? []);
      return true;
    } catch {
      // 静默更新读不到就留着上一份，别把水箱清空。
      if (myFetchId !== summaryFetchIdRef.current || controller.signal.aborted) return true;
      if (quiet) return false;
      setQuotaLimits(null);
      setQuotaScopes([]);
      return false;
    } finally {
      if (summaryAbortControllerRef.current === controller && !controller.signal.aborted) {
        summaryAbortControllerRef.current = null;
        setReadAt(Date.now());
        setQuotaReady(true);
      }
    }
  }, []);

  const fetchChartDataFn = useCallback(
    async (
      subject: UsageLookupSubject,
      days: number,
      options?: { force?: boolean; quiet?: boolean },
    ): Promise<boolean> => {
      const quiet = options?.quiet ?? false;
      if (quiet && chartAbortControllerRef.current) return true;
      const cacheKey = `${subject.cacheKey}|${days}`;
      const cached = options?.force
        ? null
        : chartCacheRef.current[cacheKey] || readStoredChartCache(cacheKey);
      if (cached) {
        chartCacheRef.current[cacheKey] = cached;
        const cachedName = cached.api_key_name?.trim() ?? "";
        if (cachedName) setApiKeyName(cachedName);
        setChartData(cached);
      }

      chartAbortControllerRef.current?.abort();
      const controller = new AbortController();
      chartAbortControllerRef.current = controller;
      const myFetchId = ++chartFetchIdRef.current;

      if (!quiet) setChartLoading(true);
      if (!quiet) setError(null);
      const quota = fetchQuotaLimits(subject, quiet);
      try {
        const data = await fetchPublicChartData({
          apiKey: subject.apiKey,
          portalAccount: subject.mode === "portal",
          days,
          signal: controller.signal,
        });
        if (myFetchId !== chartFetchIdRef.current || controller.signal.aborted) return true;

        chartCacheRef.current[cacheKey] = data;
        writeStoredChartCache(cacheKey, data);
        const nextName = data.api_key_name?.trim() ?? "";
        if (nextName) setApiKeyName(nextName);
        setChartData(data);
        setError(null);
        return quota;
      } catch (err) {
        if (controller.signal.aborted || myFetchId !== chartFetchIdRef.current) return true;
        if (!cached && !quiet) {
          setError(localizeLookupError(t, err, "apikey_lookup.query_failed"));
        }
        return false;
      } finally {
        if (chartAbortControllerRef.current === controller) {
          chartAbortControllerRef.current = null;
        }
        if (myFetchId === chartFetchIdRef.current && !controller.signal.aborted) {
          setChartLoading(false);
        }
      }
    },
    [fetchQuotaLimits, t],
  );

  // ================================================================
  //  Derived rows for VirtualTable
  // ================================================================

  const rows = useMemo(() => rawItems.map((item) => toLogRow(item)), [rawItems]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handlePageChange = useCallback(
    (page: number) => {
      if (!usageSubject) return;
      const clamped = Math.max(1, Math.min(page, totalPages));
      fetchLogs(usageSubject, clamped);
    },
    [fetchLogs, totalPages, usageSubject],
  );

  const handlePageSizeChange = useCallback(
    (newSize: number) => {
      setPageSize(newSize);
      if (usageSubject) fetchLogs(usageSubject, 1, newSize);
    },
    [fetchLogs, usageSubject],
  );

  // ================================================================
  //  Effects
  // ================================================================

  // Refetch page 1 when filters change for the current account / legacy key subject.
  useEffect(() => {
    if (usageSubject && activeTab === "logs") {
      fetchLogs(usageSubject, 1);
    }
  }, [timeRange, logFilters.filters]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Models fetching ──
  const fetchModelsFn = useCallback(
    async (key: string, options?: { force?: boolean; quiet?: boolean }): Promise<boolean> => {
      const trimmedKey = key.trim();
      if (!trimmedKey) return false;

      const cached = options?.force
        ? null
        : modelsCacheRef.current[trimmedKey] || readStoredModelsCache(trimmedKey);
      if (cached) {
        modelsCacheRef.current[trimmedKey] = cached;
        setAvailableModels((prev) => (samePublicModelArray(prev, cached) ? prev : cached));
      }

      setModelsLoading(true);
      setModelsError(null);
      try {
        const models = await fetchAvailableModels(trimmedKey);
        modelsCacheRef.current[trimmedKey] = models;
        writeStoredModelsCache(trimmedKey, models);
        setAvailableModels((prev) => (samePublicModelArray(prev, models) ? prev : models));
        return true;
      } catch (err: unknown) {
        if (!cached && !options?.quiet) {
          setModelsError(localizeLookupError(t, err, "apikey_lookup.load_models_failed"));
        }
        return false;
      } finally {
        setModelsLoading(false);
      }
    },
    [t],
  );

  // Account usage is bound to portal authentication; models still use an operational key.
  useEffect(() => {
    if (initialLookupKey && !portalUser && !restoredLookupFetchedRef.current) return;
    if (activeTab === "usage" && usageSubject) {
      void fetchChartDataFn(usageSubject, timeRange);
    } else if (activeTab === "models" && queriedKey) {
      void fetchModelsFn(queriedKey);
    } else if (activeTab === "logs" && usageSubject) {
      void fetchQuotaLimits(usageSubject);
      fetchLogs(usageSubject, 1);
    }
  }, [activeTab, usageSubject?.cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (initialLookupKey && !portalUser && !restoredLookupFetchedRef.current) return;
    if (activeTab === "usage" && usageSubject) {
      void fetchChartDataFn(usageSubject, timeRange);
    }
  }, [timeRange]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!initialLookupKey || portalUser || restoredLookupFetchedRef.current) return;

    restoredLookupFetchedRef.current = true;
    chartCacheRef.current = {};
    void fetchChartDataFn(
      { mode: "legacy", apiKey: initialLookupKey, cacheKey: initialLookupKey },
      timeRange,
    );
  }, [fetchChartDataFn, initialLookupKey, portalUser, timeRange]);

  const clearLookup = useCallback(() => {
    abortControllerRef.current?.abort();
    fetchIdRef.current += 1;
    paginationInFlightRef.current = false;
    chartAbortControllerRef.current?.abort();
    chartFetchIdRef.current += 1;
    chartCacheRef.current = {};
    clearStoredChartCache();

    setError(null);
    setChartLoading(false);
    setModelsError(null);
    setModelsSearchFilter("");
    modelsCacheRef.current = {};
    setAvailableModels([]);
    setChartData(null);
    setQuotaLimits(null);
    setQuotaScopes([]);
    setQuotaReady(false);

    setRawItems([]);
    setTotalCount(0);
    setCurrentPage(1);
    setLastUpdatedAt(null);
    setStats(NO_STATS);
    logFilters.reset();

    setQueriedKey("");
    setOperationalKeyId("");
    setApiKeyName("");
  }, []);

  const activateOwnedKey = useCallback(async (keyId: string) => {
    const secret = await portalApi.keySecret(keyId);
    const plain = secret.key?.trim();
    if (!plain) return;
    setOperationalKeyId(keyId);
    setQueriedKey(plain);
  }, []);

  /** 列出名下的 Key，并用第一把没停用的去查可用模型。 */
  const adoptKeys = useCallback(
    async (cancelled: () => boolean = () => false) => {
      const items = (await portalApi.listKeys()).items ?? [];
      if (cancelled()) return;
      setPortalKeys(items);
      const firstUsable = items.find((key) => !key.disabled);
      if (firstUsable) await activateOwnedKey(firstUsable.id);
    },
    [activateOwnedKey],
  );

  // Avoid landing flash while a stored portal session is still hydrating.
  const [portalSessionPending, setPortalSessionPending] = useState(() =>
    Boolean(portalApi.loadSession()?.accessToken),
  );

  useEffect(() => {
    const snap = portalApi.loadSession();
    if (!snap?.accessToken) {
      setPortalSessionPending(false);
      return;
    }
    let cancelled = false;
    void portalApi
      .me()
      .then(async (res) => {
        if (cancelled) return;
        setPortalUser(res.user);
        // 刷新页面恢复会话时同样要带上能力声明和敏感词授权，否则要重新登录才显示。
        setPortalCaps(res.capabilities ?? NO_ACCESS_POLICY_CAPABILITIES);
        setPortalGrants(portalGrantsOf(res));
        setSavedPortalAccounts(portalApi.listSavedAccounts());
        if (res.user.must_change_password) {
          setChangePasswordOpen(true);
          setPortalKeys([]);
          return;
        }
        try {
          await adoptKeys(() => cancelled);
        } catch {
          if (!cancelled) setPortalKeys([]);
        }
      })
      .catch(() => {
        if (cancelled) return;
        portalApi.clearSession();
        setSavedPortalAccounts(portalApi.listSavedAccounts());
      })
      .finally(() => {
        if (!cancelled) setPortalSessionPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const hydratePortalSession = useCallback(async () => {
    const res = await portalApi.me();
    setPortalUser(res.user);
    setPortalCaps(res.capabilities ?? NO_ACCESS_POLICY_CAPABILITIES);
    setPortalGrants(portalGrantsOf(res));
    setSavedPortalAccounts(portalApi.listSavedAccounts());
    if (res.user.must_change_password) {
      setChangePasswordOpen(true);
      setPortalKeys([]);
      return;
    }
    try {
      await adoptKeys();
    } catch {
      setPortalKeys([]);
    }
  }, [adoptKeys]);

  const handlePortalLogin = useCallback(async () => {
    setLoginBusy(true);
    setLoginError(null);
    try {
      const result = await portalApi.login(loginUsername.trim(), loginPassword, true);
      setPortalUser(result.user);
      setSavedPortalAccounts(portalApi.listSavedAccounts());
      setLoginModalOpen(false);
      setLoginPassword("");
      if (result.must_change_password || result.user.must_change_password) {
        setChangePasswordOpen(true);
        setPortalKeys([]);
      } else {
        // 登录响应里的账号没有模板覆盖后的额度与用量，也没有能力声明：再取一次 /auth/me，
        // 否则刚登录时 Key 的子额度天花板和「我的账号额度」都是空的，要刷新页面才对。
        try {
          const me = await portalApi.me();
          setPortalUser(me.user);
          setPortalCaps(me.capabilities ?? NO_ACCESS_POLICY_CAPABILITIES);
          setPortalGrants(portalGrantsOf(me));
        } catch {
          // 拿不到时保持登录响应里的账号，按旧后端的能力显示。
        }
        await adoptKeys();
      }
    } catch (err) {
      // 结构化保存：表单据此显示剩余次数、锁定倒计时，并在锁定期间禁用登录按钮。
      setLoginError(describeLoginFailure(t, err, { username: loginUsername }));
    } finally {
      setLoginBusy(false);
    }
  }, [adoptKeys, loginPassword, loginUsername, t]);

  // Owns the session state the dialog has to update on success, so it stays on
  // the page rather than moving into the presentational modal.
  const submitPortalPasswordChange = useCallback(() => {
    const describe = (err: unknown) => describeLoginFailure(t, err).message;

    setPwdError(null);
    setPortalKeysBusy(true);
    void portalApi
      .changePassword(pwdForm.current, pwdForm.next)
      .then(async () => {
        setPortalUser((u) => (u ? { ...u, must_change_password: false } : u));
        try {
          await adoptKeys();
          setPwdForm({ current: "", next: "" });
          setPwdError(null);
          setChangePasswordOpen(false);
        } catch (err) {
          setPortalKeys([]);
          setPwdError(describe(err));
        }
      })
      .catch((err) => setPwdError(describe(err)))
      .finally(() => setPortalKeysBusy(false));
  }, [adoptKeys, pwdForm.current, pwdForm.next, t]);

  const handleLogout = useCallback(() => {
    void portalApi.logout();
    setPortalUser(null);
    setPortalKeys([]);
    setOperationalKeyId("");
    clearLookup();
    setLoginModalOpen(false);
    setSavedPortalAccounts(portalApi.listSavedAccounts());
  }, [clearLookup]);

  const handleAddAccount = useCallback(() => {
    // Keep current session/UI visible; only open login for the next account.
    // Re-persist active session so it stays in the multi-account vault.
    const snap = portalApi.loadSession();
    if (snap?.user?.id) portalApi.client.setSession(snap);
    setLoginUsername("");
    setLoginPassword("");
    setLoginError(null);
    setLoginModalOpen(true);
    setSavedPortalAccounts(portalApi.listSavedAccounts());
  }, []);

  const handleSwitchAccount = useCallback(
    async (accountKey: string) => {
      const target = portalApi.switchAccount(accountKey);
      if (!target) return;

      // Abort in-flight lookups for the previous account, but keep multi-account
      // chart cache so warm accounts can paint immediately (SWR).
      abortControllerRef.current?.abort();
      fetchIdRef.current += 1;
      paginationInFlightRef.current = false;
      chartAbortControllerRef.current?.abort();
      chartFetchIdRef.current += 1;
      summaryAbortControllerRef.current?.abort();
      summaryFetchIdRef.current += 1;

      setPortalSessionPending(true);
      setOperationalKeyId("");
      setQueriedKey("");
      setApiKeyName("");
      setPortalKeys([]);
      setError(null);
      setModelsError(null);
      setModelsSearchFilter("");
      modelsCacheRef.current = {};
      setAvailableModels([]);
      setRawItems([]);
      setTotalCount(0);
      setCurrentPage(1);
      setLastUpdatedAt(null);
      setStats(NO_STATS);
      logFilters.reset();
      setQuotaLimits(null);
      setQuotaScopes([]);
      setQuotaReady(false);

      // Prefill usage from this account's cache; cold accounts still skeleton.
      const nextChartKey = `account:${target.user.id}|${timeRange}`;
      const cached = chartCacheRef.current[nextChartKey] || readStoredChartCache(nextChartKey);
      if (cached) {
        chartCacheRef.current[nextChartKey] = cached;
        setChartData(cached);
        const cachedName = cached.api_key_name?.trim() ?? "";
        if (cachedName) setApiKeyName(cachedName);
      } else {
        setChartData(null);
      }
      setChartLoading(false);

      // Align usageSubject immediately so the effect can revalidate under the new id.
      setPortalUser(normalizeEndUser({
        id: target.user.id,
        tenant_id: "",
        username: target.user.username,
        display_name: target.user.display_name,
        status: "active",
        must_change_password: false,
        created_at: "",
        updated_at: "",
        version: 0,
      }));

      try {
        await hydratePortalSession();
      } catch {
        portalApi.removeSavedAccount(accountKey);
        portalApi.clearSession();
        setPortalUser(null);
        setChartData(null);
        // 回到落地页，登录就在那里；把要切过去的账号填好，只差密码。
        setLoginUsername(target.user.username);
        setLoginPassword("");
      } finally {
        setPortalSessionPending(false);
        setSavedPortalAccounts(portalApi.listSavedAccounts());
      }
    },
    [hydratePortalSession, timeRange],
  );

  const refreshPortalKeys = useCallback(async () => {
    setPortalKeysLoading(true);
    try {
      const keys = await portalApi.listKeys();
      setPortalKeys(keys.items ?? []);
    } catch {
      setPortalKeys([]);
    } finally {
      setPortalKeysLoading(false);
    }
  }, []);

  const rotateOwnedKey = useCallback(
    (key: EndUserAPIKey) => {
      setPortalKeysBusy(true);
      void portalApi
        .rotateKey(key.id)
        .then(async (res) => {
          if (res.plaintext_key) {
            setSecretOnce(res.plaintext_key);
            setOperationalKeyId(key.id);
            setQueriedKey(res.plaintext_key);
          }
          await refreshPortalKeys();
        })
        .catch((err) => notify({ type: "error", message: localizeLookupError(t, err, "apikey_lookup.rotate_key_failed") }))
        .finally(() => setPortalKeysBusy(false));
    },
    [notify, refreshPortalKeys, t],
  );

  const syncPortalKeys = useCallback(async (): Promise<boolean> => {
    const syncId = portalKeySyncIdRef.current + 1;
    portalKeySyncIdRef.current = syncId;
    setPortalKeysLoading(true);
    let listed = false;
    try {
      const keys = await portalApi.listKeys();
      if (syncId !== portalKeySyncIdRef.current) return true;
      listed = true;
      const items = keys.items ?? [];
      setPortalKeys(items);
      const activeKey = items.find((item) => item.id === operationalKeyId && !item.disabled);
      const nextKey = activeKey ?? items.find((item) => !item.disabled);
      if (!nextKey) {
        clearLookup();
        return true;
      }
      const secret = await portalApi.keySecret(nextKey.id);
      if (syncId !== portalKeySyncIdRef.current) return true;
      const plaintext = secret.key?.trim();
      if (!plaintext) {
        clearLookup();
        return true;
      }
      setOperationalKeyId(nextKey.id);
      setQueriedKey(plaintext);
      return true;
    } catch {
      // Once the authoritative key list was loaded, never retain a secret that
      // could have been revoked by a concurrent management-side mutation.
      if (syncId === portalKeySyncIdRef.current && listed) clearLookup();
      return false;
    } finally {
      if (syncId === portalKeySyncIdRef.current) setPortalKeysLoading(false);
    }
  }, [clearLookup, operationalKeyId]);

  useEffect(() => {
    if (activeTab !== "keys" || !portalUser || portalUser.must_change_password) return;
    void syncPortalKeys();
  }, [activeTab, portalUser, syncPortalKeys]);

  useEffect(() => {
    if (!portalUser || portalUser.must_change_password) return;
    const syncOnFocus = () => void syncPortalKeys();
    const syncOnVisibility = () => {
      if (document.visibilityState === "visible") void syncPortalKeys();
    };
    window.addEventListener("focus", syncOnFocus);
    document.addEventListener("visibilitychange", syncOnVisibility);
    return () => {
      window.removeEventListener("focus", syncOnFocus);
      document.removeEventListener("visibilitychange", syncOnVisibility);
    };
  }, [portalUser, syncPortalKeys]);

  const handleRefresh = useCallback(() => {
    if (activeTab === "keys") {
      void syncPortalKeys();
      return;
    }
    if (activeTab === "usage" && usageSubject) {
      void fetchChartDataFn(usageSubject, timeRange, { force: true });
    } else if (activeTab === "models" && queriedKey) {
      void fetchModelsFn(queriedKey, { force: true });
    } else if (activeTab === "logs" && usageSubject) {
      void fetchQuotaLimits(usageSubject);
      fetchLogs(usageSubject, 1);
    }
  }, [
    queriedKey,
    activeTab,
    timeRange,
    fetchLogs,
    fetchChartDataFn,
    fetchQuotaLimits,
    fetchModelsFn,
    syncPortalKeys,
    usageSubject,
  ]);

  useScrubKeyFromUrl();

  const displayName =
    portalUser?.display_name ||
    portalUser?.username ||
    apiKeyName ||
    (queriedKey ? t("apikey_lookup.unnamed_key") : "");
  const switchablePortalAccounts = useMemo(
    () => switchableAccounts(portalUser, savedPortalAccounts),
    [portalUser, savedPortalAccounts],
  );

  const closeLoginModal = useCallback(() => {
    setLoginModalOpen(false);
  }, []);

  const readings = useMemo(() => buildQuotaReadings(quotaLimits, quotaScopes, readAt), [quotaLimits, quotaScopes, readAt]);
  const publicSubject = publicSubjectOf(portalUser, queriedKey);
  const [status, readStatus] = useServiceStatus(publicSubject);
  // 账号没有这项权限就不问；用 Key 查询时不知道有没有，问了才知道。
  const [resets, readResets] = useQuotaResets(!portalUser || portalGrants.quotaResets ? publicSubject : null);

  /** 不出声地把当前标签重读一遍，返回读成没有。后台每分钟的更新和下拉刷新都走它。 */
  const billingRef = useRef<{ refresh: () => Promise<boolean> } | null>(null);
  const readQuietly = async (): Promise<boolean> => {
    if (activeTab === "keys") return syncPortalKeys();
    if (activeTab === "billing") return (await billingRef.current?.refresh()) ?? true;
    if (activeTab === "models") return queriedKey ? fetchModelsFn(queriedKey, { force: true, quiet: true }) : true;
    if (!usageSubject) return true;
    if (activeTab === "usage") return fetchChartDataFn(usageSubject, timeRange, { force: true, quiet: true });
    const read = await Promise.all([
      fetchQuotaLimits(usageSubject, true),
      fetchLogs(usageSubject, currentPage, undefined, true),
    ]);
    return read.every(Boolean);
  };
  // 请求明细自己看时机（见 RequestLedger）：正在读的时候不能把行顶走。
  useQuietRefresh(activeTab === "usage" && usageSubject ? readQuietly : null, `${usageSubject?.cacheKey}|${timeRange}`);

  // 会话还在恢复时就按登录后的样子画，读到数据再填进去，不先闪一下落地页。
  const signedIn = Boolean(queriedKey || portalUser || portalSessionPending);
  const pinned = signedIn && isPinnedLookupTab(activeTab);
  const openTab = useCallback(
    (tab: ApiKeyLookupTab) => {
      setActiveTab(tab);
      // 再点一次当前标签是「回到顶上」，滑回去；换标签则直接从头开始。
      window.scrollTo({ top: 0, behavior: tab === activeTab ? "smooth" : "auto" });
    },
    [activeTab],
  );

  const account = Boolean(portalUser) || portalSessionPending;
  const nav: DeskNavItem<ApiKeyLookupTab>[] = [
    { id: "usage", label: t("portal_desk.nav.usage"), icon: Gauge },
    { id: "logs", label: t("portal_desk.nav.requests"), short: t("portal_desk.nav.requests_short"), icon: FileText },
  ];
  if (account) nav.push({ id: "keys", label: t("portal_desk.nav.keys"), short: t("portal_desk.nav.keys_short"), icon: Key });
  nav.push({ id: "models", label: t("portal_desk.nav.models"), short: t("portal_desk.nav.models_short"), icon: Layers });
  if (portalUser && portalGrants.billing) {
    nav.push({ id: "billing", label: t("portal_desk.nav.billing_full"), short: t("portal_desk.nav.billing"), icon: Wallet });
  }
  if (portalUser && portalGrants.words) {
    nav.push({ id: "words", label: t("apikey_lookup.words_tab"), short: t("portal_desk.nav.words_short"), icon: ShieldAlert });
  }
  if (portalUser && portalGrants.privacyMasking) {
    nav.push({ id: "privacy", label: t("apikey_lookup.privacy_tab"), short: t("portal_desk.nav.privacy_short"), icon: ShieldCheck });
  }
  const navProps = { label: t("apikey_lookup.title"), items: nav, active: activeTab, onChange: openTab };

  const loginForm = (inDialog: boolean) => (
    <PortalLoginForm
      t={t}
      username={loginUsername}
      password={loginPassword}
      showPassword={showLoginPassword}
      error={loginError}
      busy={loginBusy}
      autoFocus={inDialog}
      onUsernameChange={setLoginUsername}
      onPasswordChange={setLoginPassword}
      onTogglePassword={() => setShowLoginPassword((value) => !value)}
      onSubmit={() => void handlePortalLogin()}
    />
  );

  // ================================================================
  //  Render
  // ================================================================

  return (
    <div className="dk-page" data-dock={signedIn && isPhone ? "" : undefined} data-pinned={pinned ? "" : undefined}>
      <DeskTop
        title="CliRelay"
        testId="apikey-lookup-header"
        compact={signedIn}
        onHome={signedIn ? () => openTab("usage") : undefined}
        center={signedIn && !isPhone ? <DeskNav {...navProps} /> : null}
      >
        {signedIn ? (
          <>
            <QuotaChip readings={readings} onClick={() => openTab("usage")} />
            {displayName ? (
              <AccountMenu
                displayName={displayName}
                portalUser={portalUser}
                accounts={switchablePortalAccounts}
                onLogout={handleLogout}
                onAddAccount={handleAddAccount}
                onChangePassword={() => setChangePasswordOpen(true)}
                onSwitchAccount={(accountKey) => void handleSwitchAccount(accountKey)}
                suppressFocusRestoreRef={suppressAccountMenuFocusRestoreRef}
              />
            ) : null}
          </>
        ) : null}
        {isPhone || signedIn ? null : <GitHubRepoLink variant="topbar" />}
      </DeskTop>

      <DeskMain
        // 敏感词有没保存的草稿，脱敏记录自己分页：这两页不接下拉。
        onRefresh={
          signedIn && !pinned
            ? () => {
                readStatus();
                readResets();
                return readQuietly();
              }
            : undefined
        }
      >
        {signedIn ? (
          <>
            <div className="dk-notices">
              {error ? (
                <Callout tone="danger" role="alert">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{error}</span>
                    <Button size="sm" onClick={handleRefresh}>
                      {t("common.retry")}
                    </Button>
                  </div>
                </Callout>
              ) : null}
              {portalUser ? <PortalAccessFreezes enabled={portalCaps.accessFreezes} accountId={portalUser.id} /> : null}
              {activeTab === "usage" || activeTab === "logs" ? <ServiceNotice status={status} unreadOnly={activeTab === "logs"} /> : null}
            </div>

            {activeTab === "usage" ? (
              <UsageTab
                subjectKey={usageSubject?.cacheKey ?? ""}
                readings={readings}
                quotaReady={quotaReady}
                chartData={chartData}
                refreshing={chartLoading}
                failed={Boolean(error)}
                now={readAt}
                timeRange={timeRange}
                onTimeRangeChange={setTimeRange}
                status={status}
                resets={portalUser ? resets : (resets ?? null)}
                expiresAt={portalUser?.expires_at}
                showKeys={account}
                onRefresh={handleRefresh}
                onRenew={portalUser && portalGrants.billing ? () => openTab("billing") : undefined}
              />
            ) : null}

            {activeTab === "logs" && usageSubject ? (
              <RequestLedger
                title={t("portal_desk.ledger_title")}
                logFilters={logFilters}
                identity="key"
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
                onRefresh={handleRefresh}
                onQuietRefresh={readQuietly}
                renderDetailFooter={portalUser ? (row) => <PortalRouteTimeline logId={row.id} /> : undefined}
              />
            ) : null}

            {activeTab === "keys" && portalUser ? (
              <ManageKeysTabContent
                t={t}
                keys={portalKeys}
                busy={portalKeysBusy}
                loading={portalKeysLoading}
                onRefresh={() => void syncPortalKeys()}
                account={portalUser}
                accessPolicy={portalCaps.accessPolicy}
                manageable={portalGrants.manageKeys}
                onCreate={() => setKeyEditor({ mode: "create" })}
                onRotate={rotateOwnedKey}
                onEdit={(key) => setKeyEditor({ mode: "edit", key })}
                onResetPeriodSpending={setResetSpendingTarget}
                onDelete={setDeleteKeyTarget}
              />
            ) : null}

            {activeTab === "models" ? (
              queriedKey ? (
                <ModelsTabContent
                  models={availableModels}
                  loading={modelsLoading}
                  error={modelsError}
                  searchFilter={modelsSearchFilter}
                  onSearchChange={setModelsSearchFilter}
                  onRefresh={handleRefresh}
                />
              ) : portalUser && !portalSessionPending ? (
                // 模型列表要用一把可用的 Key 去问；用量和请求记录不用。
                <div className="dk-empty">
                  <p>{t("portal_desk.models.need_key")}</p>
                  <p className="dk-dim">{t("portal_desk.models.need_key_hint")}</p>
                  <Button size="sm" variant="primary" onClick={() => openTab("keys")}>
                    {t("portal_desk.models.go_keys")}
                  </Button>
                </div>
              ) : null
            ) : null}

            {portalUser ? (
              <PortalSelfServiceTabs
                key={portalUser.id}
                activeTab={activeTab}
                grants={portalGrants}
                billingRef={billingRef}
                onOrderFulfilled={() => {
                  void hydratePortalSession();
                  if (usageSubject) void fetchQuotaLimits(usageSubject);
                }}
              />
            ) : null}
          </>
        ) : (
          <PortalLanding>{loginForm(false)}</PortalLanding>
        )}
      </DeskMain>

      {signedIn && isPhone ? <DeskDock {...navProps} /> : null}

      <Modal
        open={loginModalOpen}
        title={t("apikey_lookup.add_account")}
        hideHeader
        size="md"
        panelClassName="dk-dialog"
        bodyClassName="dk-dialog-body !p-0"
        bodyHeightClassName="max-h-none"
        onClose={closeLoginModal}
      >
        {loginForm(true)}
      </Modal>

      <PortalChangePasswordModal
        t={t}
        open={changePasswordOpen}
        form={pwdForm}
        setForm={setPwdForm}
        error={pwdError}
        busy={portalKeysBusy}
        forced={Boolean(portalUser?.must_change_password)}
        onSubmit={submitPortalPasswordChange}
        onClose={() => setChangePasswordOpen(false)}
      />

      <PortalDeleteKeyModal
        t={t}
        target={deleteKeyTarget}
        busy={portalKeysBusy}
        isLastKey={portalKeys.length <= 1}
        describeError={(err) => localizeLookupError(t, err, "apikey_lookup.delete_key_failed")}
        onClose={() => setDeleteKeyTarget(null)}
        onConfirm={async (key) => {
          setPortalKeysBusy(true);
          try {
            await portalApi.deleteKey(key.id);
            setDeleteKeyTarget(null);
            const items = (await portalApi.listKeys()).items ?? [];
            setPortalKeys(items);
            if (operationalKeyId === key.id) {
              const next = items.find((item) => !item.disabled);
              if (next) await activateOwnedKey(next.id);
              else clearLookup();
            }
          } finally {
            setPortalKeysBusy(false);
          }
        }}
      />

      <PortalKeyEditor
        state={keyEditor}
        account={portalUser}
        keys={portalKeys}
        capabilities={portalCaps}
        catalog={portalModelCatalog}
        busy={portalKeysBusy}
        onBusyChange={setPortalKeysBusy}
        onClose={() => setKeyEditor(null)}
        onSaved={refreshPortalKeys}
        onCreated={async (response) => {
          if (response.plaintext_key) {
            setSecretOnce(response.plaintext_key);
            setOperationalKeyId(response.api_key.id);
            setQueriedKey(response.plaintext_key);
          }
          await refreshPortalKeys();
        }}
      />

      <PortalKeyPeriodQuotaResetModal
        target={resetSpendingTarget} busy={portalKeysBusy} accessPolicy={portalCaps.accessPolicy}
        onClose={() => setResetSpendingTarget(null)}
        onReset={refreshPortalKeys} onBusyChange={setPortalKeysBusy}
      />

      <SecretRevealModal
        open={Boolean(secretOnce)}
        title={t("apikey_lookup.copy_secret", { defaultValue: "请立即复制" })}
        secret={secretOnce ?? ""}
        secretLabel={t("apikey_lookup.api_key_label")}
        warning={t("apikey_lookup.secret_once_warning", {
          defaultValue: "离开后无法再查看明文 Key，请立即复制保存。",
        })}
        onClose={() => setSecretOnce(null)}
      />
    </div>
  );
}
