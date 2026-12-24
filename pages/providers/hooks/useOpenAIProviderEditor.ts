import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  apiCallApi,
  carryRawRecord,
  getApiCallErrorMessage,
  providersApi,
} from "@code-proxy/api-client";
import type { ApiCallResult, OpenAIProvider } from "@code-proxy/api-client";
import { useToast } from "@code-proxy/ui";
import { coolingOverrideField } from "@features/channel-cooling";
import { invalidateConfiguredModelAvailability } from "@features/model-availability";
import { keyValueEntriesToRecord } from "../KeyValueInputList";
import { createEmptyModelEntry } from "../ModelInputList";
import { setCachedData } from "../provider-cache";
import {
  buildModelsEndpoint,
  buildOpenAIDraft,
  commitModelEntries,
  normalizeDiscoveredModels,
  type OpenAIDraft,
} from "../providers-helpers";

interface UseOpenAIProviderEditorArgs {
  openaiProviders: OpenAIProvider[];
  setOpenaiProviders: React.Dispatch<React.SetStateAction<OpenAIProvider[]>>;
  refreshAll: () => Promise<void>;
  startRefreshTransition: (action: () => void) => void;
  afterClose: () => void;
}

export function useOpenAIProviderEditor({
  openaiProviders,
  setOpenaiProviders,
  refreshAll,
  startRefreshTransition,
  afterClose,
}: UseOpenAIProviderEditorArgs) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [editOpenAIOpen, setEditOpenAIOpen] = useState(false);
  const [editOpenAIIndex, setEditOpenAIIndex] = useState<number | null>(null);
  const [openaiDraft, setOpenaiDraft] = useState<OpenAIDraft>(() => buildOpenAIDraft(null));
  const [openaiDraftError, setOpenaiDraftError] = useState<string | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<{ id: string; owned_by?: string }[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [discoverSelected, setDiscoverSelected] = useState<Set<string>>(new Set());

  const closeOpenAIEditor = useCallback(() => {
    setEditOpenAIOpen(false);
    afterClose();
  }, [afterClose]);

  const openOpenAIEditor = useCallback(
    (index: number | null) => {
      const current = index === null ? null : (openaiProviders[index] ?? null);
      setEditOpenAIIndex(index);
      setOpenaiDraft(buildOpenAIDraft(current));
      setOpenaiDraftError(null);
      setDiscoveredModels([]);
      setDiscoverSelected(new Set());
      setEditOpenAIOpen(true);
    },
    [openaiProviders],
  );

  const commitOpenAIDraft = useCallback((): OpenAIProvider | null => {
    const name = openaiDraft.name.trim();
    const baseUrl = openaiDraft.baseUrl.trim();
    if (!name) {
      setOpenaiDraftError(t("providers.name_error"));
      return null;
    }
    if (!baseUrl) {
      setOpenaiDraftError(t("providers.base_url_error"));
      return null;
    }

    const headers = keyValueEntriesToRecord(openaiDraft.headersEntries);
    const priorityText = openaiDraft.priorityText.trim();
    const priority = priorityText !== "" ? Number(priorityText) : undefined;
    if (priority !== undefined && !Number.isFinite(priority)) {
      setOpenaiDraftError(t("providers.priority_error"));
      return null;
    }

    const apiKeyEntries = openaiDraft.apiKeyEntries
      .map((entry) => {
        const apiKey = entry.apiKey.trim();
        if (!apiKey) return null;
        const entryHeaders = keyValueEntriesToRecord(entry.headersEntries);
        const proxyUrl = entry.proxyUrl.trim();
        const proxyId = entry.proxyId.trim();
        return {
          ...(entry.channelId?.trim() ? { id: entry.channelId.trim() } : {}),
          apiKey,
          ...(entry.disabled ? { disabled: true } : {}),
          ...(proxyUrl ? { proxyUrl } : {}),
          ...(proxyId ? { proxyId } : {}),
          ...(entryHeaders ? { headers: entryHeaders } : {}),
        };
      })
      .filter(Boolean) as OpenAIProvider["apiKeyEntries"];

    const modelCommit = commitModelEntries(openaiDraft.modelEntries);
    if (modelCommit.error) {
      setOpenaiDraftError(modelCommit.error);
      return null;
    }

    setOpenaiDraftError(null);

    return {
      ...(openaiDraft.id.trim() ? { id: openaiDraft.id.trim() } : {}),
      name,
      ...(openaiDraft.disabled ? { disabled: true } : {}),
      baseUrl,
      ...(openaiDraft.prefix.trim() ? { prefix: openaiDraft.prefix.trim() } : {}),
      ...(headers ? { headers } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(openaiDraft.testModel.trim() ? { testModel: openaiDraft.testModel.trim() } : {}),
      ...(modelCommit.models ? { models: modelCommit.models } : {}),
      ...(apiKeyEntries?.length ? { apiKeyEntries } : {}),
      ...coolingOverrideField(openaiDraft.coolingMode),
      ...(openaiDraft.codexToolBridge ? { codexToolBridge: true } : {}),
    };
  }, [openaiDraft, t]);

  const saveOpenAIDraft = useCallback(async () => {
    try {
      const value = commitOpenAIDraft();
      if (!value) return;

      const index = editOpenAIIndex;
      const next =
        index === null
          ? [...openaiProviders, value]
          : openaiProviders.map((provider, providerIndex) =>
              // 表单交出的是新对象，后端原始记录（含 codex-tool-bridge 等没建模的字段）在旧项上。
              providerIndex === index ? carryRawRecord(value, provider) : provider,
            );
      setOpenaiProviders(next);
      setCachedData("openai", next);
      await providersApi.saveOpenAIProviders(next);
      invalidateConfiguredModelAvailability();
      notify({ type: "success", message: t("providers.saved") });
      closeOpenAIEditor();
      startRefreshTransition(() => void refreshAll());
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("providers.save_failed"),
      });
    }
  }, [
    closeOpenAIEditor,
    commitOpenAIDraft,
    editOpenAIIndex,
    notify,
    openaiProviders,
    refreshAll,
    setOpenaiProviders,
    startRefreshTransition,
    t,
  ]);

  const deleteOpenAIProvider = useCallback(
    async (index: number) => {
      const entry = openaiProviders[index];
      if (!entry) return;
      try {
        await providersApi.deleteOpenAIProvider(entry.name);
        invalidateConfiguredModelAvailability();
        setOpenaiProviders((prev) => {
          const next = prev.filter((_, itemIndex) => itemIndex !== index);
          setCachedData("openai", next);
          return next;
        });
        notify({ type: "success", message: t("providers.deleted") });
      } catch (err: unknown) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("providers.delete_failed"),
        });
      }
    },
    [notify, openaiProviders, setOpenaiProviders, t],
  );

  const toggleOpenAIKeyEntryEnabled = useCallback(
    async (providerIndex: number, entryIndex: number, enabled: boolean) => {
      const provider = openaiProviders[providerIndex];
      const entry = provider?.apiKeyEntries?.[entryIndex];
      if (!provider || !entry) return;

      const prev = openaiProviders;
      const next = prev.map((item, itemIndex) => {
        if (itemIndex !== providerIndex) return item;
        return carryRawRecord(
          {
            ...item,
            apiKeyEntries: (item.apiKeyEntries ?? []).map((keyEntry, keyIndex) =>
              keyIndex === entryIndex
                ? { ...keyEntry, ...(enabled ? { disabled: undefined } : { disabled: true }) }
                : keyEntry,
            ),
          },
          item,
        );
      });

      setOpenaiProviders(next);
      setCachedData("openai", next);
      try {
        await providersApi.saveOpenAIProviders(next);
        invalidateConfiguredModelAvailability();
        notify({
          type: "success",
          message: enabled ? t("providers.toggle_enabled") : t("providers.toggle_disabled"),
        });
        startRefreshTransition(() => void refreshAll());
      } catch (err: unknown) {
        setOpenaiProviders(prev);
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("providers.update_failed"),
        });
      }
    },
    [notify, openaiProviders, refreshAll, setOpenaiProviders, startRefreshTransition, t],
  );

  const discoverModels = useCallback(async () => {
    const baseUrl = openaiDraft.baseUrl.trim();
    if (!baseUrl) {
      notify({ type: "info", message: t("providers.fill_base_url_first") });
      return;
    }

    setDiscovering(true);
    setDiscoveredModels([]);
    setDiscoverSelected(new Set());
    try {
      const endpoint = buildModelsEndpoint(baseUrl);
      const providerHeaders = keyValueEntriesToRecord(openaiDraft.headersEntries) ?? {};
      const firstEntry = openaiDraft.apiKeyEntries.find((entry) => entry.apiKey.trim());
      const keyHeaders = firstEntry
        ? (keyValueEntriesToRecord(firstEntry.headersEntries) ?? {})
        : {};

      const headers: Record<string, string> = { ...providerHeaders, ...keyHeaders };
      const hasAuthHeader = Object.keys(headers).some((key) => key.toLowerCase() === "authorization");
      const firstKey = firstEntry?.apiKey.trim();
      if (!hasAuthHeader && firstKey) {
        headers.Authorization = `Bearer ${firstKey}`;
      }

      const result: ApiCallResult = await apiCallApi.request({
        method: "GET",
        url: endpoint,
        header: Object.keys(headers).length ? headers : undefined,
      });
      if (result.statusCode < 200 || result.statusCode >= 300) {
        throw new Error(getApiCallErrorMessage(result));
      }
      const list = normalizeDiscoveredModels(result.body ?? result.bodyText);
      setDiscoveredModels(list);
      setDiscoverSelected(new Set(list.map((model) => model.id)));
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("providers.fetch_models_failed"),
      });
    } finally {
      setDiscovering(false);
    }
  }, [notify, openaiDraft.apiKeyEntries, openaiDraft.baseUrl, openaiDraft.headersEntries, t]);

  const applyDiscoveredModels = useCallback(() => {
    const selected = new Set(discoverSelected);
    const picked = discoveredModels.filter((model) => selected.has(model.id));
    if (picked.length === 0) {
      notify({ type: "info", message: t("providers.no_models_selected") });
      return;
    }

    const current = openaiDraft.modelEntries;
    const seen = new Set(current.map((model) => model.name.trim().toLowerCase()).filter(Boolean));
    const merged = [...current];
    for (const model of picked) {
      const key = model.id.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...createEmptyModelEntry(), name: model.id });
    }

    setOpenaiDraft((prev) => ({ ...prev, modelEntries: merged }));
    notify({ type: "success", message: t("providers.models_merged") });
  }, [discoverSelected, discoveredModels, notify, openaiDraft.modelEntries, t]);

  const toggleOpenAIProviderEnabled = useCallback(
    async (providerIndex: number, enabled: boolean) => {
      const provider = openaiProviders[providerIndex];
      if (!provider) return;

      try {
        await providersApi.patchOpenAIProviderDisabled(providerIndex, !enabled);
        // Re-fetch from server to get authoritative state
        const latest = await providersApi.getOpenAIProviders();
        invalidateConfiguredModelAvailability();
        setOpenaiProviders(latest);
        setCachedData("openai", latest);
        notify({
          type: "success",
          message: enabled ? t("providers.toggle_enabled") : t("providers.toggle_disabled"),
        });
      } catch (err: unknown) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("providers.update_failed"),
        });
      }
    },
    [notify, openaiProviders, setOpenaiProviders, t],
  );

  return {
    editOpenAIOpen,
    editOpenAIIndex,
    openaiDraft,
    setOpenaiDraft,
    openaiDraftError,
    discoveredModels,
    discovering,
    discoverSelected,
    setDiscoverSelected,
    closeOpenAIEditor,
    openOpenAIEditor,
    saveOpenAIDraft,
    deleteOpenAIProvider,
    toggleOpenAIProviderEnabled,
    toggleOpenAIKeyEntryEnabled,
    discoverModels,
    applyDiscoveredModels,
  };
}
