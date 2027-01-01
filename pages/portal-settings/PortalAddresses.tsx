import { useTranslation } from "react-i18next";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { Button, copyTextToClipboard, SectionHeader, useToast } from "@code-proxy/ui";
import { Copy, ExternalLink } from "@code-proxy/ui/icons";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { keyUsageUrl, portalUrl, tenantPortalUrl } from "@features/portal-links";

/**
 * 发给用户的地址：每条写清给谁用，后面直接是复制和打开，不用先点开菜单。
 *
 * 开放注册只认带租户的那个地址，所以它排在最前面，切换租户就跟着变；不带租户的谁家的用户都能登录，但
 * 注册不了。旧后端不认租户，还是原来的两个。
 */
export function PortalAddresses() {
  const { t } = useTranslation();
  const backend = useConfigCapabilities();
  const slug = useOptionalAuth()?.state?.principal?.effective_tenant?.slug ?? "";
  const byTenant = backend.status === "ready" && backend.capabilities.registration && slug !== "";
  const addresses = [
    ...(byTenant ? [{ id: "tenant", address: tenantPortalUrl(slug) }] : []),
    { id: byTenant ? "any_tenant" : "portal", address: portalUrl() },
    { id: "key", address: keyUsageUrl() },
  ];
  const { notify } = useToast();

  const copy = async (name: string, url: string) => {
    const ok = await copyTextToClipboard(url);
    notify(
      ok
        ? { type: "success", message: t("portal_settings.address.copied", { name }) }
        : { type: "error", message: t("portal_settings.address.copy_failed", { url }) },
    );
  };

  return (
    <section>
      <SectionHeader
        title={t("portal_settings.address.title")}
        description={t("portal_settings.address.desc")}
      />
      <ul className="mt-4 grid gap-5">
        {addresses.map(({ id, address }) => {
          const name = t(`portal_settings.address.${id}`);
          return (
            <li key={id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2">
              <div className="min-w-0">
                <p className="text-sm leading-5 font-medium text-sn-label">{name}</p>
                <p className="mt-0.5 text-xs leading-5 text-sn-label3">
                  {t(`portal_settings.address.${id}_hint`)}
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t("portal_settings.address.copy_named", { name })}
                  title={t("portal_settings.address.copy")}
                  onClick={() => void copy(name, address)}
                >
                  <Copy size={16} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t("portal_settings.address.open_named", { name })}
                  title={t("portal_settings.address.open")}
                  onClick={() => window.open(address, "_blank", "noopener,noreferrer")}
                >
                  <ExternalLink size={16} aria-hidden="true" />
                </Button>
              </div>
              <p
                className="col-span-2 wrap-anywhere font-mono text-xs leading-5 text-sn-label2"
                title={address}
              >
                {address.replace(/^https?:\/\//, "")}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
