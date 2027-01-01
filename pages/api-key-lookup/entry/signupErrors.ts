import { extractApiErrorCode, extractApiErrorDetails, isApiClientError } from "@code-proxy/api-client";

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface SignupFailure {
  /** 后端的错误码；连不上时是空串。 */
  code: string;
  message: string;
  /** 要等多少秒，不用等是 0。 */
  wait: number;
}

/** 每个错误码一句话，说清楚哪里不对、接下来怎么办（portal_desk.signup.err_*）。 */
const KNOWN = new Set([
  "registration_closed",
  "registration_daily_limit",
  "email_invalid",
  "email_domain_not_allowed",
  "email_taken",
  "email_code_expired",
  "email_code_exhausted",
  "email_code_daily_limit",
  "email_not_verified",
  "mail_send_failed",
  "invite_required",
  "invite_invalid",
  "invite_disabled",
  "invite_expired",
  "invite_used_up",
  "invite_repeated",
]);

const seconds = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.ceil(value) : 0;

export function describeSignupFailure(t: Translate, error: unknown): SignupFailure {
  if (!isApiClientError(error)) return { code: "", message: t("portal_desk.signup.err_offline"), wait: 0 };
  const code = extractApiErrorCode(error.payload).trim().toLowerCase();
  const details = extractApiErrorDetails(error.payload);
  const wait = seconds(details.retry_after_seconds);
  if (KNOWN.has(code)) return { code, message: t(`portal_desk.signup.err_${code}`), wait };
  if (code === "email_code_wrong") {
    const count = seconds(details.remaining);
    return {
      code,
      message: count ? t("portal_desk.signup.err_code_wrong_left", { count }) : t("portal_desk.signup.err_code_wrong"),
      wait: 0,
    };
  }
  if (error.status === 429) {
    return wait >= 60
      ? { code, message: t("portal_desk.signup.err_busy_minutes", { count: Math.ceil(wait / 60) }), wait }
      : { code, message: t("portal_desk.signup.err_busy_seconds", { count: wait || 10 }), wait };
  }
  // 超时和断线没有状态码；服务端自己出错时，那句英文对用户没有用。
  return { code, message: t(error.status ? "portal_desk.signup.err_server" : "portal_desk.signup.err_offline"), wait };
}
