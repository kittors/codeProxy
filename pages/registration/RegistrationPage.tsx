import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  Callout,
  DocsLink,
  EmptyState,
  PageHeader,
  ScrollFade,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@code-proxy/ui";
import { useCan } from "@app/providers/useCan";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { InvitesTab } from "./InvitesTab";
import { MailTab } from "./MailTab";
import { RecordsTab } from "./RecordsTab";
import { RulesTab } from "./RulesTab";
import { SettingsTab } from "./SettingsTab";
import { TenantLine } from "./TenantLine";
import { useRegistration, type RegistrationState } from "./useRegistration";

const TABS = ["settings", "rules", "invites", "records", "mail"] as const;
type TabKey = (typeof TABS)[number];

/**
 * 注册与邀请码：用户能不能自己开账号、要不要邀请码、邀请来人给什么，验证码用什么邮箱发，都在这一页。
 * 每个租户各管各的，页头写着现在管的是哪一家。看的是哪个页签写在地址栏里，别处可以直接链过来。
 */
export function RegistrationPage() {
  const { t } = useTranslation();
  const capabilities = useConfigCapabilities();
  const [params, setParams] = useSearchParams();
  const tab: TabKey = TABS.find((item) => item === params.get("tab")) ?? "settings";
  const supported = capabilities.status === "ready" && capabilities.capabilities.registration;
  const unsupported = capabilities.status === "ready" && !supported;
  const state = useRegistration(supported);
  const show = (next: TabKey) =>
    setParams(
      (current) => {
        const query = new URLSearchParams(current);
        if (next === "settings") query.delete("tab");
        else query.set("tab", next);
        query.delete("invite");
        query.delete("kind");
        return query;
      },
      { replace: true },
    );
  const lost = unsupported || capabilities.status === "error" || (!state.overview && state.error !== "");

  return (
    <section data-page-fill="always" className="flex min-h-0 flex-1 flex-col">
      <Tabs value={tab} onValueChange={(next) => show(next as TabKey)}>
        <PageHeader
          title={t("shell.nav_registration")}
          meta={<DocsLink page="admin/registration" />}
          description={lost ? t("registration.description") : <TenantLine state={state} />}
        >
          {unsupported ? null : (
            <TabsList aria-label={t("shell.nav_registration")} className="max-w-full">
              {TABS.map((item) => (
                <TabsTrigger key={item} value={item}>
                  {t(`registration.tab.${item}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          )}
        </PageHeader>
        {capabilities.status === "loading" ? <Loading /> : null}
        {capabilities.status === "error" ? <Failed message={capabilities.message} onRetry={capabilities.reload} /> : null}
        {/* 旧后端没有这些接口：没声明就不发请求。 */}
        {unsupported ? (
          <EmptyState
            fill
            scene="update"
            title={t("registration.unsupported_title")}
            description={t("registration.unsupported_desc")}
          />
        ) : null}
        {supported ? (
          <Workspace
            state={state}
            billing={capabilities.capabilities.billing}
            inviteId={params.get("invite") ?? ""}
            onClearInvite={() =>
              setParams(
                (current) => {
                  const query = new URLSearchParams(current);
                  query.delete("invite");
                  return query;
                },
                { replace: true },
              )
            }
          />
        ) : null}
      </Tabs>
    </section>
  );
}

function Workspace({
  state,
  billing,
  inviteId,
  onClearInvite,
}: {
  state: RegistrationState;
  billing: boolean;
  inviteId: string;
  onClearInvite: () => void;
}) {
  const canWrite = useCan()("end_users.write");
  if (!state.overview) return state.error ? <Failed message={state.error} onRetry={() => void state.load()} /> : <Loading />;
  return (
    <>
      <TabsContent value="settings" className="mt-0 flex min-h-0 flex-1 flex-col">
        <Scroll>
          <SettingsTab state={state} canWrite={canWrite} billing={billing} />
        </Scroll>
      </TabsContent>
      <TabsContent value="rules" className="mt-0 flex min-h-0 flex-1 flex-col">
        <Scroll>
          <RulesTab state={state} canWrite={canWrite} />
        </Scroll>
      </TabsContent>
      <TabsContent value="invites" className="mt-0 flex min-h-0 flex-1 flex-col">
        <InvitesTab state={state} canWrite={canWrite} />
      </TabsContent>
      <TabsContent value="records" className="mt-0 flex min-h-0 flex-1 flex-col">
        <RecordsTab state={state} inviteId={inviteId} onClearInvite={onClearInvite} />
      </TabsContent>
      <TabsContent value="mail" className="mt-0 flex min-h-0 flex-1 flex-col">
        <Scroll>
          <MailTab state={state} canWrite={canWrite} />
        </Scroll>
      </TabsContent>
    </>
  );
}

/** 左右各让出 12px，悬停底色和焦点框才不会被滚动区的边裁掉。 */
function Scroll({ children }: { children: ReactNode }) {
  return (
    <ScrollFade className="-mx-3 min-h-0 flex-1 overflow-y-auto pointer-fine:overscroll-y-none">
      <div className="rg-body px-3 pb-6">{children}</div>
    </ScrollFade>
  );
}

function Loading() {
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
      <Skeleton className="block h-[36rem] w-full" rounded="lg" />
      <Skeleton className="block h-60 w-full lg:h-[32rem]" rounded="lg" />
    </div>
  );
}

function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Callout
      tone="danger"
      role="alert"
      actions={
        <Button size="sm" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      }
    >
      {message}
    </Callout>
  );
}
