import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@code-proxy/ui";
import { usePullRefresh } from "./usePullRefresh";

/**
 * 页面正文。给了 onRefresh 的话，手机上在最顶端往下拉就刷新：页面和顶栏之间露出一颗水珠，
 * 拉得越深水越满，满了松手就去读。读不到时留着原来的内容，说一声没刷新成。
 */
export function DeskMain({
  onRefresh,
  children,
}: {
  /** 读完返回成没成。页面上不要另外转圈，水珠就是进度。 */
  onRefresh?: () => Promise<boolean>;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const main = useRef<HTMLElement | null>(null);
  const bead = useRef<HTMLDivElement | null>(null);
  usePullRefresh(main, bead, onRefresh, () =>
    notify({ type: "error", message: t("portal_desk.pull_failed") }),
  );
  return (
    <>
      <div ref={bead} className="dk-pull" data-phase="idle" aria-hidden="true">
        <span className="dk-pull-bead">
          <span className="dk-pull-water">
            <svg viewBox="0 0 80 8" preserveAspectRatio="none">
              <path d="M0 4q10-5 20 0t20 0 20 0 20 0v4H0z" />
            </svg>
          </span>
          <svg className="dk-pull-mark" viewBox="0 0 24 24">
            <path d="m7 12.5 3.4 3.4L17.2 9" pathLength="1" />
          </svg>
        </span>
      </div>
      <main ref={main} className="dk-wrap dk-main">
        {children}
      </main>
    </>
  );
}
