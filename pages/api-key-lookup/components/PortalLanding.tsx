import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { GITHUB_PROJECT_URL } from "@code-proxy/ui";
import { keepTenant, KEY_USAGE_PATH } from "@features/portal-links";
import { QuickStart } from "./QuickStart";

/**
 * 没登录时看到的页面：左边一句话说清这里能做什么，右边就是登录；往下是怎么接上。
 * 右边切到注册时，左边也换成对新来的人说的话。两段话一直都在、叠在同一格里，换的时候谁也不挪位。
 */
export function PortalLanding({ joining, children }: { joining: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const { search } = useLocation();
  return (
    <div data-testid="apikey-lookup-landing" className="dk-landing">
      <section className="dk-entry" data-growing="">
        <div className="dk-entry-copy">
            {(["login", "signup"] as const).map((say) => {
              const shown = joining === (say === "signup");
              return (
                <div key={say} className="dk-entry-say" data-shown={shown ? "" : undefined} aria-hidden={!shown}>
                  <p role="heading" aria-level={1}>
                    {t(`portal_desk.entry.${say}_heading`)}
                  </p>
                  <p>{t(`portal_desk.entry.${say}_lead`)}</p>
                  <div className="dk-entry-links">
                    <Link to={keepTenant(KEY_USAGE_PATH, search)} className="dk-link">
                      {t("portal_desk.entry.only_key")}
                    </Link>
                  </div>
                </div>
              );
            })}
        </div>
        {children}
      </section>
      <QuickStart />
      <footer className="dk-foot">
        <a href={GITHUB_PROJECT_URL} target="_blank" rel="noreferrer" className="dk-link">
          {t("portal_desk.entry.open_source")}
        </a>
      </footer>
    </div>
  );
}
