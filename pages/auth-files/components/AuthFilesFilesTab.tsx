import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import type { AuthFileItem } from "@code-proxy/api-client";
import {
  Card,
  DataGrid,
  DataGridPagination,
  EmptyState,
  ScrollArea,
  entityCardGridClass,
  type DataGridColumn,
  type SearchableSelectOption,
} from "@code-proxy/ui";
import type { AuthFilesUploadProgress } from "@pages/auth-files/hooks/useAuthFilesFileActions";
import type {
  AuthFileModelOwnerGroup,
  AuthFilesCardColumns,
  UsageIndex,
} from "@code-proxy/domain";
import {
  alignAuthFilesPageSizeToColumns,
  AUTH_FILES_PAGE_SIZE_OPTIONS,
  isRuntimeOnlyAuthFile,
  normalizeAuthFilesCardColumns,
  normalizeAuthIndexValue,
  normalizeProviderKey,
  normalizeTagValue,
  resolveAuthFileStats,
  type AuthFileCycleBudgetStats,
} from "@code-proxy/domain";
import type { QuotaState } from "@features/quota-preview/quota-helpers";
import { AuthFileCard, type AuthFileCardCallbacks } from "./AuthFileCard";
import { authFilesEmptyState } from "./authFilesEmptyState";
import { AuthFilesLoadingSkeleton } from "./AuthFilesLoadingSkeleton";
import { AuthFilesToolbar, type AuthFilesToolbarSharedProps } from "./AuthFilesToolbar";
import { buildPastedAuthFiles } from "../helpers/pastedAuthFiles";

const LazyUploadProgressDialog = lazy(() =>
  import("./AuthFilesFileDialogs").then((m) => ({ default: m.UploadProgressDialog })),
);
const LazyPasteJsonDialog = lazy(() =>
  import("./AuthFilesFileDialogs").then((m) => ({ default: m.PasteJsonDialog })),
);
const LazyModelOwnerGroupDialog = lazy(() =>
  import("./AuthFilesFileDialogs").then((m) => ({ default: m.ModelOwnerGroupDialog })),
);

const CARD_COLUMN_ANIMATION_MS = 240;
const CARD_COLUMN_ANIMATION_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

interface AuthFilesFilesTabProps extends AuthFileCardCallbacks, AuthFilesToolbarSharedProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  handleUpload: (input: FileList | File[] | null) => Promise<void>;
  modelOwnerGroupsLoading: boolean;
  modelOwnerGroups: AuthFileModelOwnerGroup[];
  setSelectedModelOwner: (value: string) => Promise<void> | void;
  files: AuthFileItem[];
  filteredFiles: AuthFileItem[];
  uploadProgress: AuthFilesUploadProgress;
  /** Opens the add-account dialog with the current provider filter preselected. */
  onOpenAddAccountDialog: (providerHint: string) => void;
  selectableFilteredFiles: AuthFileItem[];
  selectablePageNames: string[];
  setConfirm: (
    value: null | { type: "deleteSelection"; names: string[] },
  ) => void;
  pageItems: AuthFileItem[];
  fileColumns: DataGridColumn<AuthFileItem>[];
  masked?: boolean;
  onToggleMask?: () => void;
  setCardColumns: (value: AuthFilesCardColumns) => void;
  pageSize: number;
  setPageSize: (value: number) => void;
  selectedFileNameSet: Set<string>;
  quotaByFileName: Record<string, QuotaState>;
  cycleCallsByAuthIndex: Record<string, number>;
  cycleTotalTokensByAuthIndex: Record<string, number | null>;
  cycleBudgetByAuthIndex: Record<string, AuthFileCycleBudgetStats>;
  resettingCreditFileName: string | null;
  clearingStatusFileName: string | null;
  statusUpdating: Record<string, boolean>;
  usageIndex: UsageIndex;
  safePage: number;
  totalPages: number;
  setPage: (value: number | ((prev: number) => number)) => void;
  usageData: unknown;
}

const NOOP = () => {};

