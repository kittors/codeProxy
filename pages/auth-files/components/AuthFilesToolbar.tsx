import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Columns3, Search, Settings2, SlidersHorizontal } from "@code-proxy/ui/icons";
import { VendorIcon } from "@code-proxy/assets";
import {
  Button,
  HoverTooltip,
  ProviderTag,
  SearchableSelect,
  Select,
  TextInput,
  buttonClassName,
  type SearchableSelectOption,
} from "@code-proxy/ui";
import type {
  AuthFileModelOwnerGroup,
  AuthFileStatusFilter,
  AuthFilesCardColumns,
  FilesViewMode,
  QuotaAutoRefreshMs,
} from "@code-proxy/domain";
import {
  AUTH_FILES_CARD_COLUMN_OPTIONS,
  AUTH_FILE_STATUS_FILTERS,
  normalizeProviderKey,
} from "@code-proxy/domain";
import { AuthFilesSelectionActionsMenu } from "./AuthFilesSelectionActionsMenu";
import { AuthFilesSelectionToolbar } from "./AuthFilesSelectionToolbar";
import { AuthFilesToolbarActions } from "./AuthFilesToolbarActions";

const FILTER_LABEL_CLASS =
  "truncate text-xs font-medium text-slate-600 dark:text-white/65";
const FILTER_FIELD_CLASS = "min-w-0 space-y-2";
// Column count has to track the number of fields actually rendered. A fixed
// five-column track left an empty trailing cell whenever the tag filter was
// absent, so the filter row stopped short while the action row below still ran
// to the right edge — the two never lined up. Search keeps the last track in
// both shapes so the row always ends flush.
const FILTER_GRID_BASE =
  "grid min-w-0 grid-cols-1 items-end gap-x-5 gap-y-3 sm:grid-cols-2";
const FILTER_GRID_WITH_TAGS =
  "xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(18rem,1.5fr)]";
const FILTER_GRID_WITHOUT_TAGS =
  "xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(18rem,1.5fr)]";

export interface AuthFilesToolbarSharedProps {
  filterChips: string[];
  filter: string;
  setFilter: (value: string) => void;
  filterCounts: { total: number; counts: Record<string, number> };
  tagFilter: string;
  setTagFilter: (value: string) => void;
  customTagOptions: string[];
  statusFilter: AuthFileStatusFilter;
  setStatusFilter: (value: AuthFileStatusFilter) => void;
  statusFilterCounts: Partial<Record<AuthFileStatusFilter, number>>;
  selectedModelOwner: string;
  search: string;
  setSearch: (value: string) => void;
  loading: boolean;
  filesLength: number;
  renderFilesViewModeTabs: ReactNode;
  quotaAutoRefreshMs: QuotaAutoRefreshMs;
  setQuotaAutoRefreshMsRaw: (value: number) => void;
  normalizeQuotaAutoRefreshMs: (value: unknown) => QuotaAutoRefreshMs;
  openGroupOverview: () => void;
  groupOverviewLoading: boolean;
  refreshFilesAndQuota: () => Promise<void>;
  usageLoading: boolean;
  refreshingAll: boolean;
  statusUsageLoading: boolean;
  uploading: boolean;
  openConfigModal: () => void;
  selectedCount: number;
  selectCurrentPage: (checked: boolean) => void;
  allPageSelected: boolean;
  selectFilteredFiles: (checked: boolean) => void;
  allFilteredSelected: boolean;
  selectedFileNames: string[];
  setSelectedFileNames: (value: string[]) => void;
  deletingAll: boolean;
  batchStatusUpdating: boolean;
  handleSetSelectionDisabled: (names: string[], disabled: boolean) => Promise<void>;
  handleDownloadSelection: (names: string[]) => Promise<void>;
  onBatchWarmup?: (names: string[]) => void;
  batchWarmupBusy?: boolean;
  onOpenWarmupPolicy?: () => void;
  onShareFiles?: (names: string[]) => void;
  filesViewMode: FilesViewMode;
  cardColumns: AuthFilesCardColumns;
}

export interface AuthFilesToolbarProps extends AuthFilesToolbarSharedProps {
  normalizedTagFilter: string;
  canSetModelOwnerGroup: boolean;
  selectedModelOwnerGroup: AuthFileModelOwnerGroup | null;
  onOpenModelOwnerDialog: () => void;
  onTriggerUpload: () => void;
  onOpenPasteJson: () => void;
  onAddOAuth: () => void;
  selectableFilteredCount: number;
  selectablePageCount: number;
  onDeleteSelection: (names: string[]) => void;
  masked: boolean;
  onToggleMask: () => void;
  onCardColumnsChange: (value: string) => void;
}

