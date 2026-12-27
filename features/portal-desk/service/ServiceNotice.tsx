import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ServiceStatus } from "../data/serviceStatusApi";
import { formatMoment } from "../shell/deskTime";
import { noticeId, useNoticeRead } from "./noticeRead";
import "../styles/notice.css";

function Letter({
  text,
  at,
  id,
  unreadOnly,
}: {
  text: string;
  at?: string;
  id: string;
  unreadOnly: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [read, putAway] = useNoticeRead(id);
  const [open, setOpen] = useState(false);
  const [clipped, setClipped] = useState(false);
  const letter = useRef<HTMLElement | null>(null);
  const words = useRef<HTMLParagraphElement | null>(null);

  // 只有真的显示不全时才给「展开」；换行、旋转屏幕后重新量。展开着的时候量不出来，沿用上一次的。
  const hidden = read && unreadOnly;
  useLayoutEffect(() => {
    const node = words.current;
    if (!node || open || hidden) return undefined;
    const measure = () => setClipped(node.scrollHeight - node.clientHeight > 2);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, read, hidden, text]);

  if (hidden) return null;
  const published = at ? Date.parse(at) : Number.NaN;
  return (
    <aside
      ref={letter}
      tabIndex={-1}
      className="dk-letter"
      data-testid="portal-service-notice"
      data-read={read ? "" : undefined}
      data-open={open ? "" : undefined}
      data-long={clipped ? "" : undefined}
      aria-label={t("portal_desk.notice_label")}
    >
      <svg viewBox="0 0 34 24" aria-hidden="true">
        <path d="M2.5 2.5c9.6-.8 19.3-.8 29 0 .7 6.3.7 12.7 0 19-9.7.8-19.4.8-29 0-.7-6.3-.7-12.7 0-19Z" />
        <path d="M3.5 3.5c4 4 8.5 7.5 13.5 10.2 5-2.7 9.5-6.2 13.5-10.2" />
      </svg>
      <p ref={words}>{text}</p>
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
              putAway();
              // 按钮点完就没了，焦点留在这封信上，键盘和读屏接着往下走。
              letter.current?.focus({ preventScroll: true });
            }}
          >
            {t("portal_desk.notice.got_it")}
          </button>
        )}
      </div>
    </aside>
  );
}

/**
 * 管理员写给大家的话：一封信，和加载画面里小路由器送的是同一种。点「知道了」就折成一行，内容还在；
 * 换了新公告才重新摊开。unreadOnly 给请求记录这类次要页面用：没看过的才显示，看过就不再占地方。
 */
export function ServiceNotice({
  status,
  unreadOnly = false,
}: {
  status: ServiceStatus | null;
  unreadOnly?: boolean;
}) {
  const text = status?.notice?.trim();
  if (!status || !text) return null;
  const id = noticeId(status);
  return <Letter key={id} id={id} text={text} at={status.notice_at} unreadOnly={unreadOnly} />;
}
