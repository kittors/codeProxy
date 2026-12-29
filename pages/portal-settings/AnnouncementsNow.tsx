import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { announcementsApi, type Announcement } from "@code-proxy/api-client";
import { Button, Callout, SectionHeader, Skeleton, StatusTag } from "@code-proxy/ui";

/**
 * 「公告」：现在挂着几条，去哪写。写和管都在公告页，这里只说现状，顺便把最上面那条放进旁边的画面里。
 */
export function AnnouncementsNow({
  canWrite,
  onPreview,
}: {
  canWrite: boolean;
  onPreview?: (preview: { text: string; draft: boolean }) => void;
}) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    let cancelled = false;
    setError("");
    announcementsApi
      .list()
      .then((list) => {
        if (!cancelled) setItems(list.items);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => load(), [load]);

  const live = items?.filter((item) => item.status === "live") ?? [];
  const scheduled = items?.filter((item) => item.status === "scheduled").length ?? 0;
  const top = live.find((item) => item.level === "important") ?? live[0];
  const shown = top ? top.title || top.body : "";
  useEffect(() => onPreview?.({ text: shown, draft: false }), [onPreview, shown]);

  return (
    <section>
      <SectionHeader
        title={t("portal_settings.notice.title")}
        description={t("portal_settings.notice.page_desc")}
      />
      <div className="mt-3">
        {error ? (
          <Callout
            tone="danger"
            role="alert"
            actions={
              <Button size="sm" onClick={() => load()}>
                {t("common.retry")}
              </Button>
            }
          >
            {error}
          </Callout>
        ) : items ? (
          <p className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <StatusTag tone={live.length ? "ok" : "neutral"}>
              {live.length
                ? t("portal_settings.notice.live_count", { count: live.length })
                : t("portal_settings.notice.none")}
            </StatusTag>
            {scheduled ? (
              <StatusTag tone="need">
                {t("portal_settings.notice.scheduled_count", { count: scheduled })}
              </StatusTag>
            ) : null}
            <Link className="sn-link" to="/access/announcements">
              {t(canWrite ? "portal_settings.notice.go_write" : "portal_settings.notice.go_see")}
            </Link>
          </p>
        ) : (
          <Skeleton className="block h-7 w-48" rounded="lg" />
        )}
      </div>
    </section>
  );
}
