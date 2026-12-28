import { useTranslation } from "react-i18next";
import { Button } from "@code-proxy/ui";
import { Download, RefreshCw, Trash2 } from "@code-proxy/ui/icons";

/** 页头右侧：两个标签都能刷新，下载和清除只对当前日志有用。 */
export function LogsHeaderActions({
  tab,
  busy,
  empty,
  onRefresh,
  onDownload,
  onClear,
}: {
  tab: "content" | "errors";
  busy: boolean;
  empty: boolean;
  onRefresh: () => void;
  onDownload: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Button variant="secondary" onClick={onRefresh} disabled={busy}>
        <RefreshCw
          size={14}
          aria-hidden="true"
          className={busy ? "motion-safe:animate-spin" : undefined}
        />
        {t(tab === "content" ? "logs_page.refresh" : "logs_page.refresh_list")}
      </Button>
      {tab === "content" ? (
        <>
          <Button variant="secondary" onClick={onDownload} disabled={empty}>
            <Download size={14} aria-hidden="true" />
            {t("logs_page.download")}
          </Button>
          <Button variant="secondary" onClick={onClear} disabled={busy}>
            <Trash2 size={14} aria-hidden="true" />
            {t("logs_page.clear")}
          </Button>
        </>
      ) : null}
    </>
  );
}
