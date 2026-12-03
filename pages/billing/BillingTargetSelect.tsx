import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  billingAdminApi,
  endUsersApi,
  type BillingTargetKind,
  type BillingTargetOption,
  type EndUser,
  type EndUserAPIKey,
} from "@code-proxy/api-client";
import { SearchableSelect, type SearchableSelectOption } from "@code-proxy/ui";

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 220;
const LEGACY_KEYS_CONCURRENCY = 6;

export interface BillingTargetHint {
  target_kind: BillingTargetKind;
  target_id: string;
  label: string;
  subtitle?: string;
  key_masked?: string;
  active?: boolean;
}

function isUnsupportedTargetEndpointError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { status?: number; response?: { status?: number } };
  const status = candidate.status ?? candidate.response?.status;
  return status === 404 || status === 405 || status === 501;
}

function formatTriggerLabel(item: BillingTargetOption): string {
  if (item.target_kind === "api_key") {
    const head =
      item.subtitle && item.subtitle !== item.label
        ? `${item.subtitle} / ${item.label}`
        : item.label;
    return item.key_masked && !head.includes(item.key_masked)
      ? `${head} (${item.key_masked})`
      : head;
  }
  return item.subtitle && item.subtitle !== item.label
    ? `${item.label} (${item.subtitle})`
    : item.label;
}

function buildSearchText(item: BillingTargetOption): string {
  return [item.label, item.subtitle, item.username, item.key_masked, item.target_id]
    .filter(Boolean)
    .join(" ");
}

function toSelectOption(
  item: BillingTargetOption,
  inactiveLabel: string,
): SearchableSelectOption {
  const triggerLabel = formatTriggerLabel(item);
  const metaParts: string[] = [];
  if (item.target_kind === "api_key") {
    if (item.key_masked) metaParts.push(item.key_masked);
    if (item.username && item.username !== item.subtitle) metaParts.push(`@${item.username}`);
  } else if (item.subtitle) {
    metaParts.push(`@${item.subtitle}`);
  }
  const metaText = metaParts.join(" · ");

  return {
    value: item.target_id,
    triggerLabel,
    searchText: buildSearchText(item),
    label: (
      <span data-option-multiline="" className="flex min-w-0 flex-col gap-0.5 py-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate font-medium text-[var(--sn-label)]">
            {item.label}
          </span>
          {item.target_kind === "api_key" && item.subtitle ? (
            <span className="max-w-[45%] shrink-0 truncate text-xs text-[var(--sn-label3)]">
              {item.subtitle}
            </span>
          ) : null}
          {!item.active ? (
            <span className="shrink-0 rounded bg-[var(--sn-fill-subtle)] px-1.5 py-0.5 text-2xs text-[var(--sn-label3)]">
              {inactiveLabel}
            </span>
          ) : null}
        </span>
        {metaText ? (
          <span className="truncate font-mono text-2xs text-[var(--sn-label3)]">{metaText}</span>
        ) : null}
      </span>
    ),
  };
}

/**
 * 兼容旧版未上线 `/billing/targets` 的后端：仅在首次 404/405 时降级触发，
 * 并用有限并发（6）批量拉取，避免瞬时请求风暴。
 */
async function loadLegacyTargets(kind: BillingTargetKind): Promise<BillingTargetOption[]> {
  const userRes = await endUsersApi.list().catch(() => ({ items: [] as EndUser[] }));
  const users = userRes.items ?? [];
  if (kind === "end_user") {
    return users
      .filter((u) => (u.status || "active") === "active")
      .map((u) => ({
        target_kind: "end_user" as const,
        target_id: u.id,
        end_user_id: u.id,
        label: u.display_name || u.username,
        subtitle: u.username,
        username: u.username,
        active: true,
      }));
  }

  const out: BillingTargetOption[] = [];
  for (let i = 0; i < users.length; i += LEGACY_KEYS_CONCURRENCY) {
    const batch = users.slice(i, i + LEGACY_KEYS_CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map(async (u) => {
        try {
          const res = await endUsersApi.listKeys(u.id);
          return { user: u, keys: res.items ?? ([] as EndUserAPIKey[]) };
        } catch {
          return { user: u, keys: [] as EndUserAPIKey[] };
        }
      }),
    );
    for (const { user, keys } of batchResults) {
      const owner = user.display_name || user.username;
      for (const k of keys) {
        if (k.disabled) continue;
        out.push({
          target_kind: "api_key",
          target_id: k.id,
          end_user_id: user.id,
          label: k.name || k.key_masked || k.id,
          subtitle: owner,
          username: user.username,
          key_masked: k.key_masked,
          active: true,
        });
      }
    }
  }
  return out;
}

