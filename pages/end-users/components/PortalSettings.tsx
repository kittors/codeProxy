import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import {
  ApiError,
  serviceStatusSettingsApi,
  type ServiceStatusSettings,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  Checkbox,
  Modal,
  SettingRow,
  Skeleton,
  Textarea,
  ToggleSwitch,
  useToast,
} from "@code-proxy/ui";
import { Activity } from "@code-proxy/ui/icons";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { PortalAccessButton } from "@features/portal-access";

type Draft = Pick<ServiceStatusSettings, "enabled" | "show_pools" | "notice">;

const draftOf = (settings: ServiceStatusSettings): Draft => ({
  enabled: settings.enabled,
  show_pools: settings.show_pools,
  notice: settings.notice,
});

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function PortalStatusDialog({ canWrite, onClose }: { canWrite: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [saved, setSaved] = useState<ServiceStatusSettings | null>(null);
  const [draft, setDraft] = useState<Draft>({ enabled: false, show_pools: false, notice: "" });
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    serviceStatusSettingsApi
      .get()
      .then((settings) => {
        if (cancelled) return;
        setSaved(settings);
        setDraft(draftOf(settings));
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
  const notice = draft.notice.trim();
  const noticeChanged = saved !== null && notice !== saved.notice;
  const dirty =
    saved !== null &&
    (draft.enabled !== saved.enabled || draft.show_pools !== saved.show_pools || noticeChanged);
  // 已经挂着一条、又改成另一条时才分得出「小改」和「新公告」。
  const canBeQuiet =
    noticeChanged && saved.notice_edits === true && saved.notice !== "" && notice !== "";
  const publishedAt = saved?.notice && saved.notice_at ? Date.parse(saved.notice_at) : Number.NaN;
  const locked = !canWrite || saving || !saved;

  /** 别人先改了公告：拿到最新的一份给他看，自己写的留着；没动过的开关跟着最新的走。 */
  const showConflict = async (before: ServiceStatusSettings) => {
    const latest = await serviceStatusSettingsApi.get();
    setSaved(latest);
    setDraft((prev) => ({
      enabled: prev.enabled === before.enabled ? latest.enabled : prev.enabled,
      show_pools: prev.show_pools === before.show_pools ? latest.show_pools : prev.show_pools,
      notice: prev.notice,
    }));
    setQuiet(false);
    setConflict(
      latest.notice
        ? t("portal_desk.publish.notice_changed", { notice: latest.notice })
        : t("portal_desk.publish.notice_removed"),
    );
  };

  const save = async () => {
    if (!saved) return;
    setSaving(true);
    setError("");
    setConflict("");
    try {
      // 只发改过的字段：别人同时改了另一项时不会被这里的旧值盖掉。
      await serviceStatusSettingsApi.update({
        ...(draft.enabled !== saved.enabled ? { enabled: draft.enabled } : {}),
        ...(draft.show_pools !== saved.show_pools ? { show_pools: draft.show_pools } : {}),
        ...(noticeChanged ? { notice, notice_base: saved.notice } : {}),
        ...(canBeQuiet && quiet ? { notice_quiet: true } : {}),
      });
      notify({ type: "success", message: t("portal_desk.publish.saved") });
      onClose();
    } catch (reason) {
      try {
        if (!(reason instanceof ApiError) || reason.status !== 409) throw reason;
        await showConflict(saved);
      } catch (failure) {
        setError(messageOf(failure));
      }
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
            <Button
              variant="primary"
              loading={saving}
              disabled={!dirty || tooLong}
              onClick={() => void save()}
            >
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
        {conflict ? (
          <Callout tone="warning" role="alert">
            <span className="whitespace-pre-line [overflow-wrap:anywhere]">{conflict}</span>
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
            <div className="space-y-1.5">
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
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, notice: event.target.value }))
                  }
                />
              </label>
              {canBeQuiet ? (
                <label className="flex items-start gap-2 text-xs leading-5 text-sn-label2">
                  <Checkbox
                    checked={quiet}
                    disabled={locked}
                    onCheckedChange={setQuiet}
                    className="mt-0.5"
                  />
                  {t("portal_desk.publish.notice_quiet")}
                </label>
              ) : null}
              {Number.isFinite(publishedAt) ? (
                <p className="text-xs leading-5 text-sn-label2">
                  {t("portal_desk.publish.notice_live", {
                    time: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                    }).format(publishedAt),
                  })}
                </p>
              ) : null}
              <p className="text-xs leading-5 text-sn-label3">
                {t("portal_desk.publish.notice_hint")}
              </p>
            </div>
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
