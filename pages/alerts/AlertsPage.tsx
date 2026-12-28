import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Save, Undo2 } from "@code-proxy/ui/icons";
import {
  Button,
  Callout,
  EmptyState,
  PageHeader,
  SkeletonGroup,
  SkeletonSettings,
  StatusTag,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from "@code-proxy/ui";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { EventsPanel } from "./EventsPanel";
import { NotifyPanel } from "./NotifyPanel";
import { RulesPanel } from "./RulesPanel";
import { useAlertEvents } from "./useAlertEvents";
import { useAlertSettings } from "./useAlertSettings";
import { useChannelTest } from "./useChannelTest";

type TabKey = "notify" | "rules" | "events";

/** 后端退回的字段路径属于哪个页签：保存失败后跳到那一页，字段旁的提示才看得见。 */
const tabOfField = (field: string): TabKey | null => {
  if (field.startsWith("rules.")) return "rules";
  if (
    field === "enabled" ||
    field === "language" ||
    field === "cooldown_minutes" ||
    field.startsWith("channels")
  ) {
    return "notify";
  }
  return null;
};

/** 页签在加载时就能点：选中的页签由页面拿着，内容到了直接显示那一页。 */
interface TabState {
  tab: TabKey;
  onTab: (tab: TabKey) => void;
}

function AlertTabs() {
  const { t } = useTranslation();
  return (
    <TabsList aria-label={t("nav.alerts")} className="max-w-full">
      <TabsTrigger value="notify">{t("alerts_page.tab.notify")}</TabsTrigger>
      <TabsTrigger value="rules">{t("alerts_page.tab.rules")}</TabsTrigger>
      <TabsTrigger value="events">{t("alerts_page.tab.events")}</TabsTrigger>
    </TabsList>
  );
}

function AlertsWorkspace({ tab, onTab }: TabState) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const auth = useOptionalAuth();
  const canWrite = auth?.can("tenant_settings.write") ?? true;

  const settings = useAlertSettings(i18n.resolvedLanguage || i18n.language || "en");
  const events = useAlertEvents(tab === "events");
  const channelTest = useChannelTest();

  const { dirty, saving, saveError, save, status } = settings;
  // 后端没有设置库时写入一律 503：和没有权限一样整页只读，别让人改完才被退回。
  const persistent = settings.settings?.persistent !== false;
  const locked = !canWrite || !persistent;
  // 保存期间输入也锁住：保存成功后草稿会换成后端返回的那份，这段时间里改的内容会被悄悄盖掉。
  const frozen = locked || saving;
  const hasIssues = Object.keys(settings.issues).length > 0;

  useEffect(() => {
    const target = saveError ? tabOfField(saveError.field) : null;
    if (target) onTab(target);
  }, [onTab, saveError]);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  const handleSave = useCallback(async () => {
    if (await save()) notify({ type: "success", message: t("alerts_page.saved_toast") });
  }, [notify, save, t]);

  if (status === "loading") return <AlertsLoading tab={tab} onTab={onTab} />;
  if (status === "error" || !settings.draft) {
    return (
      <Callout
        tone="danger"
        role="alert"
        title={t("alerts_page.load_failed")}
        actions={
          <Button size="sm" variant="secondary" onClick={settings.reload}>
            {t("common.retry")}
          </Button>
        }
      >
        {settings.loadError}
      </Callout>
    );
  }

  const draft = settings.draft;

  return (
    <Tabs value={tab} onValueChange={(next) => onTab(next as TabKey)}>
      <section className="flex flex-col">
        <PageHeader
          title={t("shell.nav_alerts")}
          actions={
            tab === "events" ? null : (
              <div className="flex flex-wrap items-center gap-2">
                {dirty ? (
                  <StatusTag tone="warn" role="status">
                    {t("alerts_page.unsaved")}
                  </StatusTag>
                ) : null}
                {dirty ? (
                  <Button
                    size="md"
                    variant="secondary"
                    disabled={saving || locked}
                    onClick={settings.discard}
                  >
                    <Undo2 size={16} aria-hidden="true" />
                    {t("alerts_page.discard")}
                  </Button>
                ) : null}
                <Button
                  size="md"
                  variant="primary"
                  loading={saving}
                  disabled={!dirty || hasIssues || saving || locked}
                  title={hasIssues ? t("alerts_page.fix_errors") : undefined}
                  onClick={() => void handleSave()}
                >
                  <Save size={16} aria-hidden="true" />
                  {t("common.save")}
                </Button>
              </div>
            )
          }
        >
          <AlertTabs />
        </PageHeader>
        {saveError ? (
          <div className="mb-4">
            <Callout tone="danger" role="alert" title={t("alerts_page.save_failed")}>
              {saveError.message}
            </Callout>
          </div>
        ) : null}

        {!persistent ? (
          <div className="mb-4">
            <Callout tone="warning">{t("alerts_page.not_persistent")}</Callout>
          </div>
        ) : !canWrite ? (
          <div className="mb-4">
            <Callout tone="neutral">{t("alerts_page.read_only")}</Callout>
          </div>
        ) : null}

        <TabsContent value="notify">
          <NotifyPanel
            draft={draft}
            update={settings.update}
            issues={settings.issues}
            saveError={saveError}
            locked={frozen}
            maxChannels={settings.settings?.limits?.max_channels}
            changedChannelKeys={settings.changedChannelKeys}
            testPendingKey={channelTest.pendingKey}
            testResults={channelTest.results}
            onTest={(channel) => void channelTest.run(channel)}
          />
        </TabsContent>
        <TabsContent value="rules">
          <RulesPanel
            rules={draft.rules}
            update={settings.update}
            saveError={saveError}
            locked={frozen}
          />
        </TabsContent>
        <TabsContent value="events">
          <EventsPanel
            items={events.items}
            total={events.total}
            error={events.error}
            loading={events.loading}
            onReload={events.reload}
          />
        </TabsContent>
      </section>
    </Tabs>
  );
}