export function AuthFilesToolbar({
  filterChips,
  filter,
  setFilter,
  filterCounts,
  tagFilter,
  setTagFilter,
  normalizedTagFilter,
  customTagOptions,
  statusFilter,
  setStatusFilter,
  statusFilterCounts,
  canSetModelOwnerGroup,
  selectedModelOwner,
  selectedModelOwnerGroup,
  onOpenModelOwnerDialog,
  search,
  setSearch,
  loading,
  filesLength,
  renderFilesViewModeTabs,
  quotaAutoRefreshMs,
  setQuotaAutoRefreshMsRaw,
  normalizeQuotaAutoRefreshMs,
  openGroupOverview,
  groupOverviewLoading,
  refreshFilesAndQuota,
  usageLoading,
  refreshingAll,
  statusUsageLoading,
  uploading,
  onTriggerUpload,
  onOpenPasteJson,
  onAddOAuth,
  openConfigModal,
  selectableFilteredCount,
  selectedCount,
  selectCurrentPage,
  allPageSelected,
  selectablePageCount,
  selectFilteredFiles,
  allFilteredSelected,
  selectedFileNames,
  setSelectedFileNames,
  deletingAll,
  batchStatusUpdating,
  handleSetSelectionDisabled,
  onDeleteSelection,
  handleDownloadSelection,
  onBatchWarmup,
  batchWarmupBusy,
  onOpenWarmupPolicy,
  onShareFiles,
  filesViewMode,
  masked,
  onToggleMask,
  cardColumns,
  onCardColumnsChange,
}: AuthFilesToolbarProps) {
  const { t } = useTranslation();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const normalizedFilter = normalizeProviderKey(filter);
  const activeFilterCount = [
    normalizedFilter !== "all",
    normalizedTagFilter !== "",
    statusFilter !== "all",
    search.trim() !== "",
    canSetModelOwnerGroup && selectedModelOwner.trim() !== "",
  ].filter(Boolean).length;
  // Drives the filter grid track count as well as the field itself, so the two
  // can never disagree about how many columns the row has.
  const showTagFilter = customTagOptions.length > 0 || normalizedTagFilter !== "";
  const showSelectionActions = selectableFilteredCount > 0 || selectedCount > 0;

  const cardColumnOptions = useMemo(
    () =>
      AUTH_FILES_CARD_COLUMN_OPTIONS.map((count) => {
        const label = t("auth_files.card_columns_option", { count });
        return {
          value: String(count),
          label,
          // Icon lives inside the select trigger; no separate leading glyph.
          triggerLabel: (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Columns3 size={14} className="shrink-0 opacity-70" aria-hidden />
              <span className="truncate">{label}</span>
            </span>
          ),
        };
      }),
    [t],
  );

  const customTagSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const options =
      normalizedTagFilter && !customTagOptions.includes(normalizedTagFilter)
        ? [normalizedTagFilter, ...customTagOptions]
        : customTagOptions;
    return [
      {
        value: "",
        label: t("auth_files.all_tags"),
        searchText: t("auth_files.all_tags"),
      },
      ...options.map((tag) => ({
        value: tag,
        label: tag,
        searchText: tag,
      })),
    ];
  }, [customTagOptions, normalizedTagFilter, t]);

  const providerFilterOptions = useMemo<SearchableSelectOption[]>(
    () =>
      filterChips.map((key) => {
        const normalizedKey = normalizeProviderKey(key);
        const count =
          key === "all"
            ? filterCounts.total
            : (filterCounts.counts[normalizedKey] ?? 0);
        const label = key === "all" ? t("auth_files.all") : key;
        // 计数用供应商的品牌淡底，和卡片上的供应商标签对得上；「全部」没有品牌，回落中性。
        const countPill = (
          <ProviderTag
            vendor={key === "all" ? null : normalizedKey}
            className="h-4 min-w-4 justify-center tabular-nums"
          >
            {count}
          </ProviderTag>
        );
        return {
          value: key,
          label,
          icon:
            key === "all" ? undefined : (
              <VendorIcon modelId={normalizedKey || key} size={14} />
            ),
          trailing: countPill,
          triggerLabel: (
            <span className="inline-flex min-w-0 items-center gap-2">
              {key === "all" ? null : (
                <VendorIcon modelId={normalizedKey || key} size={14} />
              )}
              <span className="min-w-0 truncate">{label}</span>
              {countPill}
            </span>
          ),
          searchText: `${key} ${label}`,
        };
      }),
    [filterChips, filterCounts, t],
  );

  const statusFilterOptions = useMemo(
    () =>
      AUTH_FILE_STATUS_FILTERS.filter((value) => {
        if (value === "all" || value === statusFilter) return true;
        return (statusFilterCounts[value] ?? 0) > 0;
      }).map((value) => {
        const count = statusFilterCounts[value] ?? 0;
        const label = t(`auth_files.status_filter_${value}`);
        return {
          value,
          label: (
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 truncate">{label}</span>
              <span className="ml-auto inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-sn-label/[0.05] px-1 text-2xs font-semibold tabular-nums text-sn-label2 dark:bg-white/[0.07]">
                {count}
              </span>
            </span>
          ),
          triggerLabel: `${label} (${count})`,
        };
      }),
    [statusFilter, statusFilterCounts, t],
  );

  const selectionActionsMenu = (
    <AuthFilesSelectionActionsMenu
      show={showSelectionActions}
      t={t}
      selectablePageNamesLength={selectablePageCount}
      allPageSelected={allPageSelected}
      selectCurrentPage={selectCurrentPage}
      selectableFilteredFilesLength={selectableFilteredCount}
      allFilteredSelected={allFilteredSelected}
      selectFilteredFiles={selectFilteredFiles}
    />
  );

  const configActionsMenu = (
    <HoverTooltip content={t("auth_files_page.config_menu")}>
      <button
        type="button"
        className={buttonClassName({
          variant: "secondary",
          size: "sm",
          iconOnly: true,
        })}
        onClick={openConfigModal}
        aria-label={t("auth_files_page.config_menu")}
        title={t("auth_files_page.config_menu")}
        data-tooltip-placement="top"
      >
        <Settings2 size={15} />
      </button>
    </HoverTooltip>
  );

  const selectionToolbar = (
    <AuthFilesSelectionToolbar
      selectedFileNames={selectedFileNames}
      setSelectedFileNames={setSelectedFileNames}
      selectionActionsMenu={selectionActionsMenu}
      deletingAll={deletingAll}
      batchStatusUpdating={batchStatusUpdating}
      onSetSelectionDisabled={(names, disabled) =>
        void handleSetSelectionDisabled(names, disabled)
      }
      onDeleteSelection={onDeleteSelection}
      onDownloadSelection={(names) => void handleDownloadSelection(names)}
      onBatchWarmup={onBatchWarmup}
      batchWarmupBusy={batchWarmupBusy}
      onShareSelection={onShareFiles}
    />
  );

  const modelOwnerToolbarButton = canSetModelOwnerGroup ? (
    <HoverTooltip content={t("auth_files.model_owner_group")} placement="top">
      <Button
        variant="secondary"
        size="sm"
        className={[
          "!h-8 px-3 text-xs",
          selectedModelOwner
            ? "bg-sn-accent-soft text-sn-accent-ink hover:bg-sn-accent-soft colorful:bg-emerald-50 colorful:text-emerald-700 colorful:hover:bg-emerald-100 colorful:dark:bg-emerald-400/10 colorful:dark:text-emerald-100 colorful:dark:hover:bg-emerald-400/15"
            : "",
        ].join(" ")}
        onClick={onOpenModelOwnerDialog}
        aria-label={t("auth_files.model_owner_group")}
        title={t("auth_files.model_owner_group")}
      >
        <Settings2 size={14} className="shrink-0" />
        <span className="min-w-0 truncate">
          {selectedModelOwnerGroup?.label ??
            (selectedModelOwner || t("auth_files.auth_file_models_option"))}
        </span>
        {selectedModelOwner ? (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-sn-accent colorful:bg-emerald-500"
          />
        ) : null}
      </Button>
    </HoverTooltip>
  ) : null;

  return (
    <div className="shrink-0">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 md:hidden">
          <Button
            variant="secondary"
            size="sm"
            className="w-full justify-between px-3"
            aria-controls="auth-files-mobile-filter-panel"
            aria-expanded={mobileFiltersOpen}
            data-testid="auth-files-mobile-filter-toggle"
            onClick={() => setMobileFiltersOpen((open) => !open)}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <SlidersHorizontal size={15} />
              <span className="truncate">{t("auth_files.filters")}</span>
            </span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 px-1.5 text-2xs font-semibold tabular-nums text-white dark:bg-white dark:text-neutral-950">
                {activeFilterCount}
              </span>
            ) : null}
          </Button>
        </div>

        <div
          id="auth-files-mobile-filter-panel"
          data-testid="auth-files-mobile-filter-panel"
          className={[
            mobileFiltersOpen ? "grid" : "hidden",
            "gap-4 md:grid",
          ].join(" ")}
        >
          <div className="flex flex-col gap-4">
            <div
              className={[
                FILTER_GRID_BASE,
                showTagFilter ? FILTER_GRID_WITH_TAGS : FILTER_GRID_WITHOUT_TAGS,
              ].join(" ")}
            >
              <div className="w-full">
                <div className={FILTER_FIELD_CLASS}>
                  <p className={FILTER_LABEL_CLASS}>
                    {t("auth_files_page.provider_filter")}
                  </p>
                  <SearchableSelect
                    value={filter}
                    onChange={setFilter}
                    options={providerFilterOptions}
                    searchPlaceholder={t("auth_files_page.provider_filter_search")}
                    aria-label={t("auth_files_page.provider_filter")}
                    className="w-full"
                    size="default"
                  />
                </div>
              </div>

              {showTagFilter ? (
                <div className="w-full">
                  <div className={FILTER_FIELD_CLASS}>
                    <p className={FILTER_LABEL_CLASS}>
                      {t("auth_files.tag_filter")}
                    </p>
                    <SearchableSelect
                      value={tagFilter}
                      onChange={setTagFilter}
                      options={customTagSelectOptions}
                      placeholder={t("auth_files.all_tags")}
                      searchPlaceholder={t(
                        "auth_files.tag_filter_search_placeholder",
                      )}
                      aria-label={t("auth_files.tag_filter")}
                      className="w-full"
                      size="default"
                    />
                  </div>
                </div>
              ) : null}

              <div className="w-full">
                <div className={FILTER_FIELD_CLASS}>
                  <p className={FILTER_LABEL_CLASS}>
                    {t("auth_files.status_filter")}
                  </p>
                  <Select
                    value={statusFilter}
                    onChange={(value) =>
                      setStatusFilter(value as AuthFileStatusFilter)
                    }
                    options={statusFilterOptions}
                    placeholder={t("auth_files.status_filter")}
                    aria-label={t("auth_files.status_filter")}
                    disabled={
                      statusFilterOptions.length <= 1 && statusFilter === "all"
                    }
                    className="w-full"
                    size="default"
                  />
                </div>
              </div>

              <div className="w-full">
                <div className={FILTER_FIELD_CLASS}>
                  <p className={FILTER_LABEL_CLASS}>
                    {t("auth_files.quota_auto_refresh")}
                  </p>
                  <div
                    className={
                      loading && filesLength === 0
                        ? "pointer-events-none opacity-60"
                        : ""
                    }
                  >
                    <Select
                      value={String(quotaAutoRefreshMs)}
                      onChange={(value) =>
                        setQuotaAutoRefreshMsRaw(
                          normalizeQuotaAutoRefreshMs(value),
                        )
                      }
                      options={[
                        {
                          value: "0",
                          label: t("auth_files.quota_refresh_off"),
                        },
                        { value: "60000", label: "60s" },
                        { value: "300000", label: "300s" },
                      ]}
                      aria-label={t("auth_files.quota_auto_refresh")}
                      className="w-full"
                      size="default"
                    />
                  </div>
                </div>
              </div>

              <div className="w-full">
                <div className={FILTER_FIELD_CLASS}>
                  <p className={FILTER_LABEL_CLASS}>
                    {t("auth_files.search")}
                  </p>
                  <TextInput
                    value={search}
                    onChange={(e) => setSearch(e.currentTarget.value)}
                    placeholder={t("auth_files_page.filename_hint")}
                    aria-label={t("auth_files.search")}
                    endAdornment={
                      <Search size={16} className="text-slate-400" />
                    }
                    size="default"
                  />
                </div>
              </div>
            </div>

            {/* Action row. The batch bar lives here rather than in a row of its
                own: selecting files used to append a third row and push the
                grid down, so the toolbar changed height as you worked. */}
            <div className="flex min-h-9 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <div
                  className={
                    loading && filesLength === 0
                      ? "pointer-events-none opacity-60"
                      : ""
                  }
                >
                  {renderFilesViewModeTabs}
                </div>
                {modelOwnerToolbarButton}
                {selectionToolbar}
              </div>

              <AuthFilesToolbarActions
                t={t}
                masked={masked}
                onToggleMask={onToggleMask}
                onGroupOverview={openGroupOverview}
                groupOverviewLoading={groupOverviewLoading}
                onRefresh={() => void refreshFilesAndQuota()}
                refreshDisabled={loading || usageLoading || refreshingAll}
                refreshSpinning={
                  loading || usageLoading || refreshingAll || statusUsageLoading
                }
                onUpload={onTriggerUpload}
                onPasteJson={onOpenPasteJson}
                onAddOAuth={onAddOAuth}
                uploading={uploading}
                onOpenWarmupPolicy={onOpenWarmupPolicy}
                configActionsMenu={configActionsMenu}
                showCardColumns={filesViewMode === "cards"}
                cardColumns={cardColumns}
                cardColumnOptions={cardColumnOptions}
                onCardColumnsChange={onCardColumnsChange}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
