import type { TFunction } from "i18next";
import type { TankExpiry } from "./QuotaTank";

const DAY_MS = 24 * 60 * 60_000;

/** 到期说明：没到期写还有几天，三天内提醒，到期了写哪天到的。没有有效期时是 null。 */
export function describeExpiry(iso: string | null | undefined, now: number, t: TFunction): TankExpiry | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  const left = at - now;
  const date = new Date(at).toLocaleString();
  if (left <= 0) return { expired: true, soon: false, text: t("billing.expiry_banner_expired", { date }) };
  return {
    expired: false,
    soon: left <= 3 * DAY_MS,
    text: t("billing.expiry_banner_active", { date, days: Math.max(1, Math.ceil(left / DAY_MS)) }),
  };
}
