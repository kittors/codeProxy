import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw, ShieldBan } from "@code-proxy/ui/icons";
import { ipAccessApi, type IpAccessEffect, type IpAccessStatus } from "@code-proxy/api-client";
import {
  Button,
  NumberFlow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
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
    <section data-page-fill="always" className="flex min-h-0 flex-1 flex-col gap-3">
      {/*
        不再包一层卡片：外壳内容区就是这一页的面板，标题、页签、筛选、表格直接落在上面（同请求日志页）。
        各页签自己的筛选行、表格、分页也随之去掉左右内边距和分隔线，和标题左右对齐。
      */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/*
          状态提醒（TrustBanner）放在标题行里、不另起一行：状态是异步读回来的，单独一行会在读回来那一刻
          把页签、筛选和表格整体往下推。标题行高由右侧刷新按钮撑着，左侧一组不换行（flex-1 basis-0），
          放不下时提醒自己截断，所以读回状态前后这一行和下面的内容都不动。
        */}
        <div data-ip-access-header className="flex items-center justify-between gap-3 pb-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h2 className="flex shrink-0 items-center gap-2 text-base font-semibold text-sn-label">
              <ShieldBan size={18} className="text-sn-label3" aria-hidden="true" />
              {t("ip_access.page_title")}
            </h2>
            {status ? (
              <div className="hidden shrink-0 items-center gap-2 text-xs text-sn-label3 min-[720px]:flex">
                {typeof status.active_rules === "number" ? (
                  <>
                    <span className="text-sn-label-off">|</span>
                    <span className="inline-flex items-center gap-1">
                      <span>{t("ip_access.stat_active_rules")}</span>
                      <span className="font-mono tabular-nums text-sn-label">
                        <NumberFlow
                          value={status.active_rules}
                          format={(v) => Math.round(v).toLocaleString()}
                        />
                      </span>
                    </span>
                  </>
                ) : null}
                {status.auto_ban_mode ? (
                  <>
                    <span className="text-sn-label-off">|</span>
                    <span>
                      {t("ip_access.stat_auto_ban")}{" "}
                      <span className="font-mono text-sn-label">
                        {t(`ip_access.auto_ban_mode_${status.auto_ban_mode}`, {
                          defaultValue: status.auto_ban_mode,
                        })}
                      </span>
                    </span>
                  </>
                ) : null}
                {status.lockdown ? (
                  <>
                    <span className="text-sn-label-off">|</span>
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      {t("ip_access.stat_lockdown_on")}
                    </span>
                  </>
                ) : null}
              </div>
            ) : null}
            <TrustBanner status={status} onOpenPolicy={() => setTab("policy")} />
          </div>
          <Button
            variant="secondary"
            className="shrink-0"
            onClick={() => void refreshAll()}
            disabled={refreshing}
            aria-busy={refreshing}
            aria-label={t("ip_access.refresh")}
            title={t("ip_access.refresh")}
          >
            <RefreshCw
              size={14}
              className={refreshing ? "motion-reduce:animate-none motion-safe:animate-spin" : ""}
              aria-hidden="true"
            />
          </Button>
        </div>

        <Tabs value={tab} onValueChange={(next) => setTab(next as TabKey)} size="sm">
          <div className="pb-3">
            <TabsList aria-label={t("ip_access.page_title")} className="max-w-full">
              <TabsTrigger value="overview">{t("ip_access.tab_overview")}</TabsTrigger>
              <TabsTrigger value="rules">{t("ip_access.tab_rules")}</TabsTrigger>
              <TabsTrigger value="policy">{t("ip_access.tab_policy")}</TabsTrigger>
              <TabsTrigger value="attempts">{t("ip_access.tab_attempts")}</TabsTrigger>
            </TabsList>
          </div>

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
      </div>
    </section>
  );
}
