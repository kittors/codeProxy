import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { VendorIcon } from "@code-proxy/assets";
import { FilterBar, type FilterField } from "@code-proxy/ui";
import type {
  AuthFileModelOwnerGroup,
  AuthFileStatusFilter,
  AuthFilesCardColumns,
  FilesViewMode,
  QuotaAutoRefreshMs,
} from "@code-proxy/domain";
import { AUTH_FILE_STATUS_FILTERS, normalizeProviderKey } from "@code-proxy/domain";
import { useAuthFilePermissions } from "../hooks/useAuthFilePermissions";
import { AuthFilesHeaderActions } from "./AuthFilesHeaderActions";
import { AuthFilesSelectionToolbar } from "./AuthFilesSelectionToolbar";
import { AuthFilesViewMenu } from "./AuthFilesViewMenu";

export interface AuthFilesToolbarSharedProps {
  /** 页头右边放按钮的位置；页头在页面上，按钮要的状态大多在列表这边。 */
  actionsSlot: HTMLElement | null;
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

/** 列表上方一行：视图、搜索、筛选、排布。页头的按钮和底部的批量条也从这里出。 */
export function AuthFilesToolbar({
  actionsSlot,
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
  const { canSelect } = useAuthFilePermissions();
  const filters: FilterField[] = [
    {
      id: "provider",
      label: t("auth_files_page.provider_filter"),
      allLabel: t("auth_files.all"),
      allCount: filterCounts.total,
      value: filter,
      emptyValue: "all",
      onChange: setFilter,
      options: filterChips
        .filter((key) => key !== "all")
        .map((key) => {
          const normalized = normalizeProviderKey(key);
          return {
            value: key,
            label: key,
            count: filterCounts.counts[normalized] ?? 0,
            icon: <VendorIcon modelId={normalized || key} size={14} />,
          };
        }),
    },
  ];
  // 一个自定义标签都没有时不出这一项。
  if (customTagOptions.length > 0 || normalizedTagFilter !== "") {
    filters.push({
      id: "tag",
      label: t("auth_files.tag_filter"),
      allLabel: t("auth_files.all_tags"),
      value: tagFilter,
      onChange: setTagFilter,
      options: customTagOptions.map((tag) => ({ value: tag, label: tag })),
    });
  }
  filters.push({
    id: "status",
    label: t("auth_files.status_filter"),
    allLabel: t("auth_files.status_filter_all"),
    value: statusFilter,
    emptyValue: "all",
    onChange: (value) => setStatusFilter(value as AuthFileStatusFilter),
    options: AUTH_FILE_STATUS_FILTERS.filter(
      (value) =>
        value !== "all" && (value === statusFilter || (statusFilterCounts[value] ?? 0) > 0),
    ).map((value) => ({
      value,
      label: t(`auth_files.status_filter_${value}`),
      count: statusFilterCounts[value] ?? 0,
    })),
  });
  const pending = loading && filesLength === 0;

  return (
    <>
      {actionsSlot
        ? createPortal(
            <AuthFilesHeaderActions
              masked={masked}
              onToggleMask={onToggleMask}
              quotaAutoRefreshMs={quotaAutoRefreshMs}
              onQuotaAutoRefreshChange={setQuotaAutoRefreshMsRaw}
              pending={pending}
              onRefresh={() => void refreshFilesAndQuota()}
              refreshDisabled={loading || usageLoading || refreshingAll}
              refreshSpinning={loading || usageLoading || refreshingAll || statusUsageLoading}
              onAddOAuth={onAddOAuth}
              onUpload={onTriggerUpload}
              onPasteJson={onOpenPasteJson}
              uploading={uploading}
              onGroupOverview={openGroupOverview}
              groupOverviewLoading={groupOverviewLoading}
              onOpenConfig={openConfigModal}
              onOpenWarmupPolicy={onOpenWarmupPolicy}
              modelOwner={
                canSetModelOwnerGroup
                  ? {
                      label:
                        selectedModelOwnerGroup?.label ??
                        (selectedModelOwner || t("auth_files.auth_file_models_option")),
                      onOpen: onOpenModelOwnerDialog,
                    }
                  : undefined
              }
            />,
            actionsSlot,
          )
        : null}
      <FilterBar
        className="shrink-0"
        leading={
          <div className={pending ? "pointer-events-none opacity-60" : undefined}>
            {renderFilesViewModeTabs}
          </div>
        }
        search={{
          value: search,
          onChange: setSearch,
          placeholder: t("auth_files_page.filename_hint"),
        }}
        filters={filters}
        end={
          <AuthFilesViewMenu
            cardColumns={filesViewMode === "cards" ? cardColumns : null}
            onCardColumnsChange={onCardColumnsChange}
            selectable={canSelect && (selectableFilteredCount > 0 || selectedCount > 0)}
            allPageSelected={allPageSelected}
            onSelectPage={selectCurrentPage}
            pageCount={selectablePageCount}
            allFilteredSelected={allFilteredSelected}
            onSelectFiltered={selectFilteredFiles}
            filteredCount={selectableFilteredCount}
          />
        }
      />
      <AuthFilesSelectionToolbar
        selectedFileNames={selectedFileNames}
        setSelectedFileNames={setSelectedFileNames}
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
    </>
  );
}
