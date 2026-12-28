import { useTranslation } from "react-i18next";
import { Building2, Plus } from "@code-proxy/ui/icons";
import { Button, RefreshButton } from "@code-proxy/ui";
import { CatalogSyncButton } from "./CatalogSyncButton";

/** 模型页右上角的操作；同步和厂商管理只属于「模型库」这一栏。 */
export function ModelsHeaderActions({
  library,
  canSync,
  canWrite,
  busy,
  onReload,
  onManageOwners,
  onAdd,
}: {
  library: boolean;
  canSync: boolean;
  canWrite: boolean;
  busy: boolean;
  onReload: () => Promise<void>;
  onManageOwners: () => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {library && canSync ? <CatalogSyncButton onCatalogChanged={onReload} /> : null}
      {library ? (
        <Button variant="secondary" onClick={onManageOwners}>
          <Building2 size={16} />
          {t("models_page.tab_owner_management")}
        </Button>
      ) : null}
      <RefreshButton onClick={() => void onReload()} busy={busy} />
      {canWrite ? (
        <Button variant="primary" onClick={onAdd}>
          <Plus size={16} />
          {t("models_page.add_model")}
        </Button>
      ) : null}
    </>
  );
}
