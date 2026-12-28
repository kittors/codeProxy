import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "@code-proxy/ui/icons";
import { Button, Modal, formatRelativeTime, useLiveNow } from "@code-proxy/ui";
import { useCatalogSync } from "../hooks/useCatalogSync";
import { CatalogSyncPanel } from "./CatalogSyncPanel";

/**
 * 页头上的一颗「自动更新」：圆点说明开着、关着还是上次没成功，后面写最近一次是多久以前。
 * 开关、间隔、立即核对和最近变动都在点开的弹窗里。
 */
export function CatalogSyncButton({
  onCatalogChanged,
}: {
  onCatalogChanged: () => Promise<unknown>;
}) {
  const { t, i18n } = useTranslation();
  const sync = useCatalogSync({ active: true, onCatalogChanged });
  const [open, setOpen] = useState(false);
  const now = useLiveNow(true, 30_000);
  const { state } = sync;
  const refresh = state.priceRefresh;
  const failed = Boolean(refresh?.error || sync.error || state.lastError);
  const on = Boolean(refresh?.enabled || state.enabled);
  const lastMs = Math.max(
    Date.parse(refresh?.checkedAt ?? "") || 0,
    Date.parse(state.lastSyncAt) || 0,
  );

  return (
    <>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        title={failed ? t("models_page.auto_update_failed") : undefined}
      >
        <span
          aria-hidden="true"
          className={`size-1.5 shrink-0 rounded-full ${failed ? "bg-amber-500" : on ? "bg-emerald-500" : "bg-sn-label-off"}`}
        />
        {t("models_page.auto_update")}
        <span className="font-normal text-sn-label3">
          {failed
            ? t("models_page.auto_update_failed")
            : !on
              ? t("models_page.auto_update_off")
              : lastMs > 0
                ? formatRelativeTime(lastMs, Math.max(now, lastMs), i18n.language)
                : null}
        </span>
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("models_page.auto_update")}
        icon={<RefreshCw />}
        size="md"
      >
        <CatalogSyncPanel sync={sync} />
      </Modal>
    </>
  );
}
