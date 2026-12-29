import { useTranslation } from "react-i18next";
import { Button, copyTextToClipboard, DropdownMenu, useToast } from "@code-proxy/ui";
import { ChevronDown, Copy, ExternalLink } from "@code-proxy/ui/icons";
import { keyUsageUrl, portalUrl } from "@features/portal-links";

const ADDRESSES = [
  { id: "portal", url: portalUrl },
  { id: "key", url: keyUsageUrl },
] as const;

/**
 * 发给用户的两个地址。以前占一整张卡，其实只有第一次发出去时才用得上，所以收进页头：
 * 一个菜单复制，一个菜单打开看看。每条都写清给谁用，免得发错。
 */
export function PortalAddressMenus() {
  const { t } = useTranslation();
  const { notify } = useToast();

  const copy = async (id: string, url: string) => {
    const name = t(`portal_settings.address.${id}`);
    const ok = await copyTextToClipboard(url);
    notify(
      ok
        ? { type: "success", message: t("portal_settings.address.copied", { name }) }
        : { type: "error", message: t("portal_settings.address.copy_failed", { url }) },
    );
  };

  const menu = (action: "copy" | "open") => (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button>
          {action === "copy" ? (
            <Copy size={16} aria-hidden="true" />
          ) : (
            <ExternalLink size={16} aria-hidden="true" />
          )}
          {t(`portal_settings.address.${action}`)}
          <ChevronDown size={14} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="w-72">
          {ADDRESSES.map(({ id, url }) => (
            <DropdownMenu.Item
              key={id}
              className="!h-auto !items-start !py-2"
              onSelect={() => {
                if (action === "copy") void copy(id, url());
                else window.open(url(), "_blank", "noopener,noreferrer");
              }}
            >
              <span className="min-w-0 whitespace-normal">
                <span className="block text-sm leading-5 font-medium">
                  {t(`portal_settings.address.${id}`)}
                </span>
                <span className="block text-xs leading-4 text-sn-label3">
                  {t(`portal_settings.address.${id}_hint`)}
                </span>
              </span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );

  return (
    <>
      {menu("copy")}
      {menu("open")}
    </>
  );
}
