import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { PageHeader, useLocalStorage, useSensitiveDataMasking } from "@code-proxy/ui";
import type { AuthFileItem } from "@code-proxy/api-client";
import { proxiesApi, type ProxyPoolEntry } from "@code-proxy/api-client/endpoints/proxies";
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
  readAuthFilesUiState,
  resolveAuthFileStats,
  resolveFileType,
  resolveProviderLabel,
  writeAuthFilesUiState,
  type AuthFileStatusFilter,
  type AuthFilesCardColumns,
  type FilesViewMode,
} from "@code-proxy/domain";
import { AuthFilesFilesTab } from "./components/AuthFilesFilesTab";
import { AuthFilesModals } from "./components/AuthFilesModals";
import type { AuthFilesConfirmAction } from "./components/AuthFilesConfirmModal";
import { useAddAccountDialogSync } from "./hooks/useAddAccountDialogSync";
import { useAuthFilesCredentialActions } from "./hooks/useAuthFilesCredentialActions";
import { useAuthFilesDataState } from "./hooks/useAuthFilesDataState";
import { useAuthFilesDetailEditors } from "./hooks/useAuthFilesDetailEditors";
import { useAuthFilesFileActions, type AuthFilesUploadResult } from "./hooks/useAuthFilesFileActions";
import { useAuthFilesFilesPresentation } from "./hooks/useAuthFilesFilesPresentation";
import { useAuthFilesGroupOverview } from "./hooks/useAuthFilesGroupOverview";
import { useAuthFilesListState } from "./hooks/useAuthFilesListState";
import { useAuthFilesModelOwnerGroups } from "./hooks/useAuthFilesModelOwnerGroups";
import { useAuthFilesOAuthConfig } from "./hooks/useAuthFilesOAuthConfig";
import { useAuthFilesQuotaState } from "./hooks/useAuthFilesQuotaState";
import { useAuthFilesSharing } from "./hooks/useAuthFilesSharing";
import { useAuthFilesWarmup } from "./hooks/useAuthFilesWarmup";

const LazySharedAuthFilesPanel = lazy(() =>
  import("./components/SharedAuthFilesPanel").then((m) => ({ default: m.SharedAuthFilesPanel })),
);

export type AuthFilesConfigModalTab = "excluded" | "alias";

