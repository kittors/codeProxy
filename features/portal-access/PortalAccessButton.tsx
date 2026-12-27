import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@code-proxy/ui";
import { UserCog } from "@code-proxy/ui/icons";
import { PortalAccessDialog } from "./PortalAccessDialog";

/**
 * 「门户功能」：哪些权限模板的用户，在门户和 Key 查询页能用哪些功能。
 * 后端有没有这个接口（capabilities.portalAccess）、当前管理员能不能看由页面判断，这里只管打开。
 */
export function PortalAccessButton({ canWrite, size }: { canWrite: boolean; size?: "sm" }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size={size} onClick={() => setOpen(true)}>
        <UserCog size={size === "sm" ? 14 : 16} aria-hidden="true" />
        {t("portal_desk.access.title")}
      </Button>
      {open ? <PortalAccessDialog canWrite={canWrite} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
