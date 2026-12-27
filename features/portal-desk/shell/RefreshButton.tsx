import { useTranslation } from "react-i18next";
import { RefreshCw } from "@code-proxy/ui/icons";

/** 区块标题旁的刷新键：只有图标，读取时转着。 */
export function RefreshButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="dk-icon-btn" data-refresh="" disabled={busy} aria-label={t("common.refresh")} title={t("common.refresh")} onClick={onClick}>
      <RefreshCw size={16} className={busy ? "dk-spin" : undefined} />
    </button>
  );
}
