import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Plus, Trash2 } from "@code-proxy/ui/icons";
import {
  Button,
  ConfirmModal,
  DataGrid,
  FilterBar,
  PageHeader,
  RefreshButton,
  type SearchableSelectOption,
  useToast,
} from "@code-proxy/ui";
import { apiClient } from "@code-proxy/api-client";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { CatalogSyncButton } from "./components/CatalogSyncButton";
import { ModelFormModal } from "./components/ModelFormModal";
import { ModelTestModal } from "./components/ModelTestModal";
import { ModelsPageTabs } from "./components/ModelsPageTabs";
import { ModelsSummary } from "./components/ModelsSummary";
import { OwnerFormModal } from "./components/OwnerFormModal";
import { OwnersModal } from "./components/OwnersModal";
import { useModelColumns } from "./hooks/useModelColumns";
import { useModelFilters } from "./hooks/useModelFilters";
import { useModelTestRunner } from "./hooks/useModelTestRunner";
import { announceSavedModel } from "./pricingResyncFeedback";
import {
  invalidateConfiguredModelAvailability,
  loadConfiguredModelAvailability,
  loadModelPathAvailability,
} from "@features/model-availability";
import type {
  ModelFormState,
  ModelItem,
  ModelOwnerPreset,
  ModelScope,
  OwnerFormState,
} from "./types";
import {
  buildOwnerPresetDrafts,
  emptyForm,
  emptyOwnerForm,
  fetchModelConfigs,
  fetchModelsPageTotalCost,
  fetchOwnerPresets,
  getModelsPageSnapshot,
  hasModelPricingData as hasPricing,
  mergeConfiguredModelAvailability,
  normalizeOwnerPresetItems,
  normalizeOwnerValue,
  patchModelsPageSnapshot,
  saveModelConfig,
  setModelsPageSnapshot,
  toFormState,
  toOwnerFormState,
} from "./modelsUtils";
import { useModelsPageTabs } from "./hooks/useModelsPageTabs";
import { VirtualModelsPanel } from "./virtual-models/VirtualModelsPanel";

