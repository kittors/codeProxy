import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { useLocalStorage, useSensitiveDataMasking } from "@code-proxy/ui";
import type { AuthFileItem } from "@code-proxy/api-client";
import { proxiesApi, type ProxyPoolEntry } from "@code-proxy/api-client/endpoints/proxies";
import { LazyAddAccountDialog } from "@features/oauth-login";
import { AuthFileDetailModal } from "./components/AuthFileDetailModal";
import { AuthFilesFilesTab } from "./components/AuthFilesFilesTab";
import { useAuthFilesDataState } from "./hooks/useAuthFilesDataState";
import { useAuthFilesDetailEditors } from "./hooks/useAuthFilesDetailEditors";
import { useAuthFilesFileActions, type AuthFilesUploadResult } from "./hooks/useAuthFilesFileActions";
import { useAuthFilesFilesPresentation } from "./hooks/useAuthFilesFilesPresentation";
import { useAuthFilesListState } from "./hooks/useAuthFilesListState";
import { useAuthFilesModelOwnerGroups } from "./hooks/useAuthFilesModelOwnerGroups";
import { useAuthFilesQuotaState } from "./hooks/useAuthFilesQuotaState";
import { useAuthFilesGroupOverview } from "./hooks/useAuthFilesGroupOverview";
import { useAuthFilesOAuthConfig } from "./hooks/useAuthFilesOAuthConfig";
import { resolveQuotaProvider } from "@features/quota-preview/quota-fetch";
import {
  alignAuthFilesPageSizeToColumns,
  AUTH_FILES_CARD_COLUMNS_KEY,
  AUTH_FILES_FILES_VIEW_MODE_KEY,
  AUTH_FILES_PAGE_SIZE,
  AUTH_FILES_PAGE_SIZE_KEY,
  AUTH_FILE_STATUS_FILTERS,
  DEFAULT_AUTH_FILES_CARD_COLUMNS,
  getActiveCacheTenantId,
  normalizeAuthFilesCardColumns,
  normalizeProviderKey,
  normalizeQuotaAutoRefreshMs,
  readAuthFilesUiState,
  resolveAuthFileStats,
  resolveFileType,
  resolveProviderLabel,
  writeAuthFilesUiState,
  type AuthFileStatusFilter,
  type AuthFilesCardColumns,
  type FilesViewMode,
} from "@code-proxy/domain";
const LazyAuthFilesConfigModal = lazy(() => import("./components/AuthFilesConfigModal").then((m) => ({ default: m.AuthFilesConfigModal })));
const LazyAuthFilesExcludedTab = lazy(() => import("./components/AuthFilesExcludedTab").then((m) => ({ default: m.AuthFilesExcludedTab })));
const LazyAuthFilesAliasTab = lazy(() => import("./components/AuthFilesAliasTab").then((m) => ({ default: m.AuthFilesAliasTab })));
const LazyImportModelsModal = lazy(() => import("./components/ImportModelsModal").then((m) => ({ default: m.ImportModelsModal })));
const LazyAuthFileTagsModal = lazy(() => import("./components/AuthFileTagsModal").then((m) => ({ default: m.AuthFileTagsModal })));
const LazyGroupOverviewModal = lazy(() => import("./components/GroupOverviewModal").then((m) => ({ default: m.GroupOverviewModal })));
const LazySharedAuthFilesPanel = lazy(() => import("./components/SharedAuthFilesPanel").then((m) => ({ default: m.SharedAuthFilesPanel })));
const LazyWarmupPolicyModal = lazy(() => import("./components/WarmupPolicyModal").then((m) => ({ default: m.WarmupPolicyModal })));
import { AuthFilesConfirmModal, type AuthFilesConfirmAction } from "./components/AuthFilesConfirmModal";
import { useAuthFilesWarmup } from "./hooks/useAuthFilesWarmup";
import { useAuthFilesCredentialActions } from "./hooks/useAuthFilesCredentialActions";
import { useAuthFilesSharing } from "./hooks/useAuthFilesSharing";
import { useAddAccountDialogSync } from "./hooks/useAddAccountDialogSync";

export type AuthFilesConfigModalTab = "excluded" | "alias";

