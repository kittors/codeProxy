import { useTranslation } from "react-i18next";
import { useCan } from "@app/providers/useCan";
import { Button, Callout, Card, CopyButton, DocsLink, PageHeader, Skeleton } from "@code-proxy/ui";
import { ExternalLink } from "@code-proxy/ui/icons";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { keyUsageUrl, portalUrl } from "@features/portal-links";
import { PortalAccessCard } from "./PortalAccessCard";
import { PortalStatusCard } from "./PortalStatusCard";

function AddressRow({ label, hint, url }: { label: string; hint: string; url: string }) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0">
      <p className="text-sm font-medium text-sn-label">{label}</p>
      <p className="mt-0.5 text-xs leading-5 text-sn-label3">{hint}</p>
      <div className="mt-2 flex min-w-0 items-center gap-1 rounded-inner bg-sn-subtle py-1 pr-1 pl-3">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-sn-label2" title={url}>
          {url}
        </span>
        <CopyButton value={url} label={t("portal_settings.copy_address", { name: label })} />
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label={t("portal_settings.open_address", { name: label })}
          data-tooltip={t("portal_settings.open_address", { name: label })}
          className="sn-btn sn-ghost sn-xs sn-ibtn shrink-0"
        >
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/**
 * 管门户的几件事放在一页：地址发给谁、对用户公开什么、哪些用户能用哪些功能。
 *
 * 以前这几项分别在门户账号页的「更多设置」菜单和权限模板页的按钮里，都是弹窗，同一个弹窗还有
 * 两个入口，不知道的人找不到。
 */
export function PortalSettingsPage() {
  const { t } = useTranslation();
  const canWrite = useCan()("tenant_settings.write");
  const state = useConfigCapabilities();
  return (
    <section>
      <PageHeader
        title={t("shell.nav_portal_settings")}
        meta={<DocsLink page="admin/portal-settings" />}
        description={t("portal_settings.description")}
      />
      <div className="flex flex-col gap-4">
        <Card
          title={t("portal_settings.addresses_title")}
          description={t("portal_settings.addresses_desc")}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <AddressRow
              label={t("portal_settings.portal_label")}
              hint={t("portal_settings.portal_hint")}
              url={portalUrl()}
            />
            <AddressRow
              label={t("portal_settings.key_label")}
              hint={t("portal_settings.key_hint")}
              url={keyUsageUrl()}
            />
          </div>
        </Card>
        {state.status === "loading" ? (
          <>
            <Skeleton className="block h-80 w-full rounded-xl" />
            <Skeleton className="block h-96 w-full rounded-xl" />
          </>
        ) : null}
        {state.status === "error" ? (
          <Callout
            tone="danger"
            role="alert"
            actions={
              <Button size="sm" onClick={state.reload}>
                {t("common.retry")}
              </Button>
            }
          >
            {state.message}
          </Callout>
        ) : null}
        {/* 旧后端没有这些接口：没声明就不出现，也不发请求。 */}
        {state.status === "ready" && state.capabilities.serviceStatus ? (
          <PortalStatusCard canWrite={canWrite} />
        ) : null}
        {state.status === "ready" && state.capabilities.portalAccess ? (
          <PortalAccessCard canWrite={canWrite} />
        ) : null}
      </div>
    </section>
  );
}