export function AuthFilesFilesTab(props: AuthFilesFilesTabProps) {
  const {
    fileInputRef,
    handleUpload,
    filter,
    setFilter,
    tagFilter,
    setTagFilter,
    statusFilter,
    setStatusFilter,
    modelOwnerGroups,
    selectedModelOwner,
    setSelectedModelOwner,
    search,
    setSearch,
    loading,
    files,
    filesLength,
    filteredFiles,
    refreshingAll,
    uploading,
    uploadProgress,
    pageItems,
    filesViewMode,
    masked = false,
    onToggleMask = NOOP,
    cardColumns,
    setCardColumns,
    pageSize,
    setPageSize,
    selectedFileNameSet,
    statusUsageLoading,
    safePage,
    setPage,
  } = props;

  const { t } = useTranslation();
  const [modelOwnerDialogOpen, setModelOwnerDialogOpen] = useState(false);
  const [draftModelOwner, setDraftModelOwner] = useState(selectedModelOwner);
  const cardGridHostRef = useRef<HTMLDivElement>(null);
  const cardColumnFirstRectsRef = useRef<DOMRect[] | null>(null);
  const cardColumnAnimationsRef = useRef<Animation[]>([]);
  const cancelCardColumnAnimations = useCallback(() => {
    cardColumnAnimationsRef.current.forEach((animation) => animation.cancel());
    cardColumnAnimationsRef.current = [];
  }, []);
  const handleCardColumnsChange = useCallback(
    (value: string) => {
      const nextColumns = normalizeAuthFilesCardColumns(value);
      if (nextColumns === cardColumns) return;

      cancelCardColumnAnimations();
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const grid = cardGridHostRef.current?.querySelector<HTMLElement>(
        "[data-scroll-area-content]",
      );

      cardColumnFirstRectsRef.current =
        !reducedMotion && grid
          ? Array.from(grid.children)
              .filter((element): element is HTMLElement => element instanceof HTMLElement)
              .map((element) => element.getBoundingClientRect())
          : null;
      setCardColumns(nextColumns);
      setPageSize(alignAuthFilesPageSizeToColumns(pageSize, nextColumns));
      setPage(1);
    },
    [cancelCardColumnAnimations, cardColumns, pageSize, setCardColumns, setPage, setPageSize],
  );

  useLayoutEffect(() => {
    const firstRects = cardColumnFirstRectsRef.current;
    cardColumnFirstRectsRef.current = null;
    if (!firstRects || firstRects.length === 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const grid = cardGridHostRef.current?.querySelector<HTMLElement>(
      "[data-scroll-area-content]",
    );
    if (!grid) return;

    const animations: Animation[] = [];
    Array.from(grid.children).forEach((element, index) => {
      if (!(element instanceof HTMLElement) || typeof element.animate !== "function") return;
      const first = firstRects[index];
      if (!first) return;

      const last = element.getBoundingClientRect();
      if (last.width <= 0 || last.height <= 0) return;
      const deltaX = first.left - last.left;
      const deltaY = first.top - last.top;
      const scaleX = first.width / last.width;
      const scaleY = first.height / last.height;
      if (
        Math.abs(deltaX) < 0.5 &&
        Math.abs(deltaY) < 0.5 &&
        Math.abs(scaleX - 1) < 0.01 &&
        Math.abs(scaleY - 1) < 0.01
      ) {
        return;
      }

      animations.push(
        element.animate(
          [
            {
              transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(${scaleX}, ${scaleY})`,
              transformOrigin: "top left",
            },
            {
              transform: "translate3d(0, 0, 0) scale(1, 1)",
              transformOrigin: "top left",
            },
          ],
          {
            duration: CARD_COLUMN_ANIMATION_MS,
            easing: CARD_COLUMN_ANIMATION_EASING,
          },
        ),
      );
    });
    cardColumnAnimationsRef.current = animations;

    return cancelCardColumnAnimations;
  }, [cancelCardColumnAnimations, cardColumns]);

  const denseCards = cardColumns >= 4;
  const pageSizeOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            pageSize,
            ...AUTH_FILES_PAGE_SIZE_OPTIONS.map((size) =>
              alignAuthFilesPageSizeToColumns(size, cardColumns),
            ),
          ].sort((a, b) => a - b),
        ),
      ),
    [cardColumns, pageSize],
  );
  const [draftModelOwnerEnabled, setDraftModelOwnerEnabled] = useState(
    selectedModelOwner.trim() !== "",
  );
  const [jsonImportOpen, setJsonImportOpen] = useState(false);
  const [jsonImportText, setJsonImportText] = useState("");
  const [jsonImportError, setJsonImportError] = useState("");
  const [uploadProgressDismissed, setUploadProgressDismissed] = useState(false);
  const [modelOwnerDialogSaving, setModelOwnerDialogSaving] = useState(false);
  const normalizedFilter = normalizeProviderKey(filter);
  const normalizedTagFilter = normalizeTagValue(tagFilter);
  const canSetModelOwnerGroup = normalizedFilter !== "all";
  const defaultDraftModelOwner =
    normalizedFilter === "codex" &&
    modelOwnerGroups.some((group) => group.value === "codex")
      ? "codex"
      : "";
  const currentDraftModelOwner = selectedModelOwner || defaultDraftModelOwner;
  const draftModelOwnerGroup =
    !draftModelOwnerEnabled || draftModelOwner === ""
      ? null
      : (modelOwnerGroups.find((group) => group.value === draftModelOwner) ?? null);
  const selectedModelOwnerGroup =
    selectedModelOwner === ""
      ? null
      : (modelOwnerGroups.find((group) => group.value === selectedModelOwner) ?? null);
  const modelOwnerOptions = useMemo<SearchableSelectOption[]>(
    () => [
      {
        value: "",
        label: t("auth_files.auth_file_models_option"),
        searchText: t("auth_files.auth_file_models_option"),
      },
      ...modelOwnerGroups.map((group) => ({
        value: group.value,
        label: group.label,
        searchText: `${group.value} ${group.label} ${group.description}`,
      })),
    ],
    [modelOwnerGroups, t],
  );
  const uploadPercent =
    uploadProgress.total > 0
      ? Math.round((uploadProgress.completed / uploadProgress.total) * 100)
      : 0;
  const uploadStatusTitle =
    uploadProgress.phase === "refreshing"
      ? t("auth_files.upload_progress_refreshing")
      : t("auth_files.upload_progress_title", {
          completed: uploadProgress.completed,
          total: uploadProgress.total,
        });
  const uploadActiveNamesLabel =
    uploadProgress.activeFileNames.length > 0
      ? uploadProgress.activeFileNames.slice(0, 2).join(", ")
      : "";
  const uploadStatusDescription =
    uploadProgress.phase === "refreshing"
      ? t("auth_files.upload_progress_refreshing_hint", {
          success: uploadProgress.success,
          failed: uploadProgress.failed,
          skipped: uploadProgress.skipped,
        })
      : uploadProgress.activeFileNames.length > 0
        ? t("auth_files.upload_progress_active", {
            count: uploadProgress.activeFileNames.length,
            names: uploadActiveNamesLabel,
          })
        : t("auth_files.upload_progress_waiting");
  const uploadCompactLabel =
    uploadProgress.phase === "refreshing"
      ? t("auth_files.upload_progress_refreshing_short")
      : t("auth_files.upload_progress_compact", {
          completed: uploadProgress.completed,
          total: uploadProgress.total,
        });
  const uploadProgressModalOpen = uploading && !uploadProgressDismissed;

  useEffect(() => {
    if (!modelOwnerDialogOpen) {
      setDraftModelOwner(currentDraftModelOwner);
      setDraftModelOwnerEnabled(selectedModelOwner.trim() !== "");
    }
  }, [currentDraftModelOwner, modelOwnerDialogOpen, selectedModelOwner]);

  useEffect(() => {
    if (!uploading || !jsonImportOpen) return;
    setJsonImportText("");
    setJsonImportError("");
    setJsonImportOpen(false);
  }, [jsonImportOpen, uploading]);

  useEffect(() => {
    if (uploading) setUploadProgressDismissed(false);
  }, [uploading]);

  const closeJsonImport = useCallback(() => {
    if (uploading) return;
    setJsonImportOpen(false);
    setJsonImportError("");
  }, [uploading]);

  const submitJsonImport = useCallback(async () => {
    setJsonImportError("");
    let uploadFiles: File[];
    try {
      uploadFiles = buildPastedAuthFiles(jsonImportText, files);
    } catch {
      setJsonImportError(t("auth_files.paste_json_invalid"));
      return;
    }

    if (uploadFiles.length === 0) {
      setJsonImportError(t("auth_files.paste_json_empty"));
      return;
    }
    await handleUpload(uploadFiles);
  }, [files, handleUpload, jsonImportText, t]);

  const paginationBar = (
    <DataGridPagination
      page={safePage}
      pageSize={pageSize}
      total={filteredFiles.length}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(alignAuthFilesPageSizeToColumns(size, cardColumns));
        setPage(1);
      }}
      pageSizeOptions={pageSizeOptions}
      className={filesViewMode === "table" ? undefined : "pt-3"}
    />
  );
  const filesEmpty = authFilesEmptyState(t, {
    hasFiles: filesLength > 0,
    labels: [
      normalizedFilter !== "all" ? `${t("auth_files.col_type")}：${normalizedFilter}` : "",
      normalizedTagFilter ? `${t("auth_files.tag_filter")}：${normalizedTagFilter}` : "",
      statusFilter !== "all"
        ? `${t("auth_files.status_filter")}：${t(`auth_files.status_filter_${statusFilter}`)}`
        : "",
      search.trim() ? t("common.grid_search_chip", { query: search.trim() }) : "",
      canSetModelOwnerGroup && selectedModelOwner.trim()
        ? `${t("auth_files.model_owner_group")}：${selectedModelOwner}`
        : "",
    ].filter(Boolean),
    onClear: () => {
      setFilter("all");
      setTagFilter("");
      setStatusFilter("all");
      setSearch("");
    },
  });

  const probingActive = refreshingAll || statusUsageLoading;

  return (
    // 页面级分区而不是卡片：内容区就是面板，里面只有账号卡片这一层（不再裁剪，卡片投影要伸出去）。
    <Card
      flat
      className="md:flex md:min-h-0 md:flex-1 md:flex-col"
      bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        multiple
        className="hidden"
        onChange={(e) => void handleUpload(e.currentTarget.files)}
      />

      <AuthFilesToolbar
        filterChips={props.filterChips}
        filter={filter}
        setFilter={setFilter}
        filterCounts={props.filterCounts}
        tagFilter={tagFilter}
        setTagFilter={setTagFilter}
        customTagOptions={props.customTagOptions}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        statusFilterCounts={props.statusFilterCounts}
        selectedModelOwner={selectedModelOwner}
        search={search}
        setSearch={setSearch}
        loading={loading}
        filesLength={filesLength}
        renderFilesViewModeTabs={props.renderFilesViewModeTabs}
        quotaAutoRefreshMs={props.quotaAutoRefreshMs}
        setQuotaAutoRefreshMsRaw={props.setQuotaAutoRefreshMsRaw}
        openGroupOverview={props.openGroupOverview}
        groupOverviewLoading={props.groupOverviewLoading}
        refreshFilesAndQuota={props.refreshFilesAndQuota}
        usageLoading={props.usageLoading}
        refreshingAll={refreshingAll}
        statusUsageLoading={statusUsageLoading}
        uploading={uploading}
        openConfigModal={props.openConfigModal}
        selectedCount={props.selectedCount}
        selectCurrentPage={props.selectCurrentPage}
        allPageSelected={props.allPageSelected}
        selectFilteredFiles={props.selectFilteredFiles}
        allFilteredSelected={props.allFilteredSelected}
        selectedFileNames={props.selectedFileNames}
        setSelectedFileNames={props.setSelectedFileNames}
        deletingAll={props.deletingAll}
        batchStatusUpdating={props.batchStatusUpdating}
        handleSetSelectionDisabled={props.handleSetSelectionDisabled}
        handleDownloadSelection={props.handleDownloadSelection}
        onBatchWarmup={props.onBatchWarmup}
        batchWarmupBusy={props.batchWarmupBusy}
        onOpenWarmupPolicy={props.onOpenWarmupPolicy}
        onShareFiles={props.onShareFiles}
        filesViewMode={filesViewMode}
        cardColumns={cardColumns}
        normalizedTagFilter={normalizedTagFilter}
        canSetModelOwnerGroup={canSetModelOwnerGroup}
        selectedModelOwnerGroup={selectedModelOwnerGroup}
        onOpenModelOwnerDialog={() => {
          setDraftModelOwner(currentDraftModelOwner);
          setDraftModelOwnerEnabled(selectedModelOwner.trim() !== "");
          setModelOwnerDialogOpen(true);
        }}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onOpenPasteJson={() => {
          setJsonImportError("");
          setJsonImportOpen(true);
        }}
        onAddOAuth={() => props.onOpenAddAccountDialog(normalizeProviderKey(filter))}
        selectableFilteredCount={props.selectableFilteredFiles.length}
        selectablePageCount={props.selectablePageNames.length}
        onDeleteSelection={(names) => props.setConfirm({ type: "deleteSelection", names })}
        masked={masked}
        onToggleMask={onToggleMask}
        onCardColumnsChange={handleCardColumnsChange}
      />

      {filesViewMode === "table" ? (
        // 表格视图：加载、空、行少行多都在表格自己的框里，分页固定在框底，数据回来时不跳。
        <div className="pt-4 md:flex md:min-h-0 md:flex-1 md:flex-col">
          <DataGrid<AuthFileItem>
            id="auth-files"
            label={t("auth_files.table_caption")}
            fill
            columns={props.fileColumns}
            rows={pageItems}
            rowKey={(row) => row.name}
            loading={loading}
            empty={filesEmpty}
            resetScrollKey={`${safePage}|${pageSize}`}
            isRowActive={(row) => selectedFileNameSet.has(row.name)}
            rowClassName={(row) => (row.disabled || isRuntimeOnlyAuthFile(row) ? "opacity-85" : "")}
            footer={paginationBar}
          />
        </div>
      ) : loading && filesLength === 0 ? (
        <>
          <div
            className="md:min-h-0 md:flex-1 md:overflow-hidden"
            // Kept from when this only ever drew table rows: the id names the
            // list placeholder, whichever view it is drawn for.
            data-testid="auth-files-table-skeleton"
            // The placeholders themselves are hidden from assistive tech, so
            // the region has to be what says the list is still loading.
            aria-busy="true"
          >
            <AuthFilesLoadingSkeleton
              viewMode={filesViewMode}
              cardColumns={cardColumns}
              dense={denseCards}
              cards={Math.min(pageSize, cardColumns * 2)}
            />
          </div>
          {paginationBar}
        </>
      ) : pageItems.length === 0 ? (
        <>
          <div className="py-4 sm:py-5 md:min-h-0 md:flex-1 md:overflow-hidden">
            <EmptyState
              title={t("auth_files_page.no_files")}
              description={t("auth_files_page.no_files_desc")}
            />
          </div>
          {paginationBar}
        </>
      ) : (
        <>
          <div
            ref={cardGridHostRef}
            // 卡片视图的滚动区自己留出投影的空间，这里用等量负边距把卡片拉回和筛选行对齐。
            className="-mx-4 sm:-mx-5 md:min-h-0 md:flex-1 md:overflow-hidden"
          >
            <ScrollArea
              data-testid="auth-files-cards"
              className="items-stretch md:h-full"
              viewportClassName="max-md:h-auto max-md:touch-pan-y max-md:overflow-visible max-md:overscroll-auto"
              contentClassName={[
                entityCardGridClass({ columns: cardColumns, dense: denseCards }),
                "px-4 py-4 sm:px-5 sm:py-5 md:pr-8",
              ].join(" ")}
              data-card-columns={cardColumns}
              scrollbarTrackInset={0}
            >
              {pageItems.map((file) => {
                const authIndex = normalizeAuthIndexValue(file.auth_index ?? file.authIndex);
                const stats = resolveAuthFileStats(file, props.usageIndex);
                return (
                  <AuthFileCard
                    key={`${file.name}:${cardColumns}`}
                    file={file}
                    denseCards={denseCards}
                    masked={masked}
                    fileSelected={selectedFileNameSet.has(file.name)}
                    quotaState={props.quotaByFileName[file.name]}
                    cycleCalls={authIndex ? props.cycleCallsByAuthIndex[authIndex] : undefined}
                    cycleTotalTokens={
                      authIndex ? (props.cycleTotalTokensByAuthIndex[authIndex] ?? null) : null
                    }
                    cycleBudget={authIndex ? (props.cycleBudgetByAuthIndex[authIndex] ?? null) : null}
                    statsSuccess={stats.success}
                    statsFailure={stats.failure}
                    statusUpdating={Boolean(props.statusUpdating[file.name])}
                    resetCreditBusy={props.resettingCreditFileName === file.name}
                    clearStatusBusy={props.clearingStatusFileName === file.name}
                    probingActive={probingActive}
                    resolveQuotaProvider={props.resolveQuotaProvider}
                    resolveQuotaCardSlots={props.resolveQuotaCardSlots}
                    refreshQuota={props.refreshQuota}
                    requestResetCredit={props.requestResetCredit}
                    clearAuthFileStatus={props.clearAuthFileStatus}
                    setFileEnabled={props.setFileEnabled}
                    toggleFileSelection={props.toggleFileSelection}
                    resolveStickyDisplayPlanType={props.resolveStickyDisplayPlanType}
                    renderRestrictionBadges={props.renderRestrictionBadges}
                    renderClaudeOAuthHealthBadges={props.renderClaudeOAuthHealthBadges}
                    renderSubscriptionBadge={props.renderSubscriptionBadge}
                    renderQuotaBar={props.renderQuotaBar}
                    renderQuotaErrorBadge={props.renderQuotaErrorBadge}
                    renderSharingBadges={props.renderSharingBadges}
                    openTagsEditor={props.openTagsEditor}
                    onReauthorizeFile={props.onReauthorizeFile}
                    onShareFiles={props.onShareFiles}
                    openDetail={props.openDetail}
                    downloadAuthFile={props.downloadAuthFile}
                  />
                );
              })}
            </ScrollArea>
          </div>
          {paginationBar}
        </>
      )}

      {props.usageData ? null : (
        <p className="text-xs text-slate-500 dark:text-white/55">
          {t("auth_files.usage_stats_warning")}
        </p>
      )}

      {uploadProgressModalOpen ? (
        <Suspense fallback={null}>
          <LazyUploadProgressDialog
            open
            title={uploadStatusTitle}
            description={uploadStatusDescription}
            progress={uploadProgress}
            percent={uploadPercent}
            onDismiss={() => setUploadProgressDismissed(true)}
          />
        </Suspense>
      ) : null}

      {jsonImportOpen ? (
        <Suspense fallback={null}>
          <LazyPasteJsonDialog
            open
            text={jsonImportText}
            onTextChange={(value) => {
              setJsonImportText(value);
              if (jsonImportError) setJsonImportError("");
            }}
            error={jsonImportError}
            uploading={uploading}
            uploadLabel={uploadCompactLabel}
            uploadTitle={uploadStatusTitle}
            uploadDescription={uploadStatusDescription}
            onSubmit={() => void submitJsonImport()}
            onClose={closeJsonImport}
          />
        </Suspense>
      ) : null}

      {modelOwnerDialogOpen ? (
        <Suspense fallback={null}>
          <LazyModelOwnerGroupDialog
            open
            filter={normalizedFilter}
            enabled={draftModelOwnerEnabled}
            onEnabledChange={setDraftModelOwnerEnabled}
            owner={draftModelOwner}
            onOwnerChange={setDraftModelOwner}
            options={modelOwnerOptions}
            models={draftModelOwnerGroup ? draftModelOwnerGroup.models : null}
            loading={props.modelOwnerGroupsLoading}
            saving={modelOwnerDialogSaving}
            onClose={() => setModelOwnerDialogOpen(false)}
            onSave={async () => {
              setModelOwnerDialogSaving(true);
              try {
                await setSelectedModelOwner(draftModelOwnerEnabled ? draftModelOwner : "");
                setModelOwnerDialogOpen(false);
              } catch {
                // Save failures are surfaced via toast by the parent hook.
              } finally {
                setModelOwnerDialogSaving(false);
              }
            }}
          />
        </Suspense>
      ) : null}
    </Card>
  );
}