export function AuthFilesPage() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  // Account identity fingerprint is auth-file scoped (same as /identity-fingerprint/account
  // RBAC: auth_files.read/write). Must not use platform system.config.read, or ordinary
  // tenants never see the Identity tab even though the API allows them.
  const identityFingerprintEnabled = auth?.can("auth_files.read") ?? true;
  const canReadProxies = auth?.can("proxies.read") ?? true;
  const oauthExcludedEnabled = auth?.state.principal
    ? auth.state.principal.effective_tenant.type === "system"
    : true;
  const [searchParams] = useSearchParams();

  const [configModalTab, setConfigModalTab] = useState<AuthFilesConfigModalTab | null>(null);
  const [configSaving, setConfigSaving] = useState(false);
  const {
    isPending,
    excludedLoading,
    excluded,
    excludedDraft,
    setExcludedDraft,
    excludedNewProvider,
    setExcludedNewProvider,
    excludedUnsupported,
    aliasLoading,
    aliasEditing,
    setAliasEditing,
    aliasNewChannel,
    setAliasNewChannel,
    aliasUnsupported,
    importOpen,
    setImportOpen,
    importChannel,
    importLoading,
    importModels,
    importSearch,
    setImportSearch,
    importSelected,
    setImportSelected,
    importFilteredModels,
    refreshExcluded,
    refreshAlias,
    deleteExcludedProvider,
    addExcludedProvider,
    addAliasChannel,
    deleteAliasChannel,
    saveExcludedAll,
    saveAliasAll,
    openImport,
    applyImport,
  } = useAuthFilesOAuthConfig(
    !oauthExcludedEnabled && configModalTab === "excluded"
      ? "alias"
      : (configModalTab ?? "files"),
  );

  const {
    files,
    setFiles,
    loading,
    refreshingAll,
    usageLoading,
    usageData,
    setUsageData,
    usageIndex,
    loadAll,
    refreshFilesForItems,
    sharingCapability,
    sharedFiles,
  } = useAuthFilesDataState();

  const [confirm, setConfirm] = useState<AuthFilesConfirmAction | null>(null);

  const [filter, setFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<AuthFileStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [cardColumnsRaw, setCardColumns] = useLocalStorage<AuthFilesCardColumns>(
    AUTH_FILES_CARD_COLUMNS_KEY,
    DEFAULT_AUTH_FILES_CARD_COLUMNS,
  );
  const cardColumns = normalizeAuthFilesCardColumns(cardColumnsRaw);
  const [pageSizeRaw, setPageSize] = useLocalStorage<number>(
    AUTH_FILES_PAGE_SIZE_KEY,
    AUTH_FILES_PAGE_SIZE,
  );
  const [filesViewMode, setFilesViewMode] = useLocalStorage<FilesViewMode>(
    AUTH_FILES_FILES_VIEW_MODE_KEY,
    "cards",
  );
  const [masked, setMasked] = useSensitiveDataMasking();
  // Only the card grid needs a page size divisible by the column count; the
  // table view keeps whatever the user picked from the standard options.
  const pageSize =
    filesViewMode === "cards"
      ? alignAuthFilesPageSizeToColumns(pageSizeRaw, cardColumns)
      : pageSizeRaw;
  const [selectedFileNames, setSelectedFileNames] = useState<string[]>([]);
  const [proxyPoolEntries, setProxyPoolEntries] = useState<ProxyPoolEntry[]>(
    [],
  );
  const [tagsEditorFileName, setTagsEditorFileName] = useState<string | null>(
    null,
  );
  const [refreshingCurrentPage, setRefreshingCurrentPage] = useState(false);
  const {
    warmupPolicyModalOpen,
    setWarmupPolicyModalOpen,
    batchWarmupBusy,
    handleBatchWarmup,
  } = useAuthFilesWarmup();
  const isMountedRef = useRef(true);
  const refreshingFilesAndQuotaRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const filesRef = useRef<AuthFileItem[]>(files);
  const previousConfigModalTabRef = useRef<AuthFilesConfigModalTab | null>(
    null,
  );

  useEffect(() => {
    if (cardColumnsRaw !== cardColumns) setCardColumns(cardColumns);
  }, [cardColumns, cardColumnsRaw, setCardColumns]);

  useEffect(() => {
    if (pageSizeRaw !== pageSize) setPageSize(pageSize);
  }, [pageSize, pageSizeRaw, setPageSize]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const {
    detailOpen,
    setDetailOpen,
    detailFile,
    setDetailFile,
    detailLoading,
    detailText,
    detailTab,
    setDetailTab,
    detailTrendWindow,
    setDetailTrendWindow,
    detailTrend,
    detailTrendLoading,
    detailTrendError,
    identityFingerprintDetail,
    identityFingerprintLoading,
    identityFingerprintSaving,
    identityFingerprintError,
    selectIdentityFingerprintProfile,
    useIdentityFingerprintCLIPreferred,
    deleteIdentityFingerprintProfile,
    refreshDetailTrend,
    modelsLoading,
    modelsFileType,
    modelsList,
    modelsError,
    prefixProxyEditor,
    setPrefixProxyEditor,
    channelEditor,
    setChannelEditor,
    codexOAuthAdmissionEditor,
    setCodexOAuthAdmissionEditor,
    codexImageGenerationBridgeEditor,
    setCodexImageGenerationBridgeEditor,
    xaiEndpointEditor,
    setXAIEndpointEditor,
    loadModelsForDetail,
    openDetail,
    prefixProxyDirty,
    codexOAuthAdmissionDirty,
    codexImageGenerationBridgeDirty,
    xaiEndpointDirty,
    savePrefixProxy,
    saveChannelEditor,
    saveCodexOAuthAdmission,
    saveCodexImageGenerationBridge,
    saveXAIEndpoint,
  } = useAuthFilesDetailEditors(loadAll, setFiles, identityFingerprintEnabled);

  const {
    modelOwnerGroupsLoading,
    modelOwnerGroups,
    modelOwnerByAuthGroup,
    setModelOwnerForAuthGroup,
    loadModelOwnerGroups,
  } = useAuthFilesModelOwnerGroups();

  const {
    uploading,
    uploadProgress,
    deletingAll,
    batchStatusUpdating,
    statusUpdating,
    tagSavingByName,
    downloadAuthFile,
    handleDownloadSelection,
    handleUpload,
    handleDeleteSelection,
    handleSetSelectionDisabled,
    setFileEnabled,
    saveAuthFileTags,
  } = useAuthFilesFileActions({
    loadAll,
    fileInputRef,
    detailFile,
    setDetailFile,
    setDetailOpen,
    setFiles,
    setSelectedFileNames,
  });

  useEffect(() => {
    // DashboardLayout remounts on tenant switch; pin to the active cache tenant
    // so file-group / status / search / page never leak across tenants.
    const state = readAuthFilesUiState(getActiveCacheTenantId());
    if (!state) return;
    if (typeof state.filter === "string") setFilter(state.filter);
    if (typeof state.tagFilter === "string") setTagFilter(state.tagFilter);
    if (
      typeof state.statusFilter === "string" &&
      AUTH_FILE_STATUS_FILTERS.includes(state.statusFilter)
    ) {
      setStatusFilter(state.statusFilter);
    }
    if (typeof state.search === "string") setSearch(state.search);
    if (typeof state.page === "number" && Number.isFinite(state.page))
      setPage(Math.max(1, Math.round(state.page)));
  }, []);

  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    if (requestedTab === "excluded" || requestedTab === "alias") {
      setConfigModalTab(
        requestedTab === "excluded" && !oauthExcludedEnabled
          ? "alias"
          : requestedTab,
      );
      return;
    }
    if (requestedTab === "files") {
      setConfigModalTab(null);
    }
  }, [oauthExcludedEnabled, searchParams]);

  useEffect(() => {
    if (!canReadProxies) {
      setProxyPoolEntries([]);
      return;
    }
    // 代理下拉：自有代理 + 平台共享给本租户、且没被同 ID 自有代理覆盖的代理。
    void proxiesApi
      .listSelectable()
      .then(setProxyPoolEntries)
      .catch(() => setProxyPoolEntries([]));
  }, [canReadProxies]);

  useEffect(() => {
    writeAuthFilesUiState(
      {
        tab: "files",
        filter,
        tagFilter,
        statusFilter,
        search,
        page,
      },
      getActiveCacheTenantId(),
    );
  }, [filter, page, search, statusFilter, tagFilter]);

  useEffect(() => {
    void loadModelOwnerGroups();
  }, [loadModelOwnerGroups]);

  const updateFilter = useCallback((value: string) => {
    setFilter(value);
    setPage(1);
  }, []);

  const updateSearch = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);

  const updateTagFilter = useCallback((value: string) => {
    setTagFilter(value);
    setPage(1);
  }, []);

  const updateStatusFilter = useCallback((value: AuthFileStatusFilter) => {
    setStatusFilter(value);
    setPage(1);
  }, []);

  const {
    providerOptions,
    filterCounts,
    customTagOptions,
    statusFilterCounts,
    filteredFiles,
    totalPages,
    safePage,
    pageItems,
    selectableFilteredFiles,
    selectablePageNames,
    selectedFileNameSet,
    selectedCount,
    allPageSelected,
    somePageSelected,
    allFilteredSelected,
    toggleFileSelection,
    selectCurrentPage,
    selectFilteredFiles,
  } = useAuthFilesListState({
    files,
    filter,
    tagFilter,
    statusFilter,
    search,
    page,
    pageSize,
    setPage,
    selectedFileNames,
    setSelectedFileNames,
  });

  useEffect(() => {
    const normalizedFilter = normalizeProviderKey(filter);
    if (
      !normalizedFilter ||
      normalizedFilter === "all" ||
      loading ||
      refreshingAll
    )
      return;
    const filterExists = providerOptions.some(
      (provider) => normalizeProviderKey(provider) === normalizedFilter,
    );
    if (!filterExists) {
      setFilter("all");
      setPage(1);
    }
  }, [filter, loading, providerOptions, refreshingAll]);

  const {
    connectivityState,
    quotaByFileName,
    nowMs,
    quotaAutoRefreshMs,
    setQuotaAutoRefreshMsRaw,
    resolveQuotaCardSlots,
    refreshQuota,
    checkAuthFileConnectivity,
    forceRefreshPage,
    runQuotaRefreshBatch,
    callsByAuthIndex,
    cycleTotalTokensByAuthIndex,
    cycleBudgetByAuthIndex,
    statusUsageReady,
    statusUsageLoading,
  } = useAuthFilesQuotaState({
    tab: "files",
    pageItems,
    loading,
    setFiles,
    setDetailFile,
    setUsageDataFromStatus: setUsageData,
  });

  const refreshQuotaAndCycleUsage = useCallback(
    async (
      file: AuthFileItem,
      provider: NonNullable<ReturnType<typeof resolveQuotaProvider>>,
    ) => {
      // Batch status API already embeds lightweight cycle usage; no separate trend force.
      await refreshQuota(file, provider);
    },
    [refreshQuota],
  );

  const refreshQuotaForFiles = useCallback(
    async (targetFiles: AuthFileItem[]) => {
      const targets = targetFiles.flatMap((file) => {
        const provider = resolveQuotaProvider(file);
        return provider ? [{ file, provider }] : [];
      });
      if (!targets.length) return;
      await runQuotaRefreshBatch(targets, { showLoading: true });
    },
    [runQuotaRefreshBatch],
  );

  const refreshQuotaForUploadedFiles = useCallback(
    async (
      result: AuthFilesUploadResult | null,
      previousNames: Set<string>,
    ) => {
      if (!result) return;
      const uploadedNames = new Set(result.uploadedNames);
      const targetFiles = result.files.filter(
        (file) => uploadedNames.has(file.name) || !previousNames.has(file.name),
      );
      await refreshQuotaForFiles(targetFiles);
    },
    [refreshQuotaForFiles],
  );

  const showProviderFiles = useCallback((provider: string) => {
    setFilter(provider);
    setTagFilter("");
    setStatusFilter("all");
    setSearch("");
    setPage(1);
  }, []);

  const {
    openAddAccountDialog,
    openReauthDialog,
    dialogProps: oauthDialogProps,
  } = useAddAccountDialogSync({
    filesRef,
    loadAll,
    showProviderFiles,
    handleUpload,
    refreshQuotaForUploadedFiles,
  });

  const handleUploadAndRefreshQuota = useCallback(
    async (input: FileList | File[] | null) => {
      const previousNames = new Set(filesRef.current.map((file) => file.name));
      const result = await handleUpload(input);
      void refreshQuotaForUploadedFiles(result, previousNames);
    },
    [handleUpload, refreshQuotaForUploadedFiles],
  );

  const openDetailWithQuotaRefresh = useCallback(
    (file: Parameters<typeof openDetail>[0]) => {
      const openPromise = openDetail(file);
      const provider = resolveQuotaProvider(file);
      if (provider === "codex" || provider === "kimi" || provider === "claude") {
        void refreshQuota(file, provider)
          .catch(() => undefined)
          .finally(() => void refreshDetailTrend(file, { silent: true }));
      }
      return openPromise;
    },
    [openDetail, refreshDetailTrend, refreshQuota],
  );

  const {
    resettingCreditFileName,
    clearingStatusFileName,
    requestResetCredit,
    handleResetCredit,
    clearAuthFileStatus,
  } = useAuthFilesCredentialActions({
    quotaByFileName,
    refreshQuota,
    refreshFilesForItems,
    setConfirm,
  });

  const refreshFilesAndQuota = useCallback(async () => {
    if (
      refreshingFilesAndQuotaRef.current ||
      loading ||
      usageLoading ||
      refreshingAll
    )
      return;
    refreshingFilesAndQuotaRef.current = true;
    setRefreshingCurrentPage(true);
    const currentPageItems = pageItems;
    try {
      // One batch status job + list refresh. No entity-stats / trend fan-out.
      await Promise.all([
        refreshFilesForItems(currentPageItems),
        forceRefreshPage(),
      ]);
    } finally {
      refreshingFilesAndQuotaRef.current = false;
      if (isMountedRef.current) {
        setRefreshingCurrentPage(false);
      }
    }
  }, [
    forceRefreshPage,
    loading,
    pageItems,
    refreshFilesForItems,
    refreshingAll,
    usageLoading,
  ]);

  const closeConfigModal = useCallback(() => {
    setConfigModalTab(null);
  }, []);

  const saveConfigModal = useCallback(async () => {
    if (!configModalTab || configSaving) return;
    setConfigSaving(true);
    try {
      const saved =
        configModalTab === "alias"
          ? await saveAliasAll()
          : await saveExcludedAll();
      if (saved) {
        setConfigModalTab(null);
      }
    } finally {
      setConfigSaving(false);
    }
  }, [configModalTab, configSaving, saveAliasAll, saveExcludedAll]);

  useEffect(() => {
    const previousTab = previousConfigModalTabRef.current;
    previousConfigModalTabRef.current = configModalTab;
    if (previousTab === null || configModalTab !== null) return;

    void (async () => {
      await loadAll();
      await forceRefreshPage();
    })();
  }, [configModalTab, forceRefreshPage, loadAll]);

  // Cycle usage for cards comes from status snapshot; no per-card trend fan-out on open.

  const {
    groupOverviewOpen,
    setGroupOverviewOpen,
    groupOverviewTab,
    setGroupOverviewTab,
    groupOverviewLoading,
    groupTrendLoading,
    formatAveragePercent,
    groupOverviewTabs,
    activeGroupOverview,
    activeGroupRows,
    activeGroupTitle,
    groupOverviewChartOption,
    refreshGroupOverview,
    refreshGroupTrend,
    openGroupOverview,
  } = useAuthFilesGroupOverview({
    filter,
    filteredFiles,
    providerOptions,
    quotaByFileName,
    usageIndex,
    tab: "files",
    runQuotaRefreshBatch,
    resolveQuotaProvider,
    resolveQuotaCardSlots,
    resolveAuthFileStats,
    resolveProviderLabel,
  });

  const filterChips = useMemo(
    () => ["all", ...providerOptions],
    [providerOptions],
  );
  const tagsEditorFile = useMemo(
    () => files.find((file) => file.name === tagsEditorFileName) ?? null,
    [files, tagsEditorFileName],
  );

  const normalizedFilter = useMemo(
    () => normalizeProviderKey(filter),
    [filter],
  );
  const selectedModelOwner =
    normalizedFilter === "all"
      ? ""
      : (modelOwnerByAuthGroup[normalizedFilter] ?? "");
  const detailModelOwnerValue = detailFile
    ? (modelOwnerByAuthGroup[
        normalizeProviderKey(resolveFileType(detailFile))
      ] ?? "")
    : "";
  const detailModelOwnerGroup = detailModelOwnerValue
    ? (modelOwnerGroups.find(
        (group) => group.value === detailModelOwnerValue,
      ) ?? null)
    : null;
  const {
    resolveStickyDisplayPlanType,
    renderRestrictionBadges,
    renderClaudeOAuthHealthBadges,
    renderSubscriptionBadge,
    renderQuotaBar,
    renderQuotaErrorBadge,
    renderFilesViewModeTabs,
    fileColumns,
  } = useAuthFilesFilesPresentation({
    filesViewMode,
    setFilesViewMode,
    nowMs,
    allPageSelected,
    somePageSelected,
    selectCurrentPage,
    selectablePageNames,
    selectedFileNameSet,
    toggleFileSelection,
    connectivityState,
    checkAuthFileConnectivity,
    quotaByFileName,
    resolveQuotaCardSlots,
    cycleCallsByAuthIndex: callsByAuthIndex,
    cycleBudgetByAuthIndex,
    statusUsageReady,
    statusUsageLoading,
    refreshQuota,
    refreshFilesForItems,
    requestResetCredit,
    resettingCreditFileName,
    openDetail: openDetailWithQuotaRefresh,
    downloadAuthFile,
    openTagsEditor: (file) => setTagsEditorFileName(file.name),
    onReauthorizeFile: openReauthDialog,
    statusUpdating,
    setFileEnabled,
    usageIndex,
    masked,
  });
  const sharing = useAuthFilesSharing({
    files,
    setFiles,
    capability: sharingCapability,
    sharedFiles,
    fileColumns,
    masked,
  });

  return (
    <div data-page-fill="always" className="flex flex-1 flex-col">
      {sharing.scopeSwitch}
      {sharing.scope === "shared" ? (
        <Suspense fallback={null}><LazySharedAuthFilesPanel files={sharedFiles} masked={masked} renderRestrictionBadges={renderRestrictionBadges} renderSubscriptionBadge={renderSubscriptionBadge} /></Suspense>
      ) : (
        <AuthFilesFilesTab
          fileInputRef={fileInputRef}
          handleUpload={handleUploadAndRefreshQuota}
          filterChips={filterChips}
          filter={filter}
          setFilter={updateFilter}
          filterCounts={filterCounts}
          tagFilter={tagFilter}
          setTagFilter={updateTagFilter}
          customTagOptions={customTagOptions}
          statusFilter={statusFilter}
          setStatusFilter={updateStatusFilter}
          statusFilterCounts={statusFilterCounts}
          modelOwnerGroupsLoading={modelOwnerGroupsLoading}
          modelOwnerGroups={modelOwnerGroups}
          selectedModelOwner={selectedModelOwner}
          setSelectedModelOwner={(owner) =>
            setModelOwnerForAuthGroup(filter, owner)
          }
          search={search}
          setSearch={updateSearch}
          loading={loading}
          files={files}
          filesLength={files.length}
          renderFilesViewModeTabs={renderFilesViewModeTabs}
          quotaAutoRefreshMs={quotaAutoRefreshMs}
          setQuotaAutoRefreshMsRaw={setQuotaAutoRefreshMsRaw}
          normalizeQuotaAutoRefreshMs={normalizeQuotaAutoRefreshMs}
          openGroupOverview={openGroupOverview}
          groupOverviewLoading={groupOverviewLoading}
          filteredFiles={filteredFiles}
          refreshFilesAndQuota={refreshFilesAndQuota}
          usageLoading={usageLoading}
          refreshingAll={refreshingAll || refreshingCurrentPage}
          uploading={uploading}
          uploadProgress={uploadProgress}
          onOpenAddAccountDialog={openAddAccountDialog}
          openConfigModal={() =>
            setConfigModalTab(oauthExcludedEnabled ? "excluded" : "alias")
          }
          selectableFilteredFiles={selectableFilteredFiles}
          selectedCount={selectedCount}
          selectCurrentPage={selectCurrentPage}
          allPageSelected={allPageSelected}
          selectablePageNames={selectablePageNames}
          selectFilteredFiles={selectFilteredFiles}
          allFilteredSelected={allFilteredSelected}
          setSelectedFileNames={setSelectedFileNames}
          setConfirm={setConfirm}
          selectedFileNames={selectedFileNames}
          deletingAll={deletingAll}
          batchStatusUpdating={batchStatusUpdating}
          handleSetSelectionDisabled={handleSetSelectionDisabled}
          pageItems={pageItems}
          fileColumns={sharing.tableColumns}
          filesViewMode={filesViewMode}
          masked={masked}
          onToggleMask={() => setMasked((prev) => !prev)}
          cardColumns={cardColumns}
          setCardColumns={setCardColumns}
          pageSize={pageSize}
          setPageSize={setPageSize}
          selectedFileNameSet={selectedFileNameSet}
          quotaByFileName={quotaByFileName}
          cycleCallsByAuthIndex={callsByAuthIndex}
          cycleTotalTokensByAuthIndex={cycleTotalTokensByAuthIndex}
          cycleBudgetByAuthIndex={cycleBudgetByAuthIndex}
          statusUsageLoading={statusUsageLoading}
          resolveQuotaProvider={resolveQuotaProvider}
          resolveQuotaCardSlots={resolveQuotaCardSlots}
          refreshQuota={refreshQuotaAndCycleUsage}
          requestResetCredit={requestResetCredit}
          resettingCreditFileName={resettingCreditFileName}
          clearAuthFileStatus={clearAuthFileStatus}
          clearingStatusFileName={clearingStatusFileName}
          setFileEnabled={setFileEnabled}
          statusUpdating={statusUpdating}
          usageIndex={usageIndex}
          resolveAuthFileStats={resolveAuthFileStats}
          toggleFileSelection={toggleFileSelection}
          resolveStickyDisplayPlanType={resolveStickyDisplayPlanType}
          renderRestrictionBadges={renderRestrictionBadges}
          renderClaudeOAuthHealthBadges={renderClaudeOAuthHealthBadges}
          renderSubscriptionBadge={renderSubscriptionBadge}
          renderQuotaBar={renderQuotaBar}
          renderQuotaErrorBadge={renderQuotaErrorBadge}
          renderSharingBadges={sharing.renderSharingBadges}
          onShareFiles={sharing.onShareFiles}
          openTagsEditor={(file) => setTagsEditorFileName(file.name)}
          onReauthorizeFile={openReauthDialog}
          openDetail={openDetailWithQuotaRefresh}
          downloadAuthFile={downloadAuthFile}
          handleDownloadSelection={handleDownloadSelection}
          onBatchWarmup={handleBatchWarmup}
          batchWarmupBusy={batchWarmupBusy}
          onOpenWarmupPolicy={() => setWarmupPolicyModalOpen(true)}
          safePage={safePage}
          totalPages={totalPages}
          setPage={setPage}
          usageData={usageData}
        />
      )}
      {sharing.dialog}

      {configModalTab !== null ? (
        <Suspense fallback={null}>
          <LazyAuthFilesConfigModal
            configModalTab={configModalTab}
            setConfigModalTab={setConfigModalTab}
            closeConfigModal={closeConfigModal}
            saveConfigModal={saveConfigModal}
            configSaving={configSaving}
            excludedLoading={excludedLoading}
            aliasLoading={aliasLoading}
            isPending={isPending}
            oauthExcludedEnabled={oauthExcludedEnabled}
            t={t}
            excludedContent={
              <LazyAuthFilesExcludedTab
                excludedLoading={excludedLoading}
                isPending={isPending}
                refreshExcluded={refreshExcluded}
                excludedUnsupported={excludedUnsupported}
                excludedNewProvider={excludedNewProvider}
                setExcludedNewProvider={setExcludedNewProvider}
                addExcludedProvider={addExcludedProvider}
                excluded={excluded}
                excludedDraft={excludedDraft}
                setExcludedDraft={setExcludedDraft}
                deleteExcludedProvider={deleteExcludedProvider}
                showHeading={false}
              />
            }
            aliasContent={
              <LazyAuthFilesAliasTab
                aliasLoading={aliasLoading}
                isPending={isPending}
                refreshAlias={refreshAlias}
                aliasUnsupported={aliasUnsupported}
                aliasNewChannel={aliasNewChannel}
                setAliasNewChannel={setAliasNewChannel}
                addAliasChannel={addAliasChannel}
                aliasEditing={aliasEditing}
                setAliasEditing={setAliasEditing}
                openImport={openImport}
                deleteAliasChannel={deleteAliasChannel}
                showHeading={false}
              />
            }
          />
        </Suspense>
      ) : null}

      <AuthFileDetailModal
        open={detailOpen}
        detailFile={identityFingerprintEnabled || !detailFile ? detailFile : { ...detailFile, identity_fingerprint_summary: undefined }}
        detailLoading={detailLoading}
        detailText={detailText}
        detailTab={detailTab}
        setDetailOpen={setDetailOpen}
        setDetailTab={setDetailTab}
        detailTrendWindow={detailTrendWindow}
        setDetailTrendWindow={setDetailTrendWindow}
        detailTrend={detailTrend}
        detailTrendLoading={detailTrendLoading}
        detailTrendError={detailTrendError}
        identityFingerprintDetail={identityFingerprintDetail}
        identityFingerprintLoading={identityFingerprintLoading}
        identityFingerprintSaving={identityFingerprintSaving}
        identityFingerprintError={identityFingerprintError}
        selectIdentityFingerprintProfile={selectIdentityFingerprintProfile}
        useIdentityFingerprintCLIPreferred={useIdentityFingerprintCLIPreferred}
        deleteIdentityFingerprintProfile={deleteIdentityFingerprintProfile}
        refreshDetailTrend={refreshDetailTrend}
        loadModelsForDetail={loadModelsForDetail}
        loadModelOwnerGroups={loadModelOwnerGroups}
        modelsLoading={modelsLoading}
        modelsError={modelsError}
        modelsList={modelsList}
        modelsFileType={modelsFileType}
        modelOwnerGroupsLoading={modelOwnerGroupsLoading}
        mappedModelOwnerGroup={detailModelOwnerGroup}
        mappedModelOwnerValue={detailModelOwnerValue}
        excluded={excluded}
        quotaState={detailFile ? (quotaByFileName[detailFile.name] ?? null) : null}
        prefixProxyEditor={prefixProxyEditor}
        setPrefixProxyEditor={setPrefixProxyEditor}
        prefixProxyDirty={prefixProxyDirty}
        savePrefixProxy={savePrefixProxy}
        proxyPoolEntries={proxyPoolEntries}
        channelEditor={channelEditor}
        setChannelEditor={setChannelEditor}
        saveChannelEditor={saveChannelEditor}
        codexOAuthAdmissionEditor={codexOAuthAdmissionEditor}
        setCodexOAuthAdmissionEditor={setCodexOAuthAdmissionEditor}
        codexOAuthAdmissionDirty={codexOAuthAdmissionDirty}
        saveCodexOAuthAdmission={saveCodexOAuthAdmission}
        codexImageGenerationBridgeEditor={codexImageGenerationBridgeEditor}
        setCodexImageGenerationBridgeEditor={setCodexImageGenerationBridgeEditor}
        codexImageGenerationBridgeDirty={codexImageGenerationBridgeDirty}
        saveCodexImageGenerationBridge={saveCodexImageGenerationBridge}
        xaiEndpointEditor={xaiEndpointEditor}
        setXAIEndpointEditor={setXAIEndpointEditor}
        xaiEndpointDirty={xaiEndpointDirty}
        saveXAIEndpoint={saveXAIEndpoint}
      />

      {importOpen ? (
        <Suspense fallback={null}>
          <LazyImportModelsModal
            open={importOpen}
            importChannel={importChannel}
            importLoading={importLoading}
            importModels={importModels}
            importFilteredModels={importFilteredModels}
            importSearch={importSearch}
            setImportSearch={setImportSearch}
            importSelected={importSelected}
            setImportSelected={setImportSelected}
            setImportOpen={setImportOpen}
            applyImport={applyImport}
          />
        </Suspense>
      ) : null}

      {tagsEditorFile !== null ? (
        <Suspense fallback={null}><LazyAuthFileTagsModal open file={tagsEditorFile} saving={Boolean(tagSavingByName[tagsEditorFile.name])} onClose={() => setTagsEditorFileName(null)} onSave={saveAuthFileTags} /></Suspense>
      ) : null}

      <Suspense fallback={null}><LazyAddAccountDialog {...oauthDialogProps} proxyPoolEntries={proxyPoolEntries} apiBase={auth?.state.apiBase} /></Suspense>

      {groupOverviewOpen ? (
        <Suspense fallback={null}>
          <LazyGroupOverviewModal
            open={groupOverviewOpen}
            onClose={() => setGroupOverviewOpen(false)}
            groupOverviewTab={groupOverviewTab}
            setGroupOverviewTab={setGroupOverviewTab}
            groupOverviewTabs={groupOverviewTabs}
            resolveProviderLabel={resolveProviderLabel}
            groupOverviewLoading={groupOverviewLoading}
            groupTrendLoading={groupTrendLoading}
            refreshGroupOverview={refreshGroupOverview}
            refreshGroupTrend={refreshGroupTrend}
            activeGroupTitle={activeGroupTitle}
            activeGroupRows={activeGroupRows}
            activeGroupOverview={activeGroupOverview}
            formatAveragePercent={formatAveragePercent}
            groupOverviewChartOption={groupOverviewChartOption}
          />
        </Suspense>
      ) : null}

      <AuthFilesConfirmModal
        confirm={confirm}
        resetCreditCount={
          confirm?.type === "resetCredit"
            ? (quotaByFileName[confirm.file.name]?.resetCreditCount ?? 0)
            : 0
        }
        sharedCount={confirm?.type === "deleteSelection" ? sharing.countShared(confirm.names) : 0}
        busy={confirm?.type === "resetCredit" ? Boolean(resettingCreditFileName) : deletingAll}
        onClose={() => {
          if (resettingCreditFileName) return;
          setConfirm(null);
        }}
        onConfirm={(action) => {
          const done = () => setConfirm(null);
          if (action.type === "resetCredit") void handleResetCredit(action.file).finally(done);
          else void handleDeleteSelection(action.names).finally(done);
        }}
      />

      {warmupPolicyModalOpen ? (
        <Suspense fallback={null}>
          <LazyWarmupPolicyModal open onClose={() => setWarmupPolicyModalOpen(false)} allFileNames={files.map((f) => f.name)} />
        </Suspense>
      ) : null}
    </div>
  );
}
