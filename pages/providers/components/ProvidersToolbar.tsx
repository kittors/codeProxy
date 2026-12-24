import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CheckSquare, Download, Plus, RefreshCw, Upload } from "@code-proxy/ui/icons";
import { Button, CountBadge, DropdownMenu } from "@code-proxy/ui";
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
    // 按钮直接排在内容区上，不再垫一条灰底：按钮本身有阴影描边，底条只是又多一层框。
    <div
      data-testid="providers-batch-actions"
      className="flex flex-wrap items-center justify-start gap-2 sm:justify-end"
    >
      {hasImportExport ? (
        <>
          {canWrite ? (
            <Button variant="secondary" onClick={onImportClick}>
              <Upload size={16} />
              {t("providers.import_json")}
            </Button>
          ) : null}

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button variant="secondary" disabled={currentTabItemsCount === 0}>
                <Download size={16} />
                {t("providers.export_json")}
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="start" sideOffset={6}>
                <DropdownMenu.Item onSelect={() => onExport()}>
                  {t("providers.export_json")}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={() => onExportSelected()}
                  disabled={selectedExportCount === 0}
                >
                  {t("providers.export_selected_json")}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <Button
            variant="secondary"
            onClick={() => onSelectAll(!allCurrentSelected)}
            disabled={currentTabItemsCount === 0}
          >
            <CheckSquare size={16} />
            {allCurrentSelected
              ? t("providers.batch_deselect_all")
              : t("providers.batch_select_all")}
            {hasSelection ? (
              <CountBadge active>{selectedExportCount}</CountBadge>
            ) : null}
          </Button>
        </>
      ) : null}

      <Button variant="secondary" onClick={onRefresh} disabled={loading}>
        <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        {t("providers.refresh")}
      </Button>

      {canWrite && onAddCurrent ? (
        <Button variant="primary" onClick={onAddCurrent}>
          <Plus size={16} />
          {t("providers.add_new")}
        </Button>
      ) : null}
    </div>
  );
}
