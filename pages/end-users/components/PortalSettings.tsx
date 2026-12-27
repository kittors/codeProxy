import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { serviceStatusSettingsApi, type ServiceStatusSettings } from "@code-proxy/api-client";
import { Button, Callout, Modal, SettingRow, Skeleton, Textarea, ToggleSwitch, useToast } from "@code-proxy/ui";
import { Activity } from "@code-proxy/ui/icons";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { PortalAccessButton } from "@features/portal-access";

type Draft = Pick<ServiceStatusSettings, "enabled" | "show_pools" | "notice">;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function PortalStatusDialog({ canWrite, onClose }: { canWrite: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [saved, setSaved] = useState<ServiceStatusSettings | null>(null);
  const [draft, setDraft] = useState<Draft>({ enabled: false, show_pools: false, notice: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    serviceStatusSettingsApi
      .get()
      .then((settings) => {
        if (cancelled) return;
        setSaved(settings);
        setDraft({ enabled: settings.enabled, show_pools: settings.show_pools, notice: settings.notice });
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const limit = saved?.notice_max_length ?? 500;
  // 后端按字符数（不是 UTF-16 长度）算上限，emoji 只算一个。
  const length = [...draft.notice.trim()].length;
  const tooLong = length > limit;
  const dirty =
    saved !== null &&
    (draft.enabled !== saved.enabled || draft.show_pools !== saved.show_pools || draft.notice.trim() !== saved.notice);
  const locked = !canWrite || saving || !saved;

  const save = async () => {
    if (!saved) return;
    setSaving(true);
    setError("");
    try {
      // 只发改过的字段：别人同时改了另一项时不会被这里的旧值盖掉。
      await serviceStatusSettingsApi.update({
        ...(draft.enabled !== saved.enabled ? { enabled: draft.enabled } : {}),
        ...(draft.show_pools !== saved.show_pools ? { show_pools: draft.show_pools } : {}),
        ...(draft.notice.trim() !== saved.notice ? { notice: draft.notice.trim() } : {}),
      });
      notify({ type: "success", message: t("portal_desk.publish.saved") });
      onClose();
    } catch (reason) {
      setError(messageOf(reason));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t("portal_desk.publish.title")}
      description={t("portal_desk.publish.desc")}
      icon={<Activity />}
      size="md"
      dirty={dirty}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>
            {t(canWrite ? "common.cancel" : "common.close")}
          </Button>
          {canWrite ? (
            <Button variant="primary" loading={saving} disabled={!dirty || tooLong} onClick={() => void save()}>
              {t("common.save")}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        {error ? (
          <Callout tone="danger" role="alert">
            {error}
          </Callout>
        ) : null}
        {!saved && !error ? (
          <Skeleton className="block h-52 w-full rounded-xl" />
        ) : saved ? (
          <>
            <div className="-mx-4">
              <SettingRow
                label={t("portal_desk.publish.status")}
                description={t("portal_desk.publish.status_desc")}
                controlWidth="auto"
                control={
                  <ToggleSwitch
                    checked={draft.enabled}
                    disabled={locked}
                    onCheckedChange={(enabled) => setDraft((prev) => ({ ...prev, enabled }))}
                    ariaLabel={t("portal_desk.publish.status")}
                  />
                }
              />
              <SettingRow
                label={t("portal_desk.publish.pools")}
                description={t("portal_desk.publish.pools_desc")}
                controlWidth="auto"
                control={
                  <ToggleSwitch
                    checked={draft.enabled && draft.show_pools}
                    disabled={locked || !draft.enabled}
                    onCheckedChange={(show_pools) => setDraft((prev) => ({ ...prev, show_pools }))}
                    ariaLabel={t("portal_desk.publish.pools")}
                  />
                }
              />
            </div>
            <label className="block space-y-1.5">
              <span className="flex items-baseline justify-between gap-3 text-sm font-medium text-sn-label">
                {t("portal_desk.publish.notice")}
                <span
                  className={`text-xs font-normal tabular-nums ${tooLong ? "text-sn-danger" : "text-sn-label3"}`}
                >
                  {length} / {limit}
                </span>
              </span>
              <Textarea
                value={draft.notice}
                disabled={locked}
                invalid={tooLong}
                rows={3}
                placeholder={t("portal_desk.publish.notice_placeholder")}
                onChange={(event) => setDraft((prev) => ({ ...prev, notice: event.target.value }))}
              />
              <span className="block text-xs leading-5 text-sn-label3">{t("portal_desk.publish.notice_hint")}</span>
            </label>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

function DeclaredPortalSettings({ canWrite }: { canWrite: boolean }) {
  const { t } = useTranslation();
  const state = useConfigCapabilities();
  const [open, setOpen] = useState(false);
  // 旧后端没有这些接口：没声明就不显示入口，也不发请求。
  const { serviceStatus, portalAccess } =
    state.status === "ready" ? state.capabilities : { serviceStatus: false, portalAccess: false };
  if (!serviceStatus && !portalAccess) return null;
  return (
    <div className="flex flex-wrap gap-2 self-start sm:ml-auto sm:flex-nowrap">
      {portalAccess ? <PortalAccessButton size="sm" canWrite={canWrite} /> : null}
      {serviceStatus ? (
        <Button size="sm" onClick={() => setOpen(true)}>
          <Activity size={14} aria-hidden="true" />
          {t("portal_desk.publish.title")}
        </Button>
      ) : null}
      {open ? <PortalStatusDialog canWrite={canWrite} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/**
 * 用户页上管门户的两个入口。「门户功能」决定哪些用户能用什么；「门户状态与公告」决定公开的内容，
 * 默认都不公开，账号池剩多少属于运营信息，单独一个开关。
 */
export function PortalSettings() {
  const auth = useOptionalAuth();
  if (!(auth?.can("tenant_settings.read") ?? true)) return null;
  return <DeclaredPortalSettings canWrite={auth?.can("tenant_settings.write") ?? true} />;
}
