import { useTranslation } from "react-i18next";
import { Button, RefreshButton } from "@code-proxy/ui";
import { Download, Trash2 } from "@code-proxy/ui/icons";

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
  /** 没有清除权限时不传，按钮也就不出现。 */
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {tab === "content" ? (
        <>
          <Button
            variant="ghost"
            onClick={onDownload}
            disabled={empty}
            aria-label={t("logs_page.download")}
            title={t("logs_page.download")}
          >
            <Download size={16} aria-hidden="true" />
          </Button>
          {onClear ? (
            <Button
              variant="ghost"
              onClick={onClear}
              disabled={busy}
              aria-label={t("logs_page.clear")}
              title={t("logs_page.clear")}
            >
              <Trash2 size={16} aria-hidden="true" />
            </Button>
          ) : null}
        </>
      ) : null}
      <RefreshButton
        onClick={onRefresh}
        busy={busy}
        label={t(tab === "content" ? "logs_page.refresh" : "logs_page.refresh_list")}
      />
    </>
  );
}
