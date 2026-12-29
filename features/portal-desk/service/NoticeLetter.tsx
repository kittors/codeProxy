import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoment } from "../shell/deskTime";
import type { Notice } from "./notices";
import "../styles/notice.css";

/**
 * 一条公告：一封信，和加载画面里小路由器送的是同一种。没看过时摊开，看过了折成一行，内容还在。
 * 后台写公告时的预览也是它，所以这里不碰「看过没有」存在哪。
 */
export function NoticeLetter({
  notice,
  read = false,
  onPutAway,
}: {
  notice: Omit<Notice, "id"> & { id?: string };
  read?: boolean;
  onPutAway?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  const words = useRef<HTMLParagraphElement | null>(null);
  const { title, text, at, important } = notice;

  // 只有真的显示不全时才给「展开」；换行、旋转屏幕后重新量。展开着的时候量不出来，沿用上一次的。
  useLayoutEffect(() => {
    const node = words.current;
    if (!node || open) return undefined;
    const measure = () => setClipped(node.scrollHeight - node.clientHeight > 2);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, read, text, title]);

  const published = at ? Date.parse(at) : Number.NaN;
  return (
    <aside
      tabIndex={-1}
      className="dk-letter"
      data-testid="portal-service-notice"
      data-notice={notice.id}
      data-important={important ? "" : undefined}
      data-read={read ? "" : undefined}
      data-open={open ? "" : undefined}
      data-long={clipped ? "" : undefined}
      aria-label={t(important ? "portal_desk.notice.important" : "portal_desk.notice_label")}
    >
      <svg viewBox="0 0 34 24" aria-hidden="true">
        <path d="M2.5 2.5c9.6-.8 19.3-.8 29 0 .7 6.3.7 12.7 0 19-9.7.8-19.4.8-29 0-.7-6.3-.7-12.7 0-19Z" />
        <path d="M3.5 3.5c4 4 8.5 7.5 13.5 10.2 5-2.7 9.5-6.2 13.5-10.2" />
      </svg>
      <p ref={words}>
        {title ? <strong>{title}</strong> : null}
        {title && text ? "\n" : null}
        {text}
      </p>
      <div className="dk-letter-end">
        {Number.isFinite(published) ? (
          <time dateTime={at}>{formatMoment(published, Date.now(), i18n.resolvedLanguage)}</time>
        ) : null}
        {clipped ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {t(open ? "portal_desk.notice.less" : "portal_desk.notice.more")}
          </button>
        ) : null}
        {read ? null : (
          <button
            type="button"
            data-main=""
            onClick={() => {
              setOpen(false);
              onPutAway?.();
            }}
          >
            {t("portal_desk.notice.got_it")}
          </button>
        )}
      </div>
    </aside>
  );
}
