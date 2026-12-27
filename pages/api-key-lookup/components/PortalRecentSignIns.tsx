import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { portalApi, type PortalAttempt } from "@code-proxy/api-client";
import { Check, X } from "@code-proxy/ui/icons";
import { describeDevice } from "../describeDevice";

/**
 * 登录记录里给用户自己看的那一半。
 *
 * 「刚才是不是我登的」「额度怎么没了」不该变成一张工单、再由管理员去查库。账号由服务端从会话里认，
 * 只看得到自己的；地址只给一部分：够认出是哪里，不够让偷到会话的人拿去摸底。
 */
export function PortalRecentSignIns() {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<PortalAttempt[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await portalApi.attempts({ size: 10 });
      setItems(response.items ?? []);
    } catch {
      // 用户是来管 Key 的，这里读不到不去打扰；空状态就够了。
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return null;

  return (
    <section data-testid="portal-sign-ins">
      <header className="dk-head">
        <h3 className="dk-title">{t("ip_access.portal_recent_logins")}</h3>
        <p className="dk-dim basis-full text-sm">{t("ip_access.portal_recent_logins_hint")}</p>
      </header>
      {items.length === 0 ? (
        <p className="dk-dim text-sm">{t("ip_access.portal_no_logins")}</p>
      ) : (
        <ul className="dk-card dk-signins">
          {items.map((item, index) => (
            <li key={`${item.occurred_at}-${index}`} data-failed={item.outcome === "success" ? undefined : ""}>
              <i aria-hidden="true">{item.outcome === "success" ? <Check size={14} /> : <X size={14} />}</i>
              <time dateTime={item.occurred_at}>
                {new Date(item.occurred_at).toLocaleString(i18n.resolvedLanguage, {
                  // 只留最近 30 天的，不用写年份；写了在手机上会被截掉几点几分。
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hourCycle: "h23",
                })}
              </time>
              <span title={item.user_agent}>{describeDevice(item.user_agent)}</span>
              <span>{item.ip}</span>
              <span>{t(`ip_access.outcome_${item.outcome}`, { defaultValue: item.outcome })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
