import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { NoticeLetter } from "./NoticeLetter";
import type { Notice } from "./notices";
import { useNoticesRead } from "./noticeRead";

/** 同时摊开的最多这么几封：再多，剩多少额度就被挤到屏幕外面去了。 */
const SPREAD = 3;

/**
 * 管理员写给大家的话。没看过的摊开；都看过了只留最上面一条折成一行，其余的点一下再列出来。
 * unreadOnly 给请求记录这类次要页面用：没看过的才显示，看过就不再占地方。
 */
export function ServiceNotice({
  notices,
  unreadOnly = false,
}: {
  notices: readonly Notice[];
  unreadOnly?: boolean;
}) {
  const { t } = useTranslation();
  const [readIds, putAway] = useNoticesRead();
  const [all, setAll] = useState(false);
  const stack = useRef<HTMLDivElement | null>(null);
  const justRead = useRef<string | null>(null);

  // 「知道了」点完就没了，焦点留在这封信上；它收进了「还有几条」里，就留在这一摞上，键盘和读屏接着往下走。
  useLayoutEffect(() => {
    const id = justRead.current;
    if (id === null || !stack.current) return;
    justRead.current = null;
    const letters = [...stack.current.querySelectorAll<HTMLElement>("[data-notice]")];
    const letter = letters.find((node) => node.dataset.notice === id) ?? stack.current;
    letter.focus({ preventScroll: true });
  }, [readIds]);

  const unread = notices.filter((notice) => !readIds.has(notice.id));
  const known = unreadOnly ? [] : notices.filter((notice) => readIds.has(notice.id));
  const listed = [...unread, ...known];
  if (listed.length === 0) return null;
  const front = unread.length > 0 ? unread.slice(0, SPREAD) : known.slice(0, 1);
  const rest = listed.length - front.length;
  return (
    <div ref={stack} tabIndex={-1} className="dk-letters">
      {(all ? listed : front).map((notice) => (
        <NoticeLetter
          key={notice.id}
          notice={notice}
          read={readIds.has(notice.id)}
          onPutAway={() => {
            justRead.current = notice.id;
            putAway(notice.id);
          }}
        />
      ))}
      {rest > 0 ? (
        <button
          type="button"
          className="dk-letters-more"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
        >
          {all ? t("portal_desk.notice.fold") : t("portal_desk.notice.others", { count: rest })}
        </button>
      ) : null}
    </div>
  );
}
