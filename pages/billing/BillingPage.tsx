import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  apiKeyPermissionProfilesApi,
  billingAdminApi,
  type ApiKeyPermissionProfile,
  type BillingBinding,
  type BillingPlan,
  type BillingSettings,
  type BillingTargetKind,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  EmptyState,
  PageHeader,
  ScrollFade,
  SkeletonGroup,
  SkeletonSettings,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@code-proxy/ui";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { BindingsTab } from "./BindingsTab";
import { GatewaySettingsTab } from "./GatewaySettingsTab";
import { OrdersTab } from "./OrdersTab";
import { PlansTab } from "./PlansTab";

type BillingTabKey = "gateway" | "plans" | "bindings" | "orders";

function BillingWorkspace() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  const canWrite = auth?.can("tenant_settings.write") ?? true;
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTabParam = searchParams.get("tab");
  const [tab, setTab] = useState<BillingTabKey>(
    initialTabParam === "plans" ||
      initialTabParam === "bindings" ||
      initialTabParam === "orders"
      ? initialTabParam
      : "gateway",
  );
  const [initialTarget, setInitialTarget] = useState<{
    kind: BillingTargetKind;
    id: string;
  } | null>(() => {
    const kind = searchParams.get("target_kind");
    const id = searchParams.get("target_id");
    if ((kind === "api_key" || kind === "end_user") && id) {
      return { kind, id };
    }
    return null;
  });

  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [bindings, setBindings] = useState<BillingBinding[]>([]);
  const [profiles, setProfiles] = useState<ApiKeyPermissionProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      // 目标账号与 API Key 改为弹窗内通过 `/billing/targets` 按需分页搜索，
      // 彻底避免进入支付页时全量拉取用户与逐用户 N+1 请求 listKeys。
      const [st, pl, bd, profileRes] = await Promise.all([
        billingAdminApi.getSettings(),
        billingAdminApi.listPlans(),
        billingAdminApi.listBindings(),
        apiKeyPermissionProfilesApi
          .listDetailed()
          .catch(() => ({ items: [] as ApiKeyPermissionProfile[] })),
      ]);
      setSettings(st);
      setPlans(pl);
      setBindings(bd);
      setProfiles(profileRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("billing.load_failed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleClearInitialTarget = useCallback(() => {
    setInitialTarget(null);
    if (searchParams.has("target_kind") || searchParams.has("target_id")) {
      const next = new URLSearchParams(searchParams);
      next.delete("target_kind");
      next.delete("target_id");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  if (loading && !settings) {
    return <BillingLoading />;
  }

  if (error || !settings) {
    return (
      <Callout
        tone="danger"
        title={t("billing.load_failed")}
        actions={
          <Button size="sm" variant="secondary" onClick={() => void loadWorkspace()}>
            {t("common.retry")}
          </Button>
        }
      >
        {error}
      </Callout>
    );
  }

  // 全部 4 个页签共用同一套定高单骨架（data-page-fill="always"）：
  // 统一页头与顶部页签栏永远固定不动（无需 sticky/-mx-6 负边距），杜绝跨页签切换时的上下跳动
  // 及负边距背景块覆盖工作板左描边的问题；表单/卡片类页签在各自 TabsContent 内部平滑滚动。
  return (
    <section
      data-page-fill="always"
      className="flex min-h-0 flex-1 flex-col"
    >
      <Tabs value={tab} onValueChange={(next) => setTab(next as BillingTabKey)}>
        <PageHeader title={t("shell.nav_billing")}>
          <TabsList aria-label={t("shell.nav_billing")} className="max-w-full">
            <TabsTrigger value="gateway">{t("billing_admin.tab_gateway")}</TabsTrigger>
            <TabsTrigger value="plans">{t("billing_admin.tab_plans")}</TabsTrigger>
            <TabsTrigger value="bindings">{t("billing_admin.tab_bindings")}</TabsTrigger>
            <TabsTrigger value="orders">{t("billing_admin.tab_orders")}</TabsTrigger>
          </TabsList>
        </PageHeader>

        <TabsContent value="gateway" className="mt-0 flex min-h-0 flex-1 flex-col">
          <ScrollFade className="min-h-0 flex-1 overflow-y-auto pointer-fine:overscroll-y-none">
            <div className="pb-2">
              <GatewaySettingsTab settings={settings} canWrite={canWrite} onSaved={setSettings} />
            </div>
          </ScrollFade>
        </TabsContent>

        <TabsContent value="plans" className="mt-0 flex min-h-0 flex-1 flex-col">
          <ScrollFade className="min-h-0 flex-1 overflow-y-auto pointer-fine:overscroll-y-none">
            <div className="pb-2">
              <PlansTab
                plans={plans}
                profiles={profiles}
                canWrite={canWrite}
                onReload={loadWorkspace}
              />
            </div>
          </ScrollFade>
        </TabsContent>

        <TabsContent value="bindings" className="mt-0 flex min-h-0 flex-1 flex-col">
          <BindingsTab
            bindings={bindings}
            plans={plans}
            canWrite={canWrite}
            initialTarget={initialTarget}
            onClearInitialTarget={handleClearInitialTarget}
            onReload={loadWorkspace}
          />
        </TabsContent>

        <TabsContent value="orders" className="mt-0 flex min-h-0 flex-1 flex-col">
          <OrdersTab
            plans={plans}
            canWrite={canWrite}
            onOrderMutated={loadWorkspace}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}

/** 等能力声明、等配置时的样子：标题和页签照常，下面是「网关」页的几张设置卡。 */
function BillingLoading() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-1 flex-col">
      <Tabs value="gateway" onValueChange={() => undefined}>
        <PageHeader title={t("shell.nav_billing")}>
          <TabsList aria-label={t("shell.nav_billing")} className="max-w-full">
            <TabsTrigger value="gateway">{t("billing_admin.tab_gateway")}</TabsTrigger>
            <TabsTrigger value="plans">{t("billing_admin.tab_plans")}</TabsTrigger>
            <TabsTrigger value="bindings">{t("billing_admin.tab_bindings")}</TabsTrigger>
            <TabsTrigger value="orders">{t("billing_admin.tab_orders")}</TabsTrigger>
          </TabsList>
        </PageHeader>
      </Tabs>
      <SkeletonGroup label={t("common.loading")} className="space-y-4">
        <SkeletonSettings rows={["button", "switch", "input"]} />
        <SkeletonSettings rows={["switch", "input", "input", "button"]} />
      </SkeletonGroup>
    </section>
  );
}

export function BillingPage() {
  const { t } = useTranslation();
  const caps = useConfigCapabilities();

  if (caps.status === "loading") {
    return <BillingLoading />;
  }
  if (caps.status === "error") {
    return (
      <Callout
        tone="danger"
        title={t("billing.load_failed")}
        actions={
          <Button size="sm" variant="secondary" onClick={caps.reload}>
            {t("common.retry")}
          </Button>
        }
      >
        {caps.message}
      </Callout>
    );
  }
  if (!caps.capabilities.billing) {
    return (
      <section className="flex flex-col">
        <PageHeader title={t("shell.nav_billing")} />
        <EmptyState
          fill
          scene="update"
          title={t("billing_admin.unsupported_backend_title")}
          description={t("billing_admin.unsupported_backend_desc")}
        />
      </section>
    );
  }
  return <BillingWorkspace />;
}