export function AuthFilesPage() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  // Account identity fingerprint is auth-file scoped (same as /identity-fingerprint/account
  // RBAC: auth_files.read/write). Must not use platform system.config.read, or ordinary
  // tenants never see the Identity tab even though the API allows them.
  const identityFingerprintEnabled = auth?.can("auth_files.read") ?? true;
  const canReadProxies = auth?.can("proxies.read") ?? true;
  const canReadModels = auth?.can("models.read") ?? true;
  const oauthExcludedEnabled = auth?.state.principal
    ? auth.state.principal.effective_tenant.type === "system"
    : true;
  const [searchParams] = useSearchParams();

  const [configModalTab, setConfigModalTab] = useState<AuthFilesConfigModalTab | null>(null);
  const [configSaving, setConfigSaving] = useState(false);
  // 页头右侧的操作由工具栏渲染进来。容器先建好再挂上去：用 ref 回调存 state 会让整页在
  // 首次提交后立刻重渲染一遍，自动刷新额度的副作用跟着多跑一次。
  const [actionsSlot] = useState(() => {
    const slot = document.createElement("div");
    slot.className = "contents";
    return slot;
  });
  const attachActions = useCallback((node: HTMLElement | null) => {
    node?.append(actionsSlot);
  }, [actionsSlot]);
  const oauthConfig = useAuthFilesOAuthConfig(
    !oauthExcludedEnabled && configModalTab === "excluded"
      ? "alias"
      : (configModalTab ?? "files"),
  );
  const { saveExcludedAll, saveAliasAll } = oauthConfig;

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

  const detail = useAuthFilesDetailEditors(
    loadAll,
    setFiles,
    identityFingerprintEnabled,
  );
  const { detailFile, setDetailFile, setDetailOpen, openDetail, refreshDetailTrend } = detail;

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
    if (canReadModels) void loadModelOwnerGroups();
  }, [canReadModels, loadModelOwnerGroups]);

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

  const groupOverview = useAuthFilesGroupOverview({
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

  const openTagsEditor = useCallback((file: AuthFileItem) => {
    setTagsEditorFileName(file.name);
  }, []);
  const closeTagsEditor = useCallback(() => {
    setTagsEditorFileName(null);
  }, []);
  const closeWarmupPolicyModal = useCallback(() => {
    setWarmupPolicyModalOpen(false);
  }, [setWarmupPolicyModalOpen]);
  const allFileNames = useMemo(() => files.map((file) => file.name), [files]);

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
    openTagsEditor,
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
      <PageHeader title={t("shell.nav_ai_accounts")} actions={<div ref={attachActions} className="contents" />} />
      {sharing.scopeSwitch}
      {sharing.scope === "shared" ? (
        <Suspense fallback={null}><LazySharedAuthFilesPanel files={sharedFiles} masked={masked} renderRestrictionBadges={renderRestrictionBadges} renderSubscriptionBadge={renderSubscriptionBadge} /></Suspense>
      ) : (
        <AuthFilesFilesTab
          actionsSlot={actionsSlot}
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
          openGroupOverview={groupOverview.openGroupOverview}
          groupOverviewLoading={groupOverview.groupOverviewLoading}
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
          toggleFileSelection={toggleFileSelection}
          resolveStickyDisplayPlanType={resolveStickyDisplayPlanType}
          renderRestrictionBadges={renderRestrictionBadges}
          renderClaudeOAuthHealthBadges={renderClaudeOAuthHealthBadges}
          renderSubscriptionBadge={renderSubscriptionBadge}
          renderQuotaBar={renderQuotaBar}
          renderQuotaErrorBadge={renderQuotaErrorBadge}
          renderSharingBadges={sharing.renderSharingBadges}
          onShareFiles={sharing.onShareFiles}
          openTagsEditor={openTagsEditor}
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

      <AuthFilesModals
        configModalTab={configModalTab}
        setConfigModalTab={setConfigModalTab}
        closeConfigModal={closeConfigModal}
        saveConfigModal={saveConfigModal}
        configSaving={configSaving}
        oauthExcludedEnabled={oauthExcludedEnabled}
        oauthConfig={oauthConfig}
        detail={detail}
        downloadAuthFile={downloadAuthFile}
        identityFingerprintEnabled={identityFingerprintEnabled}
        loadModelOwnerGroups={loadModelOwnerGroups}
        modelOwnerGroupsLoading={modelOwnerGroupsLoading}
        detailModelOwnerGroup={detailModelOwnerGroup}
        detailModelOwnerValue={detailModelOwnerValue}
        quotaByFileName={quotaByFileName}
        proxyPoolEntries={proxyPoolEntries}
        tagsEditorFile={tagsEditorFile}
        tagSavingByName={tagSavingByName}
        closeTagsEditor={closeTagsEditor}
        saveAuthFileTags={saveAuthFileTags}
        oauthDialogProps={oauthDialogProps}
        apiBase={auth?.state.apiBase}
        groupOverview={groupOverview}
        confirm={confirm}
        setConfirm={setConfirm}
        countShared={sharing.countShared}
        resettingCreditFileName={resettingCreditFileName}
        deletingAll={deletingAll}
        handleResetCredit={handleResetCredit}
        handleDeleteSelection={handleDeleteSelection}
        warmupPolicyModalOpen={warmupPolicyModalOpen}
        closeWarmupPolicyModal={closeWarmupPolicyModal}
        allFileNames={allFileNames}
      />
    </div>
  );
}
