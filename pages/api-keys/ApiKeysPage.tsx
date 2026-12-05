import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Plus, KeyRound, RefreshCw, RotateCw, Trash2 } from "@code-proxy/ui/icons";
import {
  apiKeyEntriesApi,
  apiKeysApi,
  type ApiKeyEntry,
  type ApiKeyDailySpendingResetEvent,
} from "@code-proxy/api-client/endpoints/api-keys";
import { endUsersApi, normalizeEndUserAPIKey, type EndUserAPIKey } from "@code-proxy/api-client/endpoints/end-users";
import {
  applyApiKeyPermissionProfile,
  apiKeyPermissionProfilesApi,
  CUSTOM_PERMISSION_PROFILE_ID,
  resolveEntryPermissionProfileId,
  type ApiKeyPermissionProfile,
} from "@code-proxy/api-client/endpoints/api-key-permission-profiles";
import { ccSwitchImportConfigsApi } from "@code-proxy/api-client/endpoints/ccswitch-import-configs";
import {
  detectApiBaseFromLocation,
  EMPTY_PERIOD_SPENDING_LIMITS,
  normalizePeriodSpendingLimits,
  type PeriodSpendingLimits,
} from "@code-proxy/api-client";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { generateApiKey, makeEmptyApiKeyForm, maskApiKey } from "./apiKeyPageUtils";
import { createApiKeyColumns } from "./components/ApiKeyColumns";
import { DeleteApiKeyModal } from "./components/DeleteApiKeyModal";
import { copyTextToClipboard } from "@code-proxy/ui";
import { Button, Card, buttonClassName } from "@code-proxy/ui";
import { ConfirmModal, SecretRevealModal } from "@code-proxy/ui";
import { useToast } from "@code-proxy/ui";
import { DataGrid } from "@code-proxy/ui";
import { ApiKeyFormModal } from "./components/ApiKeyFormModal";
import { OwnedApiKeyEditModal } from "./components/OwnedApiKeyEditModal";
import { ApiKeyPeriodQuotaResetModal } from "./components/ApiKeyPeriodQuotaResetModal";
import { ApiKeyUsageDialogs } from "./components/ApiKeyUsageDialogs";
import { ApiKeySubject } from "./components/ApiKeySubject";
import { ApiKeyResetHistoryModal } from "./components/ApiKeyResetHistoryModal";
import { useApiKeyPermissionOptions } from "@features/api-key-restrictions";
import { useApiKeyUsageView } from "./hooks/useApiKeyUsageView";
import { CcSwitchImportCardList } from "./components/CcSwitchImportCardList";
import {
  AgentConfigLinkError,
  buildAgentConfigImportUrl,
} from "@code-proxy/domain/agentconfig/agentConfigImportLink";
import { openCcSwitchImportUrl } from "@code-proxy/domain/ccswitch/ccswitchImport";
import { buildCcSwitchImportUrlForConfig } from "@code-proxy/domain/ccswitch/ccswitchImportLinks";
import type { CcSwitchImportConfigListItem } from "@code-proxy/domain/ccswitch/ccswitchImportConfigList";
import { ccSwitchConfigMatchesApiKeyPermissions } from "@code-proxy/domain/ccswitch/ccswitchImportCompatibility";
import type { ApiKeyFormValues } from "./types";
import {
  OwnedApiKeyQuotaModal,
  OwnedApiKeysTable,
  formatQuotaValidationError,
  limitsToPeriodSpendingDraft,
  periodSpendingDraftToLimits,
} from "@features/period-spending";

