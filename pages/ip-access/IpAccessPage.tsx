import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "@code-proxy/ui/icons";
import { ipAccessApi, type IpAccessEffect, type IpAccessStatus } from "@code-proxy/api-client";
import {
  Button,
  NumberFlow,
  PageHeader,
  StatusTag,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
  useToast,
} from "@code-proxy/ui";
import { AccessRulesTab } from "./AccessRulesTab";
import { AttemptsTab } from "./AttemptsTab";
import { ProtectionPolicyTab } from "./ProtectionPolicyTab";
import { ThreatOverviewTab } from "./ThreatOverviewTab";
import { TrustBanner } from "./TrustBanner";

type TabKey = "overview" | "rules" | "policy" | "attempts";

export function IpAccessPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [tab, setTab] = useState<TabKey>("overview");
  const [status, setStatus] = useState<IpAccessStatus | null>(null);
  const [pendingRule, setPendingRule] = useState<{ cidr: string; effect: IpAccessEffect } | null>(
    null,
  );
  const [inspectIp, setInspectIp] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await ipAccessApi.status());
    } catch (error) {
      notify({
        type: "error",
        message: error instanceof Error ? error.message : t("ip_access.load_failed"),
      });
    }
  }, [notify, t]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const openRuleForm = useCallback((cidr: string, effect: IpAccessEffect) => {
    setPendingRule({ cidr, effect });
    setTab("rules");
  }, []);

  const inspectSource = useCallback((ipPrefix: string) => {
    setInspectIp(ipPrefix);
    setTab("attempts");
  }, []);

  const afterRulesChanged = useCallback(() => {
    // The overview annotates each source with its current rule standing, so a ban
    // made here has to invalidate it or the row keeps reading "no action".
    setRefreshToken((value) => value + 1);
    void loadStatus();
  }, [loadStatus]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    setRefreshToken((value) => value + 1);
    await loadStatus();
    setRefreshing(false);
  }, [loadStatus]);

  return (
    <section data-page-fill="always" className="flex min-h-0 flex-1 flex-col">
      {/*
        不再包一层卡片：外壳内容区就是这一页的面板，标题、页签、筛选、表格直接落在上面（同请求日志页）。
        各页签自己的筛选行、表格、分页也随之去掉左右内边距和分隔线，和标题左右对齐。
        状态提醒（TrustBanner）放在 PageHeader 的 meta 里、不另起一行，保证异步读回状态前后
        标题行、页签与表格位置都不跳动。
      */}
      <Tabs value={tab} onValueChange={(next) => setTab(next as TabKey)} size="sm">
        <PageHeader
          data-ip-access-header=""
          title={t("shell.nav_ip_access")}
          description={t("ip_access.page_description")}
          className="[&>div:first-child>div:first-child]:min-w-0 [&>div:first-child>div:first-child]:flex-nowrap"
          meta={
            <>
              {status ? (
                <div className="hidden shrink-0 items-center gap-2 min-[720px]:flex">
                  {typeof status.active_rules === "number" ? (
                    <Tag className="gap-1">
                      <span>{t("ip_access.stat_active_rules")}</span>
                      <span className="font-mono leading-none tabular-nums text-sn-label">
                        <NumberFlow
                          value={status.active_rules}
                          format={(v) => Math.round(v).toLocaleString()}
                        />
                      </span>
                    </Tag>
                  ) : null}
                  {status.auto_ban_mode ? (
                    <Tag className="gap-1">
                      <span>{t("ip_access.stat_auto_ban")}</span>
                      <span className="text-sn-label">
                        {t(`ip_access.auto_ban_mode_${status.auto_ban_mode}`, {
                          defaultValue: status.auto_ban_mode,
                        })}
                      </span>
                    </Tag>
                  ) : null}
                  {status.lockdown ? (
                    <StatusTag tone="warn">{t("ip_access.stat_lockdown_on")}</StatusTag>
                  ) : null}
                </div>
              ) : null}
              <TrustBanner status={status} onOpenPolicy={() => setTab("policy")} />
            </>
          }
          actions={
            <Button
              variant="ghost"
              onClick={() => void refreshAll()}
              disabled={refreshing}
              aria-busy={refreshing}
              aria-label={t("ip_access.refresh")}
              title={t("ip_access.refresh")}
            >
              <RefreshCw
                size={16}
                className={refreshing ? "motion-reduce:animate-none motion-safe:animate-spin" : ""}
                aria-hidden="true"
              />
            </Button>
          }
        >
          <TabsList aria-label={t("shell.nav_ip_access")} className="max-w-full">
            <TabsTrigger value="overview">{t("ip_access.tab_overview")}</TabsTrigger>
            <TabsTrigger value="rules">{t("ip_access.tab_rules")}</TabsTrigger>
            <TabsTrigger value="policy">{t("ip_access.tab_policy")}</TabsTrigger>
            <TabsTrigger value="attempts">{t("ip_access.tab_attempts")}</TabsTrigger>
          </TabsList>
        </PageHeader>

        <TabsContent value="overview" className="flex min-h-0 flex-1 flex-col">
          <ThreatOverviewTab
            refreshToken={refreshToken}
            onBan={(cidr) => openRuleForm(cidr, "deny")}
            onAllow={(cidr) => openRuleForm(cidr, "allow")}
            onInspect={inspectSource}
          />
        </TabsContent>

        <TabsContent value="rules" className="flex min-h-0 flex-1 flex-col">
          <AccessRulesTab
            pendingRule={pendingRule}
            onPendingRuleHandled={() => setPendingRule(null)}
            onRulesChanged={afterRulesChanged}
            refreshToken={refreshToken}
            protectedEntries={status?.protected ?? []}
          />
        </TabsContent>

        <TabsContent value="policy" className="flex min-h-0 flex-1 flex-col">
          <ProtectionPolicyTab status={status} onPolicySaved={afterRulesChanged} />
        </TabsContent>

        <TabsContent value="attempts" className="flex min-h-0 flex-1 flex-col">
          <AttemptsTab ipFilter={inspectIp} refreshToken={refreshToken} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
