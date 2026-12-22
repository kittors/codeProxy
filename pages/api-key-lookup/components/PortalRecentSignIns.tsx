import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "@code-proxy/ui/icons";
import { portalApi, type PortalAttempt } from "@code-proxy/api-client";
import { Card, StatusTag } from "@code-proxy/ui";

/**
 * The customer-facing half of the attempt log.
 *
 * When an end user asks "was that login me" or "why is my quota gone", the
 * answer should not require a support ticket and an operator running a query.
 * The server derives the account from the session, so this can only ever show
 * the caller's own records, and the addresses arrive partially masked: enough to
 * recognise a location, not enough to hand a stolen session a recon feed.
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
      // A failure here must not disturb key management, which is what the user
      // actually came for; the empty state covers it.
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
    <Card className="mt-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-sn-label">
        <ShieldCheck size={16} className="text-sn-label3" aria-hidden="true" />
        {t("ip_access.portal_recent_logins")}
      </h3>
      <p className="mt-1 text-xs text-sn-label3">{t("ip_access.portal_recent_logins_hint")}</p>

      {items.length === 0 ? (
        <p className="mt-3 text-sm text-sn-label3">{t("ip_access.portal_no_logins")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-sn-line">
          {items.map((item, index) => (
            <li
              key={`${item.occurred_at}-${index}`}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm"
            >
              <span className="text-sn-label2">
                {new Date(item.occurred_at).toLocaleString(i18n.language)}
              </span>
              <span className="font-mono text-xs text-sn-label2">{item.ip}</span>
              <StatusTag tone={item.outcome === "success" ? "ok" : "bad"}>
                {t(`ip_access.outcome_${item.outcome}`, { defaultValue: item.outcome })}
              </StatusTag>
              <span className="max-w-full truncate text-xs text-sn-label3">{item.user_agent}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