export function ApiKeysPage({
  endUserId,
  accountPeriodSpendingLimits = EMPTY_PERIOD_SPENDING_LIMITS,
  embed = false,
}: {
  endUserId?: string;
  accountPeriodSpendingLimits?: PeriodSpendingLimits;
  /** When true, hide outer card chrome for modal embedding. */
  embed?: boolean;
} = {}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const auth = useOptionalAuth();
  const [searchParams] = useSearchParams();
  const endUserIdFilter = (endUserId ?? searchParams.get("endUserId") ?? "").trim();

  const [entries, setEntries] = useState<ApiKeyEntry[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [rotateIndex, setRotateIndex] = useState<number | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [deleteLogsOnDelete, setDeleteLogsOnDelete] = useState(true);
  const [ccSwitchImportEntry, setCcSwitchImportEntry] = useState<ApiKeyEntry | null>(null);
  const [ccSwitchImportConfigs, setCcSwitchImportConfigs] = useState<
    CcSwitchImportConfigListItem[]
  >([]);
  const [copiedCcSwitchImportConfigId, setCopiedCcSwitchImportConfigId] = useState<string | null>(
    null,
  );
  const copiedCcSwitchImportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saving, setSaving] = useState(false);
  const [createdSecretOnce, setCreatedSecretOnce] = useState<string | null>(null);
  const [quotaFormError, setQuotaFormError] = useState("");
  const [resetSpendingEntry, setResetSpendingEntry] = useState<ApiKeyEntry | null>(null);
  const [resettingPeriodSpendingKey, setResettingPeriodSpendingKey] = useState<string | null>(null);
  const [resetHistoryEntry, setResetHistoryEntry] = useState<ApiKeyEntry | null>(null);
  const [resetHistoryLoading, setResetHistoryLoading] = useState(false);
  const [resetHistoryEvents, setResetHistoryEvents] = useState<ApiKeyDailySpendingResetEvent[]>([]);
  const [permissionProfiles, setPermissionProfiles] = useState<ApiKeyPermissionProfile[]>([]);
  const [form, setForm] = useState<ApiKeyFormValues>(() => makeEmptyApiKeyForm());
  const { channelGroupItems, refreshPermissionOptions } = useApiKeyPermissionOptions();
  const usageView = useApiKeyUsageView();
  const { usageViewKey, handleViewUsage } = usageView;

  /* ─── load ─── */

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setLoadError(null); // 先清上次的失败（重试回到加载态）：门户账号那一支会提前返回，放末尾清会漏掉
    try {
      if (endUserIdFilter) {
        const ownerResponse = await endUsersApi.listKeys(endUserIdFilter);
        const ownerKeys = ownerResponse.items ?? [];
        const secretById = new Map<string, string>();
        try {
          const compatibilityEntries = await apiKeyEntriesApi.list();
          for (const entry of compatibilityEntries) {
            if (entry.id && entry.end_user_id === endUserIdFilter && entry.key) {
              secretById.set(entry.id, entry.key);
            }
          }
        } catch {
          // Owner-scoped rows are authoritative; secret enrichment is compatibility-only.
        }
        setEntries(
          ownerKeys.map((key) => ({
            id: key.id,
            key: secretById.get(key.id) ?? key.key ?? "",
            name: key.name,
            disabled: key.disabled,
            end_user_id: key.end_user_id,
            is_default: key.is_default,
            "created-at": key.created_at,
            "daily-spending-limit": key["daily-spending-limit"],
            "period-spending-limits": normalizePeriodSpendingLimits(
              key["period-spending-limits"],
              key["daily-spending-limit"],
            ),
            "period-spending": key["period-spending"],
            "daily-spending-used": key["daily-spending-used"],
            "lifetime-spending-used": key["lifetime-spending-used"],
            "daily-spending-reset-count": key["daily-spending-reset-count"],
          })),
        );
        setPermissionProfiles([]);
        setCcSwitchImportConfigs([]);
        return;
      }

      const [entriesData, legacyKeys, profilesData, configsData] = await Promise.all([
        apiKeyEntriesApi.list(),
        apiKeysApi.list().catch(() => [] as string[]),
        apiKeyPermissionProfilesApi.list().catch(() => [] as ApiKeyPermissionProfile[]),
        ccSwitchImportConfigsApi.list().catch(() => [] as CcSwitchImportConfigListItem[]),
      ]);
      setPermissionProfiles(profilesData);
      setCcSwitchImportConfigs(configsData);

      const entryKeySet = new Set(entriesData.map((entry) => entry.key));
      const newEntries = legacyKeys
        .filter((key) => key && !entryKeySet.has(key))
        .map((key): ApiKeyEntry => ({ key, "created-at": new Date().toISOString() }));

      if (newEntries.length > 0) {
        const merged = [...entriesData, ...newEntries];
        try {
          await apiKeyEntriesApi.replace(merged);
          notify({
            type: "success",
            message: t("api_keys_page.auto_import", { count: newEntries.length }),
          });
          setEntries(merged);
        } catch {
          setEntries(entriesData);
        }
      } else {
        setEntries(entriesData);
      }
      void refreshPermissionOptions();
    } catch (err: unknown) {
      // 读取失败写在表格里（给「重试」），不只弹一条会消失的提示。
      setLoadError(err instanceof Error ? err.message : t("api_keys_page.load_failed"));
    } finally {
      setLoading(false);
    }
  }, [endUserIdFilter, notify, refreshPermissionOptions, t]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  useEffect(
    () => () => {
      if (copiedCcSwitchImportTimerRef.current) {
        clearTimeout(copiedCcSwitchImportTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    setSelectedKeys((prev) => {
      const entryKeys = new Set(entries.map((entry) => entry.key));
      const next = new Set(Array.from(prev).filter((key) => entryKeys.has(key)));
      return next.size === prev.size ? prev : next;
    });
  }, [entries]);

  const showCopiedCcSwitchImportState = useCallback((configId: string) => {
    setCopiedCcSwitchImportConfigId(configId);
    if (copiedCcSwitchImportTimerRef.current) {
      clearTimeout(copiedCcSwitchImportTimerRef.current);
    }
    copiedCcSwitchImportTimerRef.current = setTimeout(() => {
      setCopiedCcSwitchImportConfigId(null);
      copiedCcSwitchImportTimerRef.current = null;
    }, 1800);
  }, []);

  const permissionProfileById = useMemo(
    () => new Map(permissionProfiles.map((profile) => [profile.id, profile])),
    [permissionProfiles],
  );

  const permissionProfileOptions = useMemo(() => {
    const options = [
      {
        value: "",
        label: t("api_keys_page.permission_profile_unrestricted"),
      },
      ...permissionProfiles.map((profile) => ({
        value: profile.id,
        label: profile.name,
      })),
    ];
    if (
      form.permissionProfileId === CUSTOM_PERMISSION_PROFILE_ID &&
      !options.some((option) => option.value === CUSTOM_PERMISSION_PROFILE_ID)
    ) {
      options.push({
        value: CUSTOM_PERMISSION_PROFILE_ID,
        label: t("api_keys_page.permission_profile_custom_keep"),
      });
    }
    return options;
  }, [form.permissionProfileId, permissionProfiles, t]);

  const selectedPermissionProfile = (profileId: string) =>
    profileId ? (permissionProfileById.get(profileId) ?? null) : null;

  const selectedEntries = useMemo(
    () => entries.filter((entry) => selectedKeys.has(entry.key)),
    [entries, selectedKeys],
  );
  const ownedKeys = useMemo<EndUserAPIKey[]>(
    () =>
      entries.map((entry) => normalizeEndUserAPIKey({
        id: entry.id ?? entry.key,
        tenant_id: "",
        end_user_id: endUserIdFilter,
        key: entry.key || undefined,
        key_masked: entry.key ? maskApiKey(entry.key) : undefined,
        name: entry.name ?? "",
        disabled: Boolean(entry.disabled),
        is_default: Boolean(entry.is_default),
        created_at: entry["created-at"],
        "daily-spending-limit": entry["daily-spending-limit"],
        "period-spending-limits": normalizePeriodSpendingLimits(
          entry["period-spending-limits"],
          entry["daily-spending-limit"],
        ),
        "period-spending": entry["period-spending"],
        "daily-spending-used": entry["daily-spending-used"],
        "lifetime-spending-used": entry["lifetime-spending-used"],
        "daily-spending-reset-count": entry["daily-spending-reset-count"],
      })),
    [endUserIdFilter, entries],
  );
  const clearSelection = useCallback(() => {
    setSelectedKeys(new Set());
  }, []);

  /* ─── toggle disable ─── */

  const handleToggleDisable = async (index: number) => {
    const entry = entries[index];
    const nextDisabled = !entry.disabled;
    try {
      // Prefer id-based patch so user-scoped lists never replace the whole tenant table.
      if (entry.id) {
        await apiKeyEntriesApi.update({
          id: entry.id,
          value: { disabled: nextDisabled },
        });
      } else if (endUserIdFilter) {
        // Fail closed: never tenant-wide replace when scoped without stable id.
        notify({ type: "error", message: t("api_keys_page.operation_failed") });
        return;
      } else {
        const newEntries = [...entries];
        newEntries[index] = { ...entry, disabled: nextDisabled };
        await apiKeyEntriesApi.replace(newEntries);
      }
      await loadEntries();
      notify({
        type: "success",
        message: nextDisabled
          ? t("api_keys_page.disabled_toast", { name: entry.name || t("api_keys_page.unnamed") })
          : t("api_keys_page.enabled_toast", { name: entry.name || t("api_keys_page.unnamed") }),
      });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("api_keys_page.operation_failed"),
      });
    }
  };

  /* ─── create ─── */

  const handleOpenCreate = () => {
    const next = makeEmptyApiKeyForm(endUserIdFilter ? "" : generateApiKey());
    setQuotaFormError("");
    setForm(next);
    setShowCreate(true);
  };

  // 名称 / Key 值必填由表单弹窗就地校验，走到这里时已经通过。
  const handleCreate = async () => {
    setSaving(true);
    try {
      if (endUserIdFilter) {
        const limits = periodSpendingDraftToLimits(form.periodSpending);
        const created = await endUsersApi.createKey(endUserIdFilter, {
          name: form.name.trim(),
          "daily-spending-limit": limits.day,
          "period-spending-limits": limits,
        });
        const plain = created.plaintext_key;
        if (plain) {
          setCreatedSecretOnce(plain);
          void copyTextToClipboard(plain).catch(() => undefined);
        }
        notify({ type: "success", message: t("api_keys_page.created_success") });
      } else {
        const newEntry: ApiKeyEntry = {
          key: form.key.trim(),
          name: form.name.trim(),
          "created-at": new Date().toISOString(),
        };
        const profiledEntry = applyApiKeyPermissionProfile(
          newEntry,
          selectedPermissionProfile(form.permissionProfileId),
        );
        await apiKeyEntriesApi.replace([...entries, profiledEntry]);
        notify({ type: "success", message: t("api_keys_page.created_success") });
      }
      setShowCreate(false);
      await loadEntries();
    } catch (err: unknown) {
      const message = endUserIdFilter
        ? formatQuotaValidationError(err, t)
        : err instanceof Error
          ? err.message
          : t("api_keys_page.create_failed");
      if (endUserIdFilter) setQuotaFormError(message);
      else notify({ type: "error", message });
    } finally {
      setSaving(false);
    }
  };

  /* ─── edit ─── */

  const handleOpenEdit = (index: number) => {
    const entry = entries[index];
    const next = {
      name: entry.name || "",
      key: entry.key,
      permissionProfileId: resolveEntryPermissionProfileId(entry, permissionProfiles),
      dailyLimit: entry["daily-limit"]?.toString() || "",
      totalQuota: entry["total-quota"]?.toString() || "",
      spendingLimit: entry["spending-limit"]?.toString() || "",
      periodSpending: limitsToPeriodSpendingDraft(
        normalizePeriodSpendingLimits(
          entry["period-spending-limits"],
          entry["daily-spending-limit"],
        ),
      ),
      concurrencyLimit: entry["concurrency-limit"]?.toString() || "",
      rpmLimit: entry["rpm-limit"]?.toString() || "",
      tpmLimit: entry["tpm-limit"]?.toString() || "",
      allowedModels: entry["allowed-models"] || [],
      allowedChannels: entry["allowed-channels"] || [],
      allowedChannelGroups: entry["allowed-channel-groups"] || [],
      useExactChannelRestrictions: (entry["allowed-channels"] || []).length > 0,
      systemPrompt: entry["system-prompt"] || "",
    };
    setQuotaFormError("");
    setForm(next);
    setEditIndex(index);
  };

  const handleEdit = async () => {
    if (editIndex === null) return;
    const currentEntry = entries[editIndex];
    if (!currentEntry) return;
    const originalKey = currentEntry.key;
    const newKey = form.key.trim();
    setSaving(true);
    try {
      if (endUserIdFilter) {
        if (!currentEntry.id) {
          notify({ type: "error", message: t("api_keys_page.update_failed") });
          return;
        }
        const limits = periodSpendingDraftToLimits(form.periodSpending);
        await endUsersApi.updateKey(endUserIdFilter, currentEntry.id, {
          name: form.name.trim(),
          "daily-spending-limit": limits.day,
          "period-spending-limits": limits,
        });
      } else {
        const permissionPatch =
          form.permissionProfileId === CUSTOM_PERMISSION_PROFILE_ID
            ? {
                "permission-profile-id": currentEntry["permission-profile-id"] ?? "",
                "daily-limit": currentEntry["daily-limit"] ?? 0,
                "total-quota": currentEntry["total-quota"] ?? 0,
                "spending-limit": currentEntry["spending-limit"] ?? 0,
                "daily-spending-limit": currentEntry["daily-spending-limit"] ?? 0,
                "period-spending-limits": normalizePeriodSpendingLimits(
                  currentEntry["period-spending-limits"],
                  currentEntry["daily-spending-limit"],
                ),
                "concurrency-limit": currentEntry["concurrency-limit"] ?? 0,
                "rpm-limit": currentEntry["rpm-limit"] ?? 0,
                "tpm-limit": currentEntry["tpm-limit"] ?? 0,
                "allowed-models": currentEntry["allowed-models"] ?? [],
                "allowed-channels": currentEntry["allowed-channels"] ?? [],
                "allowed-channel-groups": currentEntry["allowed-channel-groups"] ?? [],
                "system-prompt": currentEntry["system-prompt"] ?? "",
              }
            : applyApiKeyPermissionProfile(
                { key: newKey },
                selectedPermissionProfile(form.permissionProfileId),
              );
        await apiKeyEntriesApi.update({
          id: currentEntry.id,
          // Never pass filtered list index to tenant-wide index resolver.
          ...(currentEntry.id ? {} : { index: editIndex }),
          value: {
            ...(newKey !== originalKey ? { key: newKey } : {}),
            name: form.name.trim(),
            ...permissionPatch,
          },
        });
      }
      notify({ type: "success", message: t("api_keys_page.updated_success") });
      setEditIndex(null);
      await loadEntries();
    } catch (err: unknown) {
      const message = endUserIdFilter
        ? formatQuotaValidationError(err, t)
        : err instanceof Error
          ? err.message
          : t("api_keys_page.update_failed");
      if (endUserIdFilter) setQuotaFormError(message);
      else notify({ type: "error", message });
    } finally {
      setSaving(false);
    }
  };

  const handleRotate = async () => {
    if (rotateIndex === null || !endUserIdFilter) return;
    const target = entries[rotateIndex];
    if (!target?.id) {
      notify({ type: "error", message: t("api_keys_page.operation_failed") });
      return;
    }
    setSaving(true);
    try {
      const rotated = await endUsersApi.rotateKey(endUserIdFilter, target.id);
      if (rotated.plaintext_key) {
        setCreatedSecretOnce(rotated.plaintext_key);
        void copyTextToClipboard(rotated.plaintext_key).catch(() => undefined);
      }
      setRotateIndex(null);
      notify({
        type: "success",
        message: t("end_users.rotate_key_success", { defaultValue: "密钥已轮换，旧密钥已失效" }),
      });
      await loadEntries();
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("api_keys_page.operation_failed"),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleViewResetHistory = useCallback(
    async (entry: ApiKeyEntry) => {
      setResetHistoryEntry(entry);
      setResetHistoryEvents([]);
      setResetHistoryLoading(true);
      try {
        const resp =
          endUserIdFilter && entry.id
            ? await endUsersApi.listKeyDailySpendingResetHistory(endUserIdFilter, entry.id, 200)
            : await apiKeyEntriesApi.listDailySpendingResetHistory(
                entry.id ? { id: entry.id, limit: 200 } : { key: entry.key, limit: 200 },
              );
        setResetHistoryEvents(Array.isArray(resp?.items) ? resp.items : []);
      } catch (err: unknown) {
        notify({
          type: "error",
          message:
            err instanceof Error ? err.message : t("api_keys_page.reset_history_load_failed"),
        });
        setResetHistoryEntry(null);
      } finally {
        setResetHistoryLoading(false);
      }
    },
    [endUserIdFilter, notify, t],
  );

  /* ─── delete ─── */

  const handleDelete = async () => {
    if (deleteIndex === null) return;
    const target = entries[deleteIndex];
    if (!target) return;
    setSaving(true);
    try {
      if (endUserIdFilter) {
        if (!target.id) {
          notify({
            type: "error",
            message: t("api_keys_page.delete_failed"),
          });
          return;
        }
        // Owner-scoped delete enforces the account's at-least-one-key invariant server-side.
        await endUsersApi.deleteKey(endUserIdFilter, target.id);
        notify({ type: "success", message: t("api_keys_page.deleted_success") });
      } else {
        const response = (await apiKeyEntriesApi.delete({
          id: target.id,
          key: target.id ? undefined : target.key,
          deleteLogs: deleteLogsOnDelete,
        })) as { logs_deleted?: number } | undefined;
        const logsDeleted =
          typeof response?.logs_deleted === "number" ? response.logs_deleted : undefined;
        notify({
          type: "success",
          message:
            deleteLogsOnDelete && typeof logsDeleted === "number"
              ? t("api_keys_page.deleted_success_with_logs", { count: logsDeleted })
              : t("api_keys_page.deleted_success"),
        });
      }
      setDeleteIndex(null);
      setDeleteLogsOnDelete(true);
      await loadEntries();
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("api_keys_page.delete_failed"),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenDelete = (index: number) => {
    setDeleteLogsOnDelete(true);
    setDeleteIndex(index);
  };

  const handleBatchDelete = async () => {
    if (selectedEntries.length === 0) return;
    setSaving(true);
    try {
      for (const entry of selectedEntries) {
        await apiKeyEntriesApi.delete({ id: entry.id, key: entry.id ? undefined : entry.key });
      }
      notify({
        type: "success",
        message: t("api_keys_page.batch_deleted_success", { count: selectedEntries.length }),
      });
      setBatchDeleteOpen(false);
      clearSelection();
      await loadEntries();
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("api_keys_page.delete_failed"),
      });
      await loadEntries();
    } finally {
      setSaving(false);
    }
  };

  /* ─── copy ─── */

  const handleCopy = async (key: string) => {
    if (await copyTextToClipboard(key)) {
      notify({ type: "success", message: t("api_keys_page.copied_toast") });
      return;
    }
    notify({ type: "error", message: t("api_keys_page.copy_failed") });
  };

  const compatibleConfigs = useMemo(() => {
    if (!ccSwitchImportEntry) return [];
    return ccSwitchImportConfigs.filter((config) =>
      ccSwitchConfigMatchesApiKeyPermissions(config, ccSwitchImportEntry),
    );
  }, [ccSwitchImportEntry, ccSwitchImportConfigs]);

  const handleOpenCcSwitchImport = useCallback((entry: ApiKeyEntry) => {
    setCopiedCcSwitchImportConfigId(null);
    setCcSwitchImportEntry(entry);
  }, []);

  const buildImportUrlWithConfig = useCallback(
    (config: CcSwitchImportConfigListItem) => {
      if (!ccSwitchImportEntry) return "";

      const entryGroups = (ccSwitchImportEntry["allowed-channel-groups"] ?? [])
        .map((g) =>
          String(g ?? "")
            .trim()
            .toLowerCase(),
        )
        .filter(Boolean);
      const matchingGroup =
        config.allowedChannelGroups.find((g) => entryGroups.includes(g)) ??
        config.allowedChannelGroups[0] ??
        "";
      const groupItem = channelGroupItems.find(
        (g) =>
          String(g.name ?? "")
            .trim()
            .toLowerCase() === matchingGroup,
      );
      const groupRoutePath = Array.isArray(groupItem?.["path-routes"])
        ? groupItem["path-routes"][0]
        : "";

      return buildCcSwitchImportUrlForConfig({
        apiKey: ccSwitchImportEntry.key,
        baseUrl: auth?.state.apiBase || detectApiBaseFromLocation(),
        config,
        // Presets saved before presets had their own route fall back to the group's path.
        routePath: config.routePath || groupRoutePath || "",
        providerName: ccSwitchImportEntry.name,
        usageLanguage: i18n.language,
      });
    },
    [ccSwitchImportEntry, channelGroupItems, auth, i18n.language],
  );

  const handleImportWithConfig = useCallback(
    (config: CcSwitchImportConfigListItem) => {
      const url = buildImportUrlWithConfig(config);
      if (!url) return;

      openCcSwitchImportUrl(url, {
        onProtocolUnavailable: () =>
          notify({ type: "error", message: t("ccswitch.protocol_unavailable") }),
      });
      setCcSwitchImportEntry(null);
    },
    [buildImportUrlWithConfig, notify, t],
  );

  const handleCopyCcSwitchImportLink = useCallback(
    async (config: CcSwitchImportConfigListItem) => {
      const url = buildImportUrlWithConfig(config);
      if (!url) return;

      if (await copyTextToClipboard(url)) {
        showCopiedCcSwitchImportState(config.id);
        notify({ type: "success", message: t("ccswitch.copy_import_link_success") });
        return;
      }
      notify({ type: "error", message: t("ccswitch.copy_import_link_failed") });
    },
    [buildImportUrlWithConfig, notify, showCopiedCcSwitchImportState, t],
  );

  const handleCopyAgentConfig = useCallback(
    async (entry: { name?: string; models?: readonly string[] }) => {
      try {
        const url = buildAgentConfigImportUrl({
          baseUrl: auth?.state.apiBase || detectApiBaseFromLocation(),
          label: entry.name,
          models: entry.models,
        });
        if (await copyTextToClipboard(url)) {
          notify({ type: "success", message: t("api_keys_page.copy_agentconfig_success") });
          return;
        }
        notify({ type: "error", message: t("api_keys_page.copy_agentconfig_failed") });
      } catch (err) {
        notify({
          type: "error",
          message: t(
            err instanceof AgentConfigLinkError && err.code === "too-large"
              ? "api_keys_page.copy_agentconfig_too_large"
              : "api_keys_page.copy_agentconfig_failed",
          ),
        });
      }
    },
    [auth, notify, t],
  );

  /* ─── column definitions ─── */

  const apiKeyColumns = useMemo(
    () =>
      createApiKeyColumns({
        t,
        onToggleDisable: (index) => void handleToggleDisable(index),
        onViewUsage: handleViewUsage,
        onCopy: (key) => void handleCopy(key),
        onCopyAgentConfig: (entry) =>
          void handleCopyAgentConfig({ name: entry.name, models: entry["allowed-models"] }),
        onImportToCcSwitch: handleOpenCcSwitchImport,
        onRotate: setRotateIndex,
        onEdit: handleOpenEdit,
        onDelete: handleOpenDelete,
        onResetPeriodSpending: (index) => setResetSpendingEntry(entries[index] ?? null),
        onViewResetHistory: (entry) => void handleViewResetHistory(entry),
        resettingPeriodSpendingKey,
        accountScoped: Boolean(endUserIdFilter),
      }),
    [
      endUserIdFilter,
      handleToggleDisable,
      handleViewUsage,
      handleCopy,
      handleCopyAgentConfig,
      handleOpenCcSwitchImport,
      setRotateIndex,
      handleOpenEdit,
      handleOpenDelete,
      handleViewResetHistory,
      t,
      resettingPeriodSpendingKey,
      entries,
    ],
  );

  /* ─── main render ─── */

  const toolbar = (
    <div className="flex flex-wrap justify-end gap-2">
      {endUserIdFilter && !embed ? (
        <Link to="/access/end-users" className={buttonClassName({ variant: "secondary", size: "sm" })}>
          <ArrowLeft size={14} aria-hidden="true" />
          {t("end_users.back_to_users", { defaultValue: "返回用户账号" })}
        </Link>
      ) : null}
      <Button variant="primary" size="sm" onClick={handleOpenCreate}>
        <Plus size={14} />
        {t("api_keys_page.create_key")}
      </Button>
      <Button variant="secondary" size="sm" onClick={() => void loadEntries()} disabled={loading}>
        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
        {t("api_keys_page.refresh")}
      </Button>
    </div>
  );

  const tableBody = endUserIdFilter ? (
    <div className={embed ? "flex min-h-0 flex-1 flex-col" : "space-y-3 md:flex md:min-h-0 md:flex-1 md:flex-col"}>
      <OwnedApiKeysTable
        t={t}
        keys={ownedKeys}
        busyKeyId={resettingPeriodSpendingKey}
        busy={saving}
        loading={loading} fill frame={!embed} error={loadError} onRetry={() => void loadEntries()}
        canDelete={() => ownedKeys.length > 1}
        actions={{
          onToggleDisabled: (key) => {
            const index = entries.findIndex((entry) => entry.id === key.id);
            if (index >= 0) void handleToggleDisable(index);
          },
          onCopy: (key) => {
            if (key.key) void handleCopy(key.key);
          },
          onCopyAgentConfig: (key) => {
            const entry = entries.find((item) => (key.id && item.id === key.id) || item.key === key.key);
            void handleCopyAgentConfig({
              name: entry?.name || key.name,
              models: entry?.["allowed-models"],
            });
          },
          onRotate: (key) => {
            const index = entries.findIndex((entry) => entry.id === key.id);
            if (index >= 0) setRotateIndex(index);
          },
          onEdit: (key) => {
            const index = entries.findIndex((entry) => entry.id === key.id);
            if (index >= 0) handleOpenEdit(index);
          },
          onResetPeriodSpending: (key) => {
            const entry = entries.find((item) => item.id === key.id);
            if (entry) setResetSpendingEntry(entry);
          },
          onViewResetHistory: (key) => {
            const entry = entries.find((item) => item.id === key.id);
            if (entry) void handleViewResetHistory(entry);
          },
          onDelete: (key) => {
            const index = entries.findIndex((entry) => entry.id === key.id);
            if (index >= 0) handleOpenDelete(index);
          },
        }}
      />
    </div>
  ) : (
    // 表格自己 fill（h-full + flex-1），直接放进卡片或嵌入区的 flex 列里就能撑满；
    // 加载、空、出错都在同一个框里。勾选后表头换成选择条，批量删除在选择条上。
    <DataGrid<ApiKeyEntry>
      id="api-keys"
      label={t("api_keys_page.table_caption")}
      fill
      rows={entries}
      columns={apiKeyColumns}
      rowKey={(row) => row.key}
      loading={loading}
      error={loadError}
      onRetry={() => void loadEntries()}
      empty={{
        icon: <KeyRound aria-hidden="true" />,
        title: t("api_keys_page.no_keys"),
        description: t("api_keys_page.no_keys_desc"),
      }}
      selectable
      selectedKeys={selectedKeys}
      onSelectedKeysChange={setSelectedKeys}
      selectionActions={() => (
        <Button
          variant="secondary-danger"
          size="xs"
          onClick={() => setBatchDeleteOpen(true)}
          disabled={saving}
        >
          <Trash2 size={12} />
          {t("api_keys_page.batch_delete")}
        </Button>
      )}
      rowClassName={(row) => (row.disabled ? "opacity-50" : undefined)}
    />
  );

  return (
    <div data-page-fill="md" className={embed ? "flex h-full min-h-0 flex-col" : "flex flex-1 flex-col"}>
      {embed ? (
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 items-center justify-end px-6 pt-3">{toolbar}</div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 pt-3 pb-6">{tableBody}</div>
        </div>
      ) : (
        <Card
          flat
          className="md:flex md:min-h-0 md:flex-1 md:flex-col"
          bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
          title={
            endUserIdFilter
              ? t("end_users.manage_keys_title", { defaultValue: "用户 API 密钥" })
              : t("api_keys_page.title")
          }
          description={
            endUserIdFilter
              ? t("end_users.manage_keys_desc", {
                  defaultValue: "管理该用户账号下的全部 API 密钥（限额、权限、启停等）。",
                })
              : t("api_keys_page.description")
          }
          actions={toolbar}
        >
          {tableBody}
        </Card>
      )}

      {endUserIdFilter ? (
        <>
          <OwnedApiKeyQuotaModal
            t={t}
            open={showCreate}
            mode="create"
            value={{ name: form.name, periods: form.periodSpending }}
            accountLimits={accountPeriodSpendingLimits}
            saving={saving}
            serverError={quotaFormError}
            onChange={(next) =>
              setForm((current) => ({
                ...current,
                name: next.name,
                periodSpending: next.periods,
              }))
            }
            onClose={() => {
              setShowCreate(false);
              setQuotaFormError("");
            }}
            onSubmit={() => void handleCreate()}
          />
          <OwnedApiKeyEditModal
            t={t}
            open={editIndex !== null}
            keyId={editIndex === null ? undefined : entries[editIndex]?.id}
            value={{ name: form.name, periods: form.periodSpending }}
            accountLimits={accountPeriodSpendingLimits}
            saving={saving}
            serverError={quotaFormError}
            onChange={(next) =>
              setForm((current) => ({
                ...current,
                name: next.name,
                periodSpending: next.periods,
              }))
            }
            onClose={() => {
              setEditIndex(null);
              setQuotaFormError("");
            }}
            onSubmit={() => void handleEdit()}
          />
        </>
      ) : (
        <>
          <ApiKeyFormModal
            t={t}
            open={showCreate}
            editMode={false}
            saving={saving}
            form={form}
            setForm={setForm}
            permissionProfileOptions={permissionProfileOptions}
            onClose={() => setShowCreate(false)}
            onSubmit={handleCreate}
            regenerateKey={() => setForm((prev) => ({ ...prev, key: generateApiKey() }))}
          />
          <ApiKeyFormModal
            t={t}
            open={editIndex !== null}
            editMode
            saving={saving}
            form={form}
            setForm={setForm}
            originalKey={editIndex === null ? undefined : entries[editIndex]?.key}
            permissionProfileOptions={permissionProfileOptions}
            onClose={() => setEditIndex(null)}
            onSubmit={handleEdit}
            regenerateKey={() => setForm((prev) => ({ ...prev, key: generateApiKey() }))}
          />
        </>
      )}

      <ConfirmModal
        open={rotateIndex !== null}
        onClose={() => setRotateIndex(null)}
        title={t("end_users.rotate_key_title", { defaultValue: "轮换 API 密钥" })}
        description={t("end_users.rotate_key_desc", {
          defaultValue: "轮换后旧密钥会立即失效。新密钥只展示一次，请立即复制并更新调用方。",
        })}
        // 轮换换的是凭证、Key 本身还在，属于「可恢复但影响大」：琥珀色 + 轮换图标，不用删除的红色垃圾桶。
        variant="warning"
        icon={<RotateCw />}
        subject={rotateIndex === null ? null : <ApiKeySubject entry={entries[rotateIndex]} />}
        confirmText={t("end_users.rotate_key", { defaultValue: "轮换密钥" })}
        busy={saving}
        onConfirm={() => void handleRotate()}
      />

      <SecretRevealModal
        open={Boolean(createdSecretOnce)}
        onClose={() => setCreatedSecretOnce(null)}
        title={t("end_users.copy_secret", { defaultValue: "请立即复制 API Key" })}
        secret={createdSecretOnce ?? ""}
        secretLabel={t("api_keys_page.form_key_label")}
        warning={t("end_users.copy_secret_hint")}
      />

      <DeleteApiKeyModal
        t={t}
        entry={deleteIndex === null ? null : (entries[deleteIndex] ?? null)}
        open={deleteIndex !== null}
        saving={saving}
        deleteLogsOnDelete={deleteLogsOnDelete}
        onDeleteLogsChange={setDeleteLogsOnDelete}
        allowDeleteLogs={!endUserIdFilter}
        onClose={() => {
          setDeleteIndex(null);
          setDeleteLogsOnDelete(true);
        }}
        onConfirm={handleDelete}
      />

      <DeleteApiKeyModal
        t={t}
        entry={null}
        selectedCount={selectedEntries.length}
        open={batchDeleteOpen}
        saving={saving}
        deleteLogsOnDelete={false}
        onDeleteLogsChange={() => undefined}
        onClose={() => setBatchDeleteOpen(false)}
        onConfirm={handleBatchDelete}
      />

      <CcSwitchImportCardList
        open={ccSwitchImportEntry !== null}
        configs={compatibleConfigs}
        copiedConfigId={copiedCcSwitchImportConfigId}
        onCopyLink={(config) => void handleCopyCcSwitchImportLink(config)}
        onSelect={handleImportWithConfig}
        onClose={() => {
          setCcSwitchImportEntry(null);
          setCopiedCcSwitchImportConfigId(null);
        }}
      />

      <ApiKeyResetHistoryModal
        open={resetHistoryEntry !== null}
        onClose={() => {
          setResetHistoryEntry(null);
          setResetHistoryEvents([]);
        }}
        keyName={resetHistoryEntry?.name?.trim() || t("api_keys_page.unnamed")}
        maskedKey={resetHistoryEntry ? maskApiKey(resetHistoryEntry.key) : ""}
        loading={resetHistoryLoading}
        events={resetHistoryEvents}
      />

      <ApiKeyPeriodQuotaResetModal
        entry={resetSpendingEntry}
        endUserId={endUserIdFilter}
        busyKey={resettingPeriodSpendingKey}
        onBusyKeyChange={setResettingPeriodSpendingKey}
        onClose={() => setResetSpendingEntry(null)}
        onReset={loadEntries}
      />

      <ApiKeyUsageDialogs view={usageView} maskedKey={usageViewKey ? maskApiKey(usageViewKey) : ""} />
    </div>
  );
}
ResetModal
        entry={resetSpendingEntry}
        endUserId={endUserIdFilter}
        busyKey={resettingPeriodSpendingKey}
        onBusyKeyChange={setResettingPeriodSpendingKey}
        onClose={() => setResetSpendingEntry(null)}
        onReset={loadEntries}
      />

      <ApiKeyUsageDialogs view={usageView} maskedKey={usageViewKey ? maskApiKey(usageViewKey) : ""} />
    </div>
  );
}
