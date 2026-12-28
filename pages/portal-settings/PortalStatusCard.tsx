import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ApiError,
  serviceStatusSettingsApi,
  type ServiceStatusSettings,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  Card,
  Checkbox,
  SettingRow,
  Skeleton,
  Textarea,
  ToggleSwitch,
  useToast,
} from "@code-proxy/ui";
import { CardActions } from "./CardActions";

type Draft = Pick<ServiceStatusSettings, "enabled" | "show_pools" | "notice">;

const draftOf = (settings: ServiceStatusSettings): Draft => ({
  enabled: settings.enabled,
  show_pools: settings.show_pools,
  notice: settings.notice,
});

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * 「服务状态与公告」：对用户公开什么。默认都不公开，账号池剩多少单独一个开关。
 */
export function PortalStatusCard({ canWrite }: { canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [saved, setSaved] = useState<ServiceStatusSettings | null>(null);
  const [draft, setDraft] = useState<Draft>({ enabled: false, show_pools: false, notice: "" });
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    setError("");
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
  useEffect(() => load(), [load]);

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
      const next = await serviceStatusSettingsApi.update({
        ...(draft.enabled !== saved.enabled ? { enabled: draft.enabled } : {}),
        ...(draft.show_pools !== saved.show_pools ? { show_pools: draft.show_pools } : {}),
        ...(noticeChanged ? { notice, notice_base: saved.notice } : {}),
        ...(canBeQuiet && quiet ? { notice_quiet: true } : {}),
      });
      setSaved(next);
      setDraft(draftOf(next));
      setQuiet(false);
      notify({ type: "success", message: t("portal_desk.publish.saved") });
    } catch (reason) {
      try {
        if (!(reason instanceof ApiError) || reason.status !== 409) throw reason;
        await showConflict(saved);
      } catch (failure) {
        setError(messageOf(failure));
      }
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (saved) setDraft(draftOf(saved));
    setQuiet(false);
    setError("");
    setConflict("");
  };

  return (
    <Card
      title={t("portal_desk.publish.title")}
      description={t("portal_desk.publish.desc")}
      actions={
        canWrite ? (
          <CardActions
            dirty={dirty}
            saving={saving}
            invalid={tooLong}
            onDiscard={discard}
            onSave={() => void save()}
          />
        ) : null
      }
    >
      <div className="space-y-4">
        {error ? (
          <Callout
            tone="danger"
            role="alert"
            actions={
              saved ? undefined : (
                <Button size="sm" onClick={() => load()}>
                  {t("common.retry")}
                </Button>
              )
            }
          >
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
    </Card>
  );
}
