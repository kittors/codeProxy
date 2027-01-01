import { IDENTITY_PASSWORD_MIN_LENGTH, passwordRuleStatus } from "@code-proxy/domain";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * 密码框下面那一行：还没开始写时说完整的要求，写了以后只说还差哪几条，都够了是空串。
 * 一条都没满足（例如只打了数字）时，列出四条和说一遍完整的要求是一回事，用短的那句。
 */
export function passwordLine(t: Translate, password: string): string {
  const met = passwordRuleStatus(password);
  if (!met.maxBytes) return t("identity_admin.password_too_long");
  const min = IDENTITY_PASSWORD_MIN_LENGTH;
  const rules = [
    { ok: met.minLength, label: t("portal_desk.signup.rule_length", { min }) },
    { ok: met.upper, label: t("portal_desk.signup.rule_upper") },
    { ok: met.lower, label: t("portal_desk.signup.rule_lower") },
    { ok: met.special, label: t("portal_desk.signup.rule_special") },
  ];
  const missing = rules.filter((rule) => !rule.ok);
  if (missing.length === 0) return "";
  if (missing.length === rules.length) return t("portal_desk.signup.password_hint", { min });
  return t("portal_desk.signup.password_missing", {
    items: missing.map((rule) => rule.label).join(t("portal_desk.signup.rule_and")),
  });
}
