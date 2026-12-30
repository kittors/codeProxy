import { useTranslation } from "react-i18next";
import { Button, copyTextToClipboard, SectionHeader, useToast } from "@code-proxy/ui";
import { Copy, ExternalLink } from "@code-proxy/ui/icons";
import { keyUsageUrl, portalUrl } from "@features/portal-links";

const ADDRESSES = [
  { id: "portal", url: portalUrl },
  { id: "key", url: keyUsageUrl },
] as const;

/** 发给用户的两个地址：每条写清给谁用，后面直接是复制和打开，不用先点开菜单。 */
export function PortalAddresses() {
  const { t } = useTranslation();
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
        {ADDRESSES.map(({ id, url }) => {
          const name = t(`portal_settings.address.${id}`);
          const address = url();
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
                className="col-span-2 truncate font-mono text-xs leading-5 text-sn-label2"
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