/** 等能力声明、等设置时的样子：标题和页签照常，下面是「开关、语言、冷却」和通道两张卡的占位。 */
function AlertsLoading({ tab, onTab }: TabState) {
  const { t } = useTranslation();
  return (
    <>
      <Tabs value={tab} onValueChange={(next) => onTab(next as TabKey)}>
        <PageHeader title={t("shell.nav_alerts")}>
          <AlertTabs />
        </PageHeader>
      </Tabs>
      <SkeletonGroup label={t("common.loading")} className="space-y-4">
        <SkeletonSettings rows={["switch", "select", "input"]} />
        <SkeletonSettings rows={["button", "switch", "switch"]} />
      </SkeletonGroup>
    </>
  );
}

/**
 * 「告警」页：通知通道、告警规则、最近记录。
 *
 * 面板会自动更新到最新 release，旧后端没有告警接口，所以先看后端在 GET /config 里有没有声明
 * `alerts`：没声明就只给一张说明，不发任何 /alerts 请求；「读不到声明」（网络、权限）和「没声明」
 * 分开处理，前者可以重试。
 */
export function AlertsPage() {
  const { t } = useTranslation();
  const capabilities = useConfigCapabilities();
  const [tab, setTab] = useState<TabKey>("notify");
  if (capabilities.status === "loading") {
    return (
      <section className="flex flex-col">
        <AlertsLoading tab={tab} onTab={setTab} />
      </section>
    );
  }

  const ready = capabilities.status === "ready" && capabilities.capabilities.alerts;

  return (
    <section className="flex flex-col">
      {ready ? null : <PageHeader title={t("shell.nav_alerts")} />}
      {capabilities.status === "error" ? (
        <Callout
          tone="danger"
          role="alert"
          title={t("alerts_page.capability_failed")}
          actions={
            <Button size="sm" variant="secondary" onClick={capabilities.reload}>
              {t("common.retry")}
            </Button>
          }
        >
          {capabilities.message}
        </Callout>
      ) : !capabilities.capabilities.alerts ? (
        <EmptyState
          fill
          scene="update"
          title={t("alerts_page.unsupported_title")}
          description={t("alerts_page.unsupported_desc")}
        />
      ) : (
        <AlertsWorkspace tab={tab} onTab={setTab} />
      )}
    </section>
  );
}
