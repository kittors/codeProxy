import { useTranslation } from "react-i18next";
import type { ManagementPrincipal } from "@code-proxy/api-client";
import { ForbiddenPage } from "@pages/forbidden/ForbiddenPage";
import {
  buildSidebarFromMenus,
  entriesToSections,
  mergeSidebarEntries,
  type SidebarNavItem,
} from "./layout/shell/navModel";
import { useAuth } from "./providers/AuthProvider";

/** 侧边栏里第一个他能打开的页面，顺序和侧边栏一致；一个都没有返回 null。 */
export function firstAllowedPage(
  principal: ManagementPrincipal | null,
  can: (permission: string) => boolean,
): SidebarNavItem | null {
  const { primaryItems, groups } = buildSidebarFromMenus(
    (principal?.menus ?? []).filter((menu) => menu.enabled && menu.visible),
  );
  return (
    entriesToSections(mergeSidebarEntries(primaryItems, groups))
      .flatMap((section) => section.items)
      .find((item) => !item.external && (!item.permission || can(item.permission))) ?? null
  );
}

/** 按人给出路：固定指向仪表盘的话，没有仪表盘权限的人点了还是回到这里。 */
export function ForbiddenRoute() {
  const { t } = useTranslation();
  const {
    can,
    state: { principal },
  } = useAuth();
  const page = firstAllowedPage(principal, can);
  return (
    <ForbiddenPage
      noRole={principal?.kind === "user_session" && !principal.roles?.length}
      target={
        page && {
          to: page.to,
          label:
            page.menuCode === "dashboard"
              ? t("forbidden.back_to_dashboard")
              : t("forbidden.open_first", { name: t(page.i18nKey) }),
        }
      }
    />
  );
}
