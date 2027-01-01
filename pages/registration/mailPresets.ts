import type { MailInput, MailSecurity } from "@code-proxy/api-client";

/** 常用发信服务的服务器地址，选一个就不用去翻它的说明书。用户名有固定写法的一起填上。 */
export interface MailPreset {
  id: string;
  name: string;
  host: string;
  port: number;
  security: MailSecurity;
  username?: string;
}

export const MAIL_PRESETS: readonly MailPreset[] = [
  { id: "resend", name: "Resend", host: "smtp.resend.com", port: 465, security: "tls", username: "resend" },
  { id: "qq", name: "QQ 邮箱", host: "smtp.qq.com", port: 465, security: "tls" },
  { id: "exmail", name: "腾讯企业邮箱", host: "smtp.exmail.qq.com", port: 465, security: "tls" },
  { id: "163", name: "网易 163 邮箱", host: "smtp.163.com", port: 465, security: "tls" },
  { id: "aliyun", name: "阿里云邮件推送", host: "smtpdm.aliyun.com", port: 465, security: "tls" },
  { id: "gmail", name: "Gmail", host: "smtp.gmail.com", port: 465, security: "tls" },
  { id: "brevo", name: "Brevo", host: "smtp-relay.brevo.com", port: 587, security: "starttls" },
  { id: "sendgrid", name: "SendGrid", host: "smtp.sendgrid.net", port: 587, security: "starttls", username: "apikey" },
];

export const presetOf = (host: string): MailPreset | undefined =>
  MAIL_PRESETS.find((preset) => preset.host === host.trim().toLowerCase());

/** 换加密方式时，端口还是上一种的默认值就一起换；自己填过别的端口不动它。 */
export const PORT_OF: Record<MailSecurity, number> = { tls: 465, starttls: 587, none: 25 };

export function applyPreset(draft: MailInput, preset: MailPreset): MailInput {
  const moved = draft.smtp_host.trim().toLowerCase() !== preset.host;
  const fixedName = MAIL_PRESETS.some((item) => item.username && item.username === draft.smtp_username);
  return {
    ...draft,
    smtp_host: preset.host,
    smtp_port: preset.port,
    smtp_security: preset.security,
    smtp_username: preset.username ?? (fixedName ? "" : draft.smtp_username),
    // 密码是给原来那台服务器的，换了地址就要重新填。
    smtp_password: moved ? "" : draft.smtp_password,
  };
}
