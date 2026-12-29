import { useTranslation } from "react-i18next";
import { useCan } from "@app/providers/useCan";
import { Button, Callout, DocsLink, PageHeader, Skeleton } from "@code-proxy/ui";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { PortalAddresses } from "./PortalAddresses";
import { PortalBoard } from "./PortalBoard";

/**
 * 门户设置只管所有人看到什么：一条公告、一组开关。
 *
 * 以前「公开服务状态」和「哪个模板能看服务状态」是两道开关，模板的例外也在这里改，同一件事要对着
 * 两张卡想半天。现在一件事一个开关；某些人不一样，去他们的额度模板里单独设置；某个人为什么看不到，
 * 在门户用户的更多操作里查。
 */
export function PortalSettingsPage() {
  const { t } = useTranslation();
  const canWrite = useCan()("tenant_settings.write");
  const state = useConfigCapabilities();
  const capabilities = state.status === "ready" ? state.capabilities : null;
  const supported = capabilities && (capabilities.serviceStatus || capabilities.portalAccess);
  return (
    <section>
      <PageHeader
        title={t("shell.nav_portal_settings")}
        meta={<DocsLink page="admin/portal-settings" />}
        description={t("portal_settings.description")}
      />
      <div className="flex flex-col gap-4">
        {state.status === "loading" ? (
          <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
            <Skeleton className="block h-[36rem] w-full max-lg:order-2" rounded="lg" />
            <Skeleton className="block h-60 w-full lg:h-[30rem]" rounded="lg" />
          </div>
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
        {capabilities && !supported ? (
          <Callout tone="info">{t("portal_settings.unsupported")}</Callout>
        ) : null}
        {/* 没有画面可挨着时，地址照样给：发给用户的就是它们。 */}
        {state.status === "error" || (capabilities && !supported) ? <PortalAddresses /> : null}
        {capabilities && supported ? (
          <PortalBoard capabilities={capabilities} canWrite={canWrite} />
        ) : null}
      </div>
    </section>
  );
}
