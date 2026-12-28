import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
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
  DropdownMenu,
  Modal,
  SettingRow,
  Skeleton,
  Textarea,
  ToggleSwitch,
  useToast,
} from "@code-proxy/ui";
import { Activity, ChevronDown, Lock, ShieldCheck, UserCog } from "@code-proxy/ui/icons";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { PortalAccessDialog } from "@features/portal-access";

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

type Entries = {
  /** 眼下没有被上游冻结的才放进菜单；有的话页头另有一个带数字的按钮。 */
  onOpenFreezes?: () => void;
  canReadProfiles: boolean;
};

function DeclaredMenu({ canWrite, ...entries }: Entries & { canWrite: boolean }) {
  const state = useConfigCapabilities();
  // 旧后端没有这些接口：没声明就不显示入口，也不发请求。
  const { serviceStatus, portalAccess } =
    state.status === "ready" ? state.capabilities : { serviceStatus: false, portalAccess: false };
  return (
    <SettingsMenu
      {...entries}
      canWrite={canWrite}
      serviceStatus={serviceStatus}
      portalAccess={portalAccess}
    />
  );
}

function SettingsMenu({
  onOpenFreezes,
  canReadProfiles,
  canWrite,
  serviceStatus,
  portalAccess,
}: Entries & { canWrite: boolean; serviceStatus: boolean; portalAccess: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<"status" | "access" | null>(null);
  const forPortal = serviceStatus || portalAccess;
  const forAccess = canReadProfiles || Boolean(onOpenFreezes);
  if (!forPortal && !forAccess) return null;
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="secondary">
            {t("end_users.more_settings")}
            <ChevronDown size={14} aria-hidden="true" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="min-w-52">
            {canReadProfiles ? (
              <DropdownMenu.Item onSelect={() => navigate("/access/api-key-permissions")}>
                <ShieldCheck size={16} aria-hidden="true" />
                {t("access_policy.manage_profiles")}
              </DropdownMenu.Item>
            ) : null}
            {onOpenFreezes ? (
              <DropdownMenu.Item onSelect={onOpenFreezes}>
                <Lock size={16} aria-hidden="true" />
                {t("access_freeze.toolbar_button")}
              </DropdownMenu.Item>
            ) : null}
            {forPortal && forAccess ? <DropdownMenu.Separator /> : null}
            {portalAccess ? (
              <DropdownMenu.Item onSelect={() => setOpen("access")}>
                <UserCog size={16} aria-hidden="true" />
                {t("portal_desk.access.title")}
              </DropdownMenu.Item>
            ) : null}
            {serviceStatus ? (
              <DropdownMenu.Item onSelect={() => setOpen("status")}>
                <Activity size={16} aria-hidden="true" />
                {t("portal_desk.publish.title")}
              </DropdownMenu.Item>
            ) : null}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {open === "access" ? (
        <PortalAccessDialog canWrite={canWrite} onClose={() => setOpen(null)} />
      ) : null}
      {open === "status" ? (
        <PortalStatusDialog canWrite={canWrite} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

/**
 * 门户账号页上不常用的入口收在一个菜单里：权限模板、上游冻结，和管门户的两项——「门户功能」决定
 * 哪些用户能用什么，「门户状态与公告」决定公开的内容（默认都不公开，账号池剩多少单独一个开关）。
 */
export function EndUserSettingsMenu(entries: Entries) {
  const auth = useOptionalAuth();
  if (!(auth?.can("tenant_settings.read") ?? true)) {
    return <SettingsMenu {...entries} canWrite={false} serviceStatus={false} portalAccess={false} />;
  }
  return <DeclaredMenu {...entries} canWrite={auth?.can("tenant_settings.write") ?? true} />;
}
