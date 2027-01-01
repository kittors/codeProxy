import { extractApiErrorCode, extractApiErrorDetails, isApiClientError } from "@code-proxy/api-client";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** 发不出去的原因，每个一句怎么办（registration.mail.reason.*）；后端 internal/mailer 的 Reason…。 */
const MAIL_REASONS = new Set([
  "not_configured",
  "connect_failed",
  "address_blocked",
  "tls_failed",
  "auth_failed",
  "sender_rejected",
  "recipient_rejected",
  "recipient_not_allowed_by_plan",
  "rate_limited",
  "temporary_failure",
  "rejected",
  "unexpected_response",
]);

const FIELDS = new Set([
  "email_domains",
  "daily_limit",
  "initial_credit_usd",
  "code",
  "count",
  "max_uses",
  "max_people",
  "max_usd",
  "name",
  "rules",
  "templates",
  "note",
  "expires_at",
  "provider",
  "from_address",
  "from_name",
  "smtp_host",
  "smtp_port",
  "smtp_security",
  "smtp_username",
  "smtp_password",
  "cloudflare_account_id",
  "cloudflare_api_token",
]);

export interface AdminFailure {
  message: string;
  /** 哪一个输入框不对；和输入框无关时是空串。 */
  field: string;
  /** 对方服务器的原话，排查时要看。 */
  detail: string;
}

export const mailReasonText = (t: Translate, reason: string): string =>
  t(`registration.mail.reason.${MAIL_REASONS.has(reason) ? reason : "unexpected_response"}`);

/** 后端把最近一次失败存成「原因: 对方的原话」。 */
export function readMailFailure(t: Translate, stored: string): { message: string; detail: string } {
  const split = stored.indexOf(": ");
  const reason = split < 0 ? stored : stored.slice(0, split);
  return MAIL_REASONS.has(reason)
    ? { message: mailReasonText(t, reason), detail: split < 0 ? "" : stored.slice(split + 2) }
    : { message: mailReasonText(t, "unexpected_response"), detail: stored };
}

export function describeFailure(t: Translate, error: unknown): AdminFailure {
  const fallback = error instanceof Error ? error.message : String(error);
  if (!isApiClientError(error)) return { message: fallback, field: "", detail: "" };
  const code = extractApiErrorCode(error.payload).trim().toLowerCase();
  const details = extractApiErrorDetails(error.payload);
  const text = (key: string) => (typeof details[key] === "string" ? (details[key] as string) : "");
  if (code === "mail_send_failed") {
    return { message: mailReasonText(t, text("reason")), field: "", detail: text("detail") };
  }
  if (code === "invite_taken") return { message: t("registration.error.invite_taken"), field: "code", detail: "" };
  if (code === "invite_reward_without_limit") {
    return { message: t("registration.error.no_total"), field: "terms", detail: "" };
  }
  if (code === "invite_rules_in_use") return { message: t("registration.error.rules_in_use"), field: "", detail: "" };
  const field = text("field");
  // 规则里的哪一格由后端按位置说，例如 rules[0].give_params.usd；种类会变多，这里不逐个认。
  if (code === "invalid_field" && field.startsWith("rules[")) {
    return { message: t("registration.error.rule"), field, detail: "" };
  }
  if (code === "invalid_field" && FIELDS.has(field)) {
    const required = text("reason") === "required";
    return { message: t(required ? "registration.error.required" : `registration.error.${field}`), field, detail: "" };
  }
  if (code === "email_invalid") return { message: t("registration.error.email"), field: "to", detail: "" };
  if (error.status === 429) return { message: t("registration.error.busy"), field: "", detail: "" };
  return { message: fallback, field: "", detail: "" };
}
