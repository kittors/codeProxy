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
  Checkbox,
  SectionHeader,
  Skeleton,
  StatusTag,
  Textarea,
  useToast,
} from "@code-proxy/ui";

type Saved = Pick<
  ServiceStatusSettings,
  "notice" | "notice_at" | "notice_max_length" | "notice_edits"
>;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** 「公告」：写一句，点发布就挂到门户顶部，点撤下就没了。写的时候旁边的画面跟着变。 */
export function PortalNoticeCard({
  canWrite,
  onPreview,
}: {
  canWrite: boolean;
  onPreview?: (preview: { text: string; draft: boolean }) => void;
}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [draft, setDraft] = useState("");
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [busy, setBusy] = useState<"publish" | "withdraw" | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setError("");
    serviceStatusSettingsApi
      .get()
      .then((settings) => {
        if (cancelled) return;
        setSaved(settings);
        setDraft(settings.notice);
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
  const notice = draft.trim();
  // 后端按字符数（不是 UTF-16 长度）算上限，emoji 只算一个。
  const length = [...notice].length;
  const tooLong = length > limit;
  const live = Boolean(saved?.notice);
  const changed = saved !== null && notice !== "" && notice !== saved.notice;
  // 已经挂着一条、又改成另一条时才分得出「小改」和「新公告」。
  const canBeQuiet = changed && live && saved?.notice_edits === true;
  const publishedAt = live && saved?.notice_at ? Date.parse(saved.notice_at) : Number.NaN;
  const locked = !canWrite || busy !== null || !saved;

  // 框里清空了但还没撤下的，用户看到的仍是挂着的那条。
  const shown = changed ? notice : (saved?.notice ?? "");
  useEffect(() => onPreview?.({ text: shown, draft: changed }), [onPreview, shown, changed]);

  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  /** 别人先改了公告：把现在挂着的给他看，自己写的留着。 */
  const showConflict = async () => {
    const latest = await serviceStatusSettingsApi.get();
    setSaved(latest);
    setQuiet(false);
    setConflict(
      latest.notice
        ? t("portal_settings.notice.changed", { notice: latest.notice })
        : t("portal_settings.notice.removed"),
    );
  };

  const save = async (action: "publish" | "withdraw") => {
    if (!saved) return;
    setBusy(action);
    setError("");
    setConflict("");
    try {
      const next = await serviceStatusSettingsApi.update({
        notice: action === "publish" ? notice : "",
        notice_base: saved.notice,
        ...(action === "publish" && canBeQuiet && quiet ? { notice_quiet: true } : {}),
      });
      setSaved(next);
      // 撤下时框里若是还没发布的新内容，留着。
      if (action === "publish" || notice === saved.notice) setDraft(next.notice);
      setQuiet(false);
      notify({
        type: "success",
        message: t(
          action === "publish"
            ? "portal_settings.notice.published"
            : "portal_settings.notice.withdrawn",
        ),
      });
    } catch (reason) {
      try {
        if (!(reason instanceof ApiError) || reason.status !== 409) throw reason;
        await showConflict();
      } catch (failure) {
        setError(messageOf(failure));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <section>
      <SectionHeader
        title={t("portal_settings.notice.title")}
        description={t("portal_settings.notice.desc")}
        meta={
          saved ? (
            <StatusTag tone={live ? "ok" : "neutral"}>
              {Number.isFinite(publishedAt)
                ? t("portal_settings.notice.live_since", {
                    time: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                    }).format(publishedAt),
                  })
                : t(live ? "portal_settings.notice.live" : "portal_settings.notice.none")}
            </StatusTag>
          ) : null
        }
      />
      <div className="mt-3 space-y-3">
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
          <>
            <Skeleton className="block h-15 w-full" rounded="lg" />
            <Skeleton className="ml-auto block h-7 w-20" rounded="lg" />
          </>
        ) : saved ? (
          <>
            <Textarea
              value={draft}
              disabled={locked}
              invalid={tooLong}
              rows={2}
              className="field-sizing-content !min-h-15 !resize-none"
              aria-label={t("portal_settings.notice.title")}
              placeholder={t("portal_settings.notice.placeholder")}
              onChange={(event) => setDraft(event.target.value)}
            />
            {canWrite ? (
              <div className="flex min-h-7 flex-wrap items-center justify-end gap-x-3 gap-y-2">
                {canBeQuiet ? (
                  <label className="mr-auto flex items-center gap-2 text-xs leading-5 text-sn-label2">
                    <Checkbox checked={quiet} disabled={locked} onCheckedChange={setQuiet} />
                    {t("portal_settings.notice.quiet")}
                  </label>
                ) : null}
                {length > 0 ? (
                  <span
                    className={`text-xs tabular-nums ${tooLong ? "text-sn-danger" : "text-sn-label3"}`}
                  >
                    {length} / {limit}
                  </span>
                ) : null}
                <div className="flex items-center gap-2">
                  {live ? (
                    <Button
                      size="sm"
                      disabled={locked}
                      loading={busy === "withdraw"}
                      onClick={() => void save("withdraw")}
                    >
                      {t("portal_settings.notice.withdraw")}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={locked || !changed || tooLong}
                    loading={busy === "publish"}
                    onClick={() => void save("publish")}
                  >
                    {t("portal_settings.notice.publish")}
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