export interface BillingTargetSelectProps {
  kind: BillingTargetKind;
  value: string;
  onChange: (targetId: string) => void;
  /** 仅在弹窗打开时触发按需请求，页面静默时不发起网络调用。 */
  active: boolean;
  /** 编辑态或外部跳转时传入的展示提示，确保首帧无闪烁回显。 */
  selectedHint?: BillingTargetHint | null;
  /** 新建态下首个列表返回且尚未选中值时自动选中第一项。 */
  autoSelectFirst?: boolean;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}

export function BillingTargetSelect({
  kind,
  value,
  onChange,
  active,
  selectedHint = null,
  autoSelectFirst = false,
  disabled = false,
  id,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: BillingTargetSelectProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<BillingTargetOption[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [legacyMode, setLegacyMode] = useState(false);
  const [resolvedSelected, setResolvedSelected] = useState<BillingTargetOption | null>(null);

  const reqSeqRef = useRef(0);
  const legacyCacheRef = useRef<Partial<Record<BillingTargetKind, BillingTargetOption[]>>>({});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!active) {
      setSearchQuery("");
      setDebouncedQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [active, searchQuery]);

  // 切换对象类型时重置分页与搜索词，避免残留上一类型的条目。
  useEffect(() => {
    setItems([]);
    setTotal(0);
    setPage(1);
    setHasMore(false);
    setSearchQuery("");
    setDebouncedQuery("");
    setResolvedSelected(null);
  }, [kind]);

  const fetchPage = useCallback(
    async (targetPage: number, query: string, append: boolean) => {
      const seq = ++reqSeqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        if (legacyMode) {
          let cached = legacyCacheRef.current[kind];
          if (!cached) {
            cached = await loadLegacyTargets(kind);
            legacyCacheRef.current[kind] = cached;
          }
          if (reqSeqRef.current !== seq) return;
          setItems(cached);
          setTotal(cached.length);
          setPage(1);
          setHasMore(false);
          if (autoSelectFirst && !valueRef.current && !query && cached.length > 0) {
            onChangeRef.current(cached[0].target_id);
          }
          return;
        }

        const res = await billingAdminApi.searchTargets({
          kind,
          search: query || undefined,
          page: targetPage,
          size: PAGE_SIZE,
        });
        if (reqSeqRef.current !== seq) return;

        const incoming = res.items ?? [];
        setItems((prev) => {
          if (!append) return incoming;
          const seen = new Set(prev.map((item) => item.target_id));
          return [...prev, ...incoming.filter((item) => !seen.has(item.target_id))];
        });
        setTotal(res.total ?? incoming.length);
        setPage(res.page ?? targetPage);
        setHasMore(Boolean(res.has_more));

        if (!append && autoSelectFirst && !valueRef.current && !query && incoming.length > 0) {
          onChangeRef.current(incoming[0].target_id);
        }
      } catch (err) {
        if (reqSeqRef.current !== seq) return;
        if (!legacyMode && isUnsupportedTargetEndpointError(err)) {
          setLegacyMode(true);
          const fallbackItems = await loadLegacyTargets(kind);
          if (reqSeqRef.current !== seq) return;
          legacyCacheRef.current[kind] = fallbackItems;
          setItems(fallbackItems);
          setTotal(fallbackItems.length);
          setPage(1);
          setHasMore(false);
          if (autoSelectFirst && !valueRef.current && !query && fallbackItems.length > 0) {
            onChangeRef.current(fallbackItems[0].target_id);
          }
        } else if (!append) {
          setItems([]);
          setTotal(0);
          setHasMore(false);
        }
      } finally {
        if (reqSeqRef.current === seq) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [autoSelectFirst, kind, legacyMode],
  );

  // 弹窗打开、切换类型或防抖后的搜索词变化时，按需查询第 1 页。
  useEffect(() => {
    if (!active) return;
    if (legacyMode && legacyCacheRef.current[kind]) {
      const cached = legacyCacheRef.current[kind] ?? [];
      setItems(cached);
      setTotal(cached.length);
      setHasMore(false);
      return;
    }
    void fetchPage(1, debouncedQuery, false);
  }, [active, debouncedQuery, fetchPage, kind, legacyMode]);

  // 记住最近选中的完整对象，确保用户在搜索其他关键词时触发器回显不会丢失。
  useEffect(() => {
    if (!value) {
      setResolvedSelected(null);
      return;
    }
    const inPage = items.find((item) => item.target_id === value);
    if (inPage) {
      setResolvedSelected(inPage);
      return;
    }
    if (selectedHint && selectedHint.target_kind === kind && selectedHint.target_id === value) {
      setResolvedSelected({
        target_kind: selectedHint.target_kind,
        target_id: selectedHint.target_id,
        label: selectedHint.label,
        subtitle: selectedHint.subtitle,
        key_masked: selectedHint.key_masked,
        active: selectedHint.active ?? true,
      });
      return;
    }
    if (!active || legacyMode) return;
    let cancelled = false;
    void billingAdminApi
      .searchTargets({ kind, target_id: value, size: 1 })
      .then((res) => {
        if (cancelled) return;
        const found = res.items?.[0];
        if (found) setResolvedSelected(found);
      })
      .catch(() => {
        // 精确回显失败时保持当前占位展示，不阻塞操作。
      });
    return () => {
      cancelled = true;
    };
  }, [active, items, kind, legacyMode, selectedHint, value]);

  const handleLoadMore = useCallback(() => {
    if (legacyMode || loading || loadingMore || !hasMore) return;
    void fetchPage(page + 1, debouncedQuery, true);
  }, [debouncedQuery, fetchPage, hasMore, legacyMode, loading, loadingMore, page]);

  const inactiveLabel = t("billing_admin.target_inactive_badge", { defaultValue: "已停用" });

  const selectOptions = useMemo(
    () => items.map((item) => toSelectOption(item, inactiveLabel)),
    [inactiveLabel, items],
  );

  const selectedFallback = useMemo(() => {
    if (!resolvedSelected || resolvedSelected.target_id !== value) return null;
    return toSelectOption(resolvedSelected, inactiveLabel);
  }, [inactiveLabel, resolvedSelected, value]);

  const placeholder =
    kind === "api_key"
      ? t("billing_admin.target_select_placeholder_key", {
          defaultValue: "搜索并选择具体 API Key",
        })
      : t("billing_admin.target_select_placeholder_user", {
          defaultValue: "搜索并选择门户账号",
        });

  const searchPlaceholder =
    kind === "api_key"
      ? t("billing_admin.target_search_placeholder_key", {
          defaultValue: "按账号名、Key 名称或掩码前后缀搜索…",
        })
      : t("billing_admin.target_search_placeholder_user", {
          defaultValue: "按显示名、用户名或账号 ID 搜索…",
        });

  const emptyMessage =
    kind === "api_key"
      ? t("billing_admin.target_empty_key", { defaultValue: "未找到匹配的 API Key" })
      : t("billing_admin.target_empty_user", { defaultValue: "未找到匹配的门户账号" });

  return (
    <SearchableSelect
      id={id}
      value={value}
      onChange={onChange}
      options={selectOptions}
      selectedOptionFallback={selectedFallback}
      fullWidth
      disabled={disabled}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      emptyMessage={emptyMessage}
      filterMode={legacyMode ? "local" : "remote"}
      onSearchChange={legacyMode ? undefined : setSearchQuery}
      loading={loading}
      loadingMore={loadingMore}
      hasMore={!legacyMode && hasMore}
      onLoadMore={handleLoadMore}
      totalCount={!legacyMode ? total : undefined}
      itemEstimateHeight={52}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
    />
  );
}
