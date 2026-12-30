import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useCan } from "@app/providers/useCan";
import {
  Button,
  Callout,
  DocsLink,
  PageHeader,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@code-proxy/ui";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { PortalAddresses } from "./PortalAddresses";
import { PortalBoard } from "./PortalBoard";
import { settingsTabsOf } from "./settingsTabs";

/**
 * 门户设置只管所有人看到什么：有哪些功能、长什么样、挂什么公告，一件事一个标签。
 *
 * 某些人不一样，去他们的额度模板里单独设置；某个人为什么看不到，在门户用户的更多操作里查。看的是
 * 哪个标签写在地址栏里，链接发给别人看到的是同一个。
 */
export function PortalSettingsPage() {
  const { t } = useTranslation();
  const canWrite = useCan()("tenant_settings.write");
  const state = useConfigCapabilities();
  const capabilities = state.status === "ready" ? state.capabilities : null;
  const supported = capabilities && (capabilities.serviceStatus || capabilities.portalAccess);
  const tabs = capabilities && supported ? settingsTabsOf(capabilities) : [];
  const [params, setParams] = useSearchParams();
  const tab = tabs.find((item) => item === params.get("tab")) ?? "features";
  const openTab = (next: string) =>
    setParams(
      (current) => {
        const query = new URLSearchParams(current);
        if (next === "features") query.delete("tab");
        else query.set("tab", next);
        return query;
      },
      { replace: true },
    );

  return (
    <Tabs value={tab} onValueChange={openTab}>
      <section>
        <PageHeader
          title={t("shell.nav_portal_settings")}
          meta={<DocsLink page="admin/portal-settings" />}
          description={t("portal_settings.description")}
        >
          {state.status === "loading" ? (
            <Skeleton className="block h-8 w-64 max-w-full" rounded="full" />
          ) : tabs.length ? (
            <TabsList aria-label={t("shell.nav_portal_settings")}>
              {tabs.map((item) => (
                <TabsTrigger key={item} value={item}>
                  {t(`portal_settings.tab.${item}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          ) : null}
        </PageHeader>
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
        {state.status === "error" || (capabilities && !supported) ? (
          <div className="mt-6">
            <PortalAddresses />
          </div>
        ) : null}
        {capabilities && supported ? (
          <PortalBoard tab={tab} capabilities={capabilities} canWrite={canWrite} />
        ) : null}
      </section>
    </Tabs>
  );
}
