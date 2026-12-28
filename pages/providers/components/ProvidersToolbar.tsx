import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CheckSquare, ChevronDown, Download, Plus, Upload } from "@code-proxy/ui/icons";
import { Button, CountBadge, DropdownMenu, RefreshButton } from "@code-proxy/ui";
import { useOptionalAuth } from "@app/providers/AuthProvider";

export type ProvidersToolbarProps = {
  currentImportKind: string | null;
  currentTabItemsCount: number;
  selectedExportCount: number;
  allCurrentSelected: boolean;
  loading: boolean;
  onImportClick: () => void;
  onExport: () => void;
  onExportSelected: () => void;
  onSelectAll: (checked: boolean) => void;
  onRefresh: () => void;
  onAddCurrent: (() => void) | null;
  addLabel?: string;
  children?: ReactNode;
};

export function ProvidersToolbar({
  currentImportKind,
  currentTabItemsCount,
  selectedExportCount,
  allCurrentSelected,
  loading,
  onImportClick,
  onExport,
  onExportSelected,
  onSelectAll,
  onRefresh,
  onAddCurrent,
}: ProvidersToolbarProps) {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  const canWrite = auth?.can("providers.write") ?? true;
  const hasImportExport = currentImportKind !== null;
  const hasSelection = selectedExportCount > 0;

  return (
    <div
      data-testid="providers-batch-actions"
      className="flex flex-wrap items-center justify-start gap-1 sm:justify-end"
    >
      {hasImportExport ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="secondary">
              {t("common.more")}
              {hasSelection ? <CountBadge active>{selectedExportCount}</CountBadge> : null}
              <ChevronDown size={14} aria-hidden="true" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="min-w-48">
              <DropdownMenu.Item
                onSelect={() => onSelectAll(!allCurrentSelected)}
                disabled={currentTabItemsCount === 0}
              >
                <CheckSquare size={16} aria-hidden="true" />
                {allCurrentSelected
                  ? t("providers.batch_deselect_all")
                  : t("providers.batch_select_all")}
              </DropdownMenu.Item>
              <DropdownMenu.Separator />
              {canWrite ? (
                <DropdownMenu.Item onSelect={onImportClick}>
                  <Upload size={16} aria-hidden="true" />
                  {t("providers.import_json")}
                </DropdownMenu.Item>
              ) : null}
              <DropdownMenu.Item onSelect={onExport} disabled={currentTabItemsCount === 0}>
                <Download size={16} aria-hidden="true" />
                {t("providers.export_json")}
              </DropdownMenu.Item>
              {hasSelection ? (
                <DropdownMenu.Item onSelect={onExportSelected}>
                  <Download size={16} aria-hidden="true" />
                  {t("providers.export_selected_json")}
                </DropdownMenu.Item>
              ) : null}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : null}

      <RefreshButton onClick={onRefresh} busy={loading} />

      {canWrite && onAddCurrent ? (
        <Button variant="primary" onClick={onAddCurrent} className="ml-1">
          <Plus size={16} />
          {t("providers.add_new")}
        </Button>
      ) : null}
    </div>
  );
}