export function ModelsPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const auth = useOptionalAuth();
  const canManageOpenRouterSync = auth ? auth.can("system.config.read") : true;

  const initialActiveSnapshot = getModelsPageSnapshot("active");
  const [models, setModels] = useState<ModelItem[]>(() => initialActiveSnapshot?.models ?? []);
  // Only block the table with skeleton when we have nothing to paint yet.
  const [loading, setLoading] = useState(() => !initialActiveSnapshot);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [totalCost, setTotalCost] = useState(() => initialActiveSnapshot?.totalCost ?? 0);
  const [form, setForm] = useState<ModelFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const { activeTab, modelScope, selectTab, virtualModelsSupported } = useModelsPageTabs();
  const [ownerPresets, setOwnerPresets] = useState<ModelOwnerPreset[]>(
    () => initialActiveSnapshot?.ownerPresets ?? [],
  );
  const libraryOwners = useMemo(
    () => buildOwnerPresetDrafts(models, ownerPresets),
    [models, ownerPresets],
  );
  const filters = useModelFilters(models, libraryOwners);
  const { owner: ownerFilter, setOwner: setOwnerFilter } = filters;
  const [ownersOpen, setOwnersOpen] = useState(false);
  const [ownerForm, setOwnerForm] = useState<OwnerFormState | null>(null);
  const [deleteOwnerTarget, setDeleteOwnerTarget] = useState<ModelOwnerPreset | null>(null);
  const [savingOwnerPresets, setSavingOwnerPresets] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ModelItem | null>(null);
  const [bulkDeleteTargetIds, setBulkDeleteTargetIds] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingModelId, setTogglingModelId] = useState<string | null>(null);
  const togglingRef = useRef(false);
  const modelTest = useModelTestRunner();
  const [selectedModelIds, setSelectedModelIds] = useState<Set<string>>(() => new Set());
  const [modelIdSuggestionsOpen, setModelIdSuggestionsOpen] = useState(false);
  const loadSeqRef = useRef(0);
  const modelsRef = useRef(models);
  const ownerPresetsRef = useRef(ownerPresets);
  const totalCostRef = useRef(totalCost);
  // Keep last path-availability rows per scope so soft refresh does not drop path-only models.
  const pathItemsByScopeRef = useRef<
    Record<ModelScope, import("@features/model-availability").ModelPathAvailabilityItem[]>
  >({
    active: [],
    library: [],
  });
  // Last configured-availability for the active tab. Secondary path merge must
  // re-apply scoped AllowedModels; passing null re-adds path-only blocked models.
  const lastAvailabilityRef = useRef<
    import("@features/model-availability").ConfiguredModelAvailability | null
  >(null);
  // After first successful paint (or warm snapshot), keep refreshes non-blocking.
  const warmPaintByScopeRef = useRef<Record<ModelScope, boolean>>({
    active: Boolean(initialActiveSnapshot),
    library: Boolean(getModelsPageSnapshot("library")),
  });
  // Avoid re-fetching total cost on every tab switch when we already have a value this session.
  const totalCostLoadedRef = useRef(Boolean(initialActiveSnapshot?.hasTotalCost));

  useEffect(() => {
    modelsRef.current = models;
  }, [models]);
  useEffect(() => {
    ownerPresetsRef.current = ownerPresets;
  }, [ownerPresets]);
  useEffect(() => {
    totalCostRef.current = totalCost;
  }, [totalCost]);

  const applyScopeSnapshot = useCallback((scope: ModelScope) => {
    const snapshot = getModelsPageSnapshot(scope);
    if (!snapshot) return false;
    setModels(snapshot.models);
    setOwnerPresets(snapshot.ownerPresets);
    if (snapshot.hasTotalCost) {
      setTotalCost(snapshot.totalCost);
      totalCostLoadedRef.current = true;
    }
    warmPaintByScopeRef.current[scope] = true;
    return true;
  }, []);

  const loadModels = useCallback(
    async (options?: { force?: boolean }) => {
      const scope = modelScope;
      const seq = ++loadSeqRef.current;
      const isActive = () => loadSeqRef.current === seq;

      // Soft-refresh when we already painted this scope (in-memory list or session snapshot).
      const hasExisting =
        warmPaintByScopeRef.current[scope] ||
        modelsRef.current.length > 0 ||
        Boolean(getModelsPageSnapshot(scope));
      if (hasExisting) {
        setRefreshing(true);
        setLoading(false);
      } else {
        setLoading(true);
        setRefreshing(false);
      }

      try {
        // Critical path only: configs + owner presets + (active) configured availability.
        // Path availability and usage totals are secondary and must not block first paint.
        const [data, presets, availability] = await Promise.all([
          fetchModelConfigs(scope),
          fetchOwnerPresets(),
          scope === "active" ? loadConfiguredModelAvailability() : Promise.resolve(null),
        ]);
        if (!isActive()) return;
        setLoadError(null);

        if (scope === "active") {
          lastAvailabilityRef.current = availability;
        }

        // Reuse last path items for this scope during soft refresh so path-only rows do not vanish.
        const visibleData = mergeConfiguredModelAvailability(
          data,
          availability,
          pathItemsByScopeRef.current[scope],
        );
        setModels(visibleData);
        setOwnerPresets(presets);
        warmPaintByScopeRef.current[scope] = true;
        setOwnerFilter((current) => {
          if (!current) return "";
          return buildOwnerPresetDrafts(visibleData, presets).some((owner) => owner.value === current)
            ? current
            : "";
        });
        setModelsPageSnapshot(scope, {
          models: visibleData,
          ownerPresets: presets,
          totalCost: totalCostRef.current,
          hasTotalCost: totalCostLoadedRef.current,
        });

        // Secondary: enrich with path-only models without blanking the table.
        // Merge into the current list (not a stale critical snapshot) so in-flight saves/deletes win.
        // Keep last configured-availability so scoped allow-lists still apply.
        void loadModelPathAvailability()
          .then((pathAvailability) => {
            if (!isActive()) return;
            const pathItems = pathAvailability?.items ?? [];
            pathItemsByScopeRef.current[scope] = pathItems;
            if (!pathItems.length) return;
            const current = modelsRef.current;
            const availabilityForMerge =
              scope === "active" ? lastAvailabilityRef.current : null;
            const merged = mergeConfiguredModelAvailability(
              current,
              availabilityForMerge,
              pathItems,
            );
            if (merged.length === current.length) return;
            setModels(merged);
            setModelsPageSnapshot(scope, {
              models: merged,
              ownerPresets: ownerPresetsRef.current,
              totalCost: totalCostRef.current,
              hasTotalCost: totalCostLoadedRef.current,
            });
          })
          .catch(() => {
            // Path availability is best-effort enrichment.
          });

        // Secondary: total cost card — fetch once per session unless forced refresh.
        if (options?.force || !totalCostLoadedRef.current) {
          void fetchModelsPageTotalCost().then((cost) => {
            if (!isActive()) return;
            totalCostLoadedRef.current = true;
            setTotalCost(cost);
            patchModelsPageSnapshot(scope, { totalCost: cost, hasTotalCost: true });
          });
        }
      } catch (err: unknown) {
        if (!isActive()) return;
        // 读不到就在表格里写明原因、给「重试」；已有的行留着（软刷新失败不清空）。
        setLoadError(err instanceof Error ? err.message : t("models_page.load_failed"));
      } finally {
        if (isActive()) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [modelScope, setOwnerFilter, t],
  );

  // When the tab changes, paint that scope's snapshot immediately (if any),
  // then soft-refresh in the background so a warm tab does not flash empty.
  // Cold tabs still show skeleton instead of the previous tab's rows.
  useEffect(() => {
    const hadSnapshot = applyScopeSnapshot(modelScope);
    if (!hadSnapshot && !warmPaintByScopeRef.current[modelScope]) {
      setModels([]);
      setLoading(true);
    }
    void loadModels();
  }, [applyScopeSnapshot, loadModels, modelScope]);

  const selectedModels = useMemo(
    () => models.filter((model) => selectedModelIds.has(model.id)),
    [models, selectedModelIds],
  );
  const selectedModelCount = selectedModels.length;

  useEffect(() => {
    setSelectedModelIds((current) => {
      if (current.size === 0) return current;
      const validIds = new Set(models.map((model) => model.id));
      const next = new Set(Array.from(current).filter((id) => validIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [models]);

  useEffect(() => {
    setSelectedModelIds(new Set());
    setBulkDeleteTargetIds(null);
  }, [activeTab]);

  const totalStats = useMemo(() => {
    const pricedCount = models.filter(hasPricing).length;
    const enabledCount = models.filter((model) => model.enabled).length;
    return { modelCount: models.length, pricedCount, enabledCount };
  }, [models]);

  const ownerModelCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const model of models) {
      const owner = normalizeOwnerValue(model.owned_by);
      if (!owner) continue;
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
    return counts;
  }, [models]);

  const ownerOptions = useMemo<SearchableSelectOption[]>(() => {
    const optionMap = new Map<string, SearchableSelectOption>();
    for (const owner of ownerPresets) {
      if (!owner.enabled) continue;
      const value = normalizeOwnerValue(owner.value);
      if (!value) continue;
      optionMap.set(value, {
        value,
        label: owner.label || value,
        searchText: `${value} ${owner.label} ${owner.description}`,
      });
    }

    for (const model of models) {
      const value = normalizeOwnerValue(model.owned_by);
      if (!value || optionMap.has(value)) continue;
      optionMap.set(value, {
        value,
        label: model.owned_by,
        searchText: model.owned_by,
      });
    }

    const currentOwner = form?.ownedBy ?? "";
    const currentValue = normalizeOwnerValue(currentOwner);
    if (currentValue && !optionMap.has(currentValue)) {
      optionMap.set(currentValue, {
        value: currentValue,
        label: currentOwner.trim(),
        searchText: currentOwner,
      });
    }

    return Array.from(optionMap.values());
  }, [form?.ownedBy, models, ownerPresets]);

  const reusableModelCandidates = useMemo(() => {
    if (!form || form.originalId || activeTab !== "library") return [];
    const modelNeedle = form.id.trim().toLowerCase();
    if (!modelNeedle) return [];
    const seen = new Set<string>();
    return models
      .filter((model) => {
        if (seen.has(model.id)) return false;
        seen.add(model.id);
        const haystack = `${model.id} ${model.owned_by} ${model.description}`.toLowerCase();
        return haystack.includes(modelNeedle);
      })
      .slice(0, 8);
  }, [activeTab, form, models]);

  const showReusableModelCandidates =
    modelIdSuggestionsOpen &&
    reusableModelCandidates.length > 0 &&
    Boolean(form && !form.originalId);

  const openEditModel = useCallback(
    (modelId: string) => {
      const model = models.find((entry) => entry.id === modelId);
      if (model) setForm(toFormState(model));
    },
    [models],
  );

  const openAddModel = useCallback((ownedBy = "") => {
    // 后端给过「手工定价」标记，才有「价格跟随上架价」这个开关。
    const priceAuto = modelsRef.current.some((model) => model.priceLocked !== undefined) || undefined;
    setForm({ ...emptyForm, ownedBy, priceAuto });
    setModelIdSuggestionsOpen(false);
  }, []);

  const updateForm = useCallback((patch: Partial<ModelFormState>) => {
    setForm((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const applyReusableModel = useCallback((model: ModelItem) => {
    const template = toFormState(model);
    setForm((current) =>
      current
        ? {
            ...current,
            id: template.id,
            ownedBy: current.ownedBy || template.ownedBy,
            description: template.description,
            mode: template.mode,
            inputPrice: template.inputPrice,
            outputPrice: template.outputPrice,
            cachedPrice: template.cachedPrice,
            cacheWritePrice: template.cacheWritePrice,
            pricePerCall: template.pricePerCall,
          }
        : current,
    );
    setModelIdSuggestionsOpen(false);
  }, []);

  const handleSave = useCallback(async () => {
    if (!form) return;
    setSaving(true);
    try {
      const saved = await saveModelConfig(form, modelScope);
      const existing = modelsRef.current.find((model) => model.id === (form.originalId ?? saved.id));
      const savedWithCapabilities = existing
        ? {
            ...saved,
            inputModalities: existing.inputModalities,
            outputModalities: existing.outputModalities,
            supportsVision: existing.supportsVision,
            ...(existing.sources?.length ? { sources: existing.sources } : {}),
          }
        : saved;
      const next = [
        ...modelsRef.current.filter((model) => model.id !== (form.originalId ?? saved.id)),
        savedWithCapabilities,
      ].sort((a, b) => a.id.localeCompare(b.id));
      const nextPresets = buildOwnerPresetDrafts([saved], ownerPresetsRef.current);
      setModels(next);
      setOwnerPresets(nextPresets);
      setModelsPageSnapshot(modelScope, {
        models: next,
        ownerPresets: nextPresets,
        totalCost: totalCostRef.current,
        hasTotalCost: totalCostLoadedRef.current,
      });
      setForm(null);
      announceSavedModel({ form, before: existing, notify, t });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("models_page.save_failed"),
      });
    } finally {
      setSaving(false);
    }
  }, [form, modelScope, notify, t]);

  const handleToggleEnabled = useCallback(
    async (model: ModelItem) => {
      // 用 ref 挡连点：回调保持不变，表格不会因为按了一下开关就整张重画。
      if (togglingRef.current) return;
      togglingRef.current = true;
      setTogglingModelId(model.id);
      try {
        const nextForm: ModelFormState = {
          ...toFormState(model),
          enabled: !model.enabled,
        };
        const saved = await saveModelConfig(nextForm, modelScope);
        const next = modelsRef.current.map((entry) =>
          entry.id === model.id
            ? {
                ...entry,
                enabled: saved.enabled,
              }
            : entry,
        );
        setModels(next);
        setModelsPageSnapshot(modelScope, {
          models: next,
          ownerPresets: ownerPresetsRef.current,
          totalCost: totalCostRef.current,
          hasTotalCost: totalCostLoadedRef.current,
        });
        notify({
          type: "success",
          message: saved.enabled
            ? t("models_page.enable_success", { model: model.id })
            : t("models_page.disable_success", { model: model.id }),
        });
      } catch (err: unknown) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("models_page.save_failed"),
        });
      } finally {
        togglingRef.current = false;
        setTogglingModelId(null);
      }
    },
    [modelScope, notify, t],
  );

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/model-configs/${encodeURIComponent(deleteTarget.id)}`);
      invalidateConfiguredModelAvailability();
      const next = modelsRef.current.filter((model) => model.id !== deleteTarget.id);
      setModels(next);
      setModelsPageSnapshot(modelScope, {
        models: next,
        ownerPresets: ownerPresetsRef.current,
        totalCost: totalCostRef.current,
        hasTotalCost: totalCostLoadedRef.current,
      });
      setSelectedModelIds((prev) => {
        if (!prev.has(deleteTarget.id)) return prev;
        const nextSelection = new Set(prev);
        nextSelection.delete(deleteTarget.id);
        return nextSelection;
      });
      setDeleteTarget(null);
      notify({ type: "success", message: t("models_page.delete_saved") });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("models_page.delete_failed"),
      });
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, modelScope, notify, t]);

  const handleBulkDelete = useCallback(async () => {
    if (!bulkDeleteTargetIds || bulkDeleteTargetIds.length === 0) return;
    const ids = [...bulkDeleteTargetIds];
    setDeleting(true);
    try {
      for (const modelId of ids) {
        await apiClient.delete(`/model-configs/${encodeURIComponent(modelId)}`);
      }
      invalidateConfiguredModelAvailability();
      const deletedIds = new Set(ids);
      const next = modelsRef.current.filter((model) => !deletedIds.has(model.id));
      setModels(next);
      setModelsPageSnapshot(modelScope, {
        models: next,
        ownerPresets: ownerPresetsRef.current,
        totalCost: totalCostRef.current,
        hasTotalCost: totalCostLoadedRef.current,
      });
      setSelectedModelIds((current) => {
        const nextSelection = new Set(current);
        for (const modelId of ids) nextSelection.delete(modelId);
        return nextSelection;
      });
      setBulkDeleteTargetIds(null);
      notify({
        type: "success",
        message: t("models_page.delete_selected_models_success", { count: ids.length }),
      });
    } catch (err: unknown) {
      notify({
        type: "error",
        message: err instanceof Error ? err.message : t("models_page.delete_failed"),
      });
    } finally {
      setDeleting(false);
    }
  }, [bulkDeleteTargetIds, modelScope, notify, t]);

  const persistOwnerPresets = useCallback(
    async (nextPresets: ModelOwnerPreset[]) => {
      const deduped = normalizeOwnerPresetItems(nextPresets);
      setSavingOwnerPresets(true);
      try {
        await apiClient.put("/model-owner-presets", { items: deduped });
        setOwnerPresets(deduped);
        patchModelsPageSnapshot(modelScope, { ownerPresets: deduped });
        notify({ type: "success", message: t("models_page.owner_presets_saved") });
        return true;
      } catch (err: unknown) {
        notify({
          type: "error",
          message: err instanceof Error ? err.message : t("models_page.owner_presets_save_failed"),
        });
        return false;
      } finally {
        setSavingOwnerPresets(false);
      }
    },
    [modelScope, notify, t],
  );

  const updateOwnerForm = useCallback((patch: Partial<OwnerFormState>) => {
    setOwnerForm((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const saveOwnerForm = useCallback(async () => {
    if (!ownerForm) return;
    const value = normalizeOwnerValue(ownerForm.value);
    const label = ownerForm.label.trim() || value;
    if (!value || !label) return;

    const nextOwner: ModelOwnerPreset = {
      value,
      label,
      description: ownerForm.description.trim(),
      enabled: ownerForm.enabled,
      modelCount: ownerForm.originalValue
        ? (ownerModelCounts.get(ownerForm.originalValue) ?? 0)
        : 0,
    };

    const withoutOriginal = ownerPresets.filter(
      (owner) => owner.value !== (ownerForm.originalValue ?? value) && owner.value !== value,
    );
    const saved = await persistOwnerPresets([...withoutOriginal, nextOwner]);
    if (saved) {
      setOwnerForm(null);
      setOwnerFilter((current) => (current === ownerForm.originalValue ? value : current));
    }
  }, [ownerForm, ownerModelCounts, ownerPresets, persistOwnerPresets, setOwnerFilter]);

  const deleteOwnerPreset = useCallback(async () => {
    if (!deleteOwnerTarget) return;
    const saved = await persistOwnerPresets(
      ownerPresets.filter((owner) => owner.value !== deleteOwnerTarget.value),
    );
    if (saved) {
      setDeleteOwnerTarget(null);
      setOwnerFilter((current) => (current === deleteOwnerTarget.value ? "" : current));
    }
  }, [deleteOwnerTarget, ownerPresets, persistOwnerPresets, setOwnerFilter]);

  const reloadCatalog = useCallback(() => loadModels({ force: true }), [loadModels]);

  const canDeleteModels = activeTab === "library";
  const toggleModel = useCallback(
    (model: ModelItem) => void handleToggleEnabled(model),
    [handleToggleEnabled],
  );

  const modelColumns = useModelColumns({
    canDeleteModels,
    onEditModel: openEditModel,
    onDeleteModel: setDeleteTarget,
    onToggleEnabled: toggleModel,
    onTestModel: modelTest.open,
    togglingModelId,
  });

  return (
    <section data-page-fill="md" className="flex flex-1 flex-col md:min-h-0 md:overflow-hidden">
      <PageHeader
        title={t("shell.nav_models")}
        description={
          <ModelsSummary
            loading={loading && models.length === 0}
            stats={totalStats}
            totalCost={totalCost}
          />
        }
        actions={
          activeTab === "virtual" ? null : (
            <>
              {activeTab === "library" ? (
                <>
                  {canManageOpenRouterSync ? (
                    <CatalogSyncButton onCatalogChanged={reloadCatalog} />
                  ) : null}
                  <Button variant="secondary" onClick={() => setOwnersOpen(true)}>
                    <Building2 size={16} />
                    {t("models_page.tab_owner_management")}
                  </Button>
                </>
              ) : null}
              <RefreshButton
                onClick={() => void loadModels({ force: true })}
                busy={loading || refreshing}
              />
              <Button variant="primary" onClick={() => openAddModel(ownerFilter)}>
                <Plus size={16} />
                {t("models_page.add_model")}
              </Button>
            </>
          )
        }
      >
        <ModelsPageTabs activeTab={activeTab} onTabChange={selectTab} showVirtual={virtualModelsSupported} />
      </PageHeader>

      {activeTab === "virtual" ? (
        <VirtualModelsPanel />
      ) : (
        <>
          <FilterBar
            className="mb-3"
            search={{
              value: filters.search,
              onChange: filters.setSearch,
              placeholder: t("models_page.search"),
            }}
            filters={filters.fields}
            onClear={filters.clear}
          />
          <DataGrid<ModelItem>
            // 两个标签各记各的列宽和页码；换标签时重新开始。
            key={modelScope}
            id={modelScope === "library" ? "models-library" : "model-configs"}
            label={t("models_page.table_caption")}
            fill
            fitColumns
            rows={filters.filtered}
            columns={modelColumns}
            rowKey={(row) => row.id}
            loading={loading}
            error={loadError}
            onRetry={() => void loadModels({ force: true })}
            // 条件就在表格上方的标签里，空状态只说没找到、给「清除」。
            empty={
              filters.active && models.length > 0
                ? {
                    title: t("models_page.no_results"),
                    action: (
                      <Button size="sm" onClick={filters.clear}>
                        {t("common.grid_clear_filters")}
                      </Button>
                    ),
                  }
                : { title: t("models_page.no_model_data") }
            }
            selectable={canDeleteModels}
            selectedKeys={selectedModelIds}
            onSelectedKeysChange={setSelectedModelIds}
            selectionActions={() => (
              <Button
                variant="secondary-danger"
                size="xs"
                onClick={() => setBulkDeleteTargetIds(selectedModels.map((model) => model.id))}
                disabled={deleting}
              >
                <Trash2 size={12} />
                {t("models_page.delete_selected_models", { count: selectedModelCount })}
              </Button>
            )}
          />
        </>
      )}

      <OwnersModal
        open={ownersOpen}
        owners={libraryOwners}
        counts={ownerModelCounts}
        selected={ownerFilter}
        onClose={() => setOwnersOpen(false)}
        onSelect={(owner) => {
          setOwnerFilter(owner);
          setOwnersOpen(false);
        }}
        onAdd={() => setOwnerForm(emptyOwnerForm)}
        onEdit={(owner) => setOwnerForm(toOwnerFormState(owner))}
        onDelete={setDeleteOwnerTarget}
      />

      <ModelFormModal
        form={form}
        activeTab={activeTab}
        saving={saving}
        ownerOptions={ownerOptions}
        reusableModelCandidates={reusableModelCandidates}
        showReusableModelCandidates={showReusableModelCandidates}
        onClose={() => {
          setForm(null);
          setModelIdSuggestionsOpen(false);
        }}
        onSave={() => void handleSave()}
        onUpdateForm={updateForm}
        onApplyReusableModel={applyReusableModel}
        onSuggestionsOpenChange={setModelIdSuggestionsOpen}
      />

      <OwnerFormModal
        ownerForm={ownerForm}
        saving={savingOwnerPresets}
        onClose={() => setOwnerForm(null)}
        onSave={() => void saveOwnerForm()}
        onUpdateOwnerForm={updateOwnerForm}
      />

      <ConfirmModal
        open={deleteOwnerTarget !== null}
        title={t("models_page.delete_owner_title")}
        description={t("models_page.delete_owner_desc", {
          owner: deleteOwnerTarget?.label ?? "",
          count: deleteOwnerTarget
            ? (ownerModelCounts.get(deleteOwnerTarget.value) ?? deleteOwnerTarget.modelCount ?? 0)
            : 0,
        })}
        confirmText={t("models_page.delete")}
        busy={savingOwnerPresets}
        onClose={() => setDeleteOwnerTarget(null)}
        onConfirm={() => void deleteOwnerPreset()}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("models_page.delete_model_title")}
        description={t("models_page.delete_model_desc", { model: deleteTarget?.id ?? "" })}
        confirmText={t("models_page.delete")}
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />

      <ConfirmModal
        open={bulkDeleteTargetIds !== null}
        title={t("models_page.delete_selected_models_title")}
        description={t("models_page.delete_selected_models_desc", {
          count: bulkDeleteTargetIds?.length ?? 0,
        })}
        confirmText={t("models_page.delete")}
        busy={deleting}
        onClose={() => setBulkDeleteTargetIds(null)}
        onConfirm={() => void handleBulkDelete()}
      />

      <ModelTestModal {...modelTest.modalProps} />
    </section>
  );
}
