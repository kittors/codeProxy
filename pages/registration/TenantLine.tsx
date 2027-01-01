import { useTranslation } from "react-i18next";
import { Button, copyTextToClipboard, Skeleton, StatusTag, useToast } from "@code-proxy/ui";
import { Copy } from "@code-proxy/ui/icons";
import { tenantPortalUrl } from "@features/portal-links";
import { tenantLabel, type RegistrationState } from "./useRegistration";

/**
 * 页头那一行：管的是哪个租户、现在能不能注册、发给别人的是哪个链接。每个页签上都在，切换租户后一起变。
 * 注册到哪一家只看这个链接，所以没开放时也照样写着，旁边说明现在用不了。
 */
export function TenantLine({ state }: { state: RegistrationState }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { overview, settings } = state;
  if (!overview || !settings) {
    return (
      <div className="flex min-h-6 items-center">
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
    );
  }
  const url = tenantPortalUrl(overview.tenant_slug);
  const missing = settings.enabled ? overview.missing.length : 0;
  const copy = async () => {
    const ok = await copyTextToClipboard(url);
    notify(
      ok
        ? { type: "success", message: t("registration.address.copied") }
        : { type: "error", message: t("registration.copy_failed", { text: url }) },
    );
  };
  return (
    <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-medium text-sn-label">{tenantLabel(t, overview)}</span>
        {settings.enabled && overview.open ? (
          <StatusTag tone="ok">{t("registration.address.open")}</StatusTag>
        ) : missing > 0 ? (
          <StatusTag tone="warn">{t("registration.address.waiting", { count: missing })}</StatusTag>
        ) : (
          <StatusTag>{t("registration.address.closed")}</StatusTag>
        )}
      </span>
      <span className="flex min-w-0 items-center gap-1">
        <span className="mr-1 shrink-0 text-xs">{t("registration.address.label")}</span>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="sn-link min-w-0 truncate font-mono text-xs"
          title={url}
        >
          {url.replace(/^https?:\/\//, "")}
        </a>
        <Button
          variant="ghost"
          size="xs"
          aria-label={t("registration.address.copy")}
          title={t("registration.address.copy")}
          onClick={() => void copy()}
        >
          <Copy size={14} aria-hidden="true" />
        </Button>
      </span>
    </div>
  );
}
