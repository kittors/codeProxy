import { useTranslation } from "react-i18next";
import type { AuthFileItem } from "@code-proxy/api-client";
import { formatStructuredError } from "@code-proxy/domain";
import { Callout } from "@code-proxy/ui";
import type { QuotaState } from "@features/quota-preview/quota-types";

interface AuthFileStatusAlertProps {
  quotaState?: QuotaState | null;
  file?: AuthFileItem | null;
}

/**
 * 账号详情弹窗顶部的结构化错误诊断条：把探测或运行时失败转换为可读分类、排查建议和脱敏详情，
 * 避免仅展示笼统的 "upstream status probe failed" 或裸英文堆栈。
 */
export function AuthFileStatusAlert({ quotaState, file }: AuthFileStatusAlertProps) {
  const { t } = useTranslation();
  const rawQuotaError =
    typeof quotaState?.error === "string" ? quotaState.error.trim() : "";
  const hasQuotaError = Boolean(
    quotaState && (quotaState.status === "error" || rawQuotaError.length > 0),
  );
  const hasBotFlag = Boolean(quotaState?.botFlagged);
  const rawStatusMessage =
    typeof file?.status_message === "string" ? file.status_message.trim() : "";

  if (!hasQuotaError && !rawStatusMessage && !hasBotFlag) {
    return null;
  }

  const botFlagBanner = hasBotFlag ? (
    <div
      className="mb-3 shrink-0"
      data-testid="auth-file-detail-bot-flag-alert"
      data-bot-flag-source={quotaState?.botFlagSource ?? ""}
    >
      <Callout
        tone="warning"
        title={t("auth_files.bot_flag_alert_title", {
          source: quotaState?.botFlagSource ?? "?",
        })}
      >
        <p className="text-xs text-sn-label2">
          {t("auth_files.bot_flag_alert_desc", {
            source: quotaState?.botFlagSource ?? "?",
          })}
        </p>
      </Callout>
    </div>
  ) : null;

  if (!hasQuotaError && !rawStatusMessage) {
    return botFlagBanner;
  }

  const formatted = formatStructuredError(t, {
    code: hasQuotaError ? quotaState?.errorCode : undefined,
    summary: hasQuotaError ? rawQuotaError || undefined : rawStatusMessage,
    detail: hasQuotaError ? quotaState?.errorDetail : undefined,
  });

  const errorSource = hasQuotaError ? "probe" : "runtime";
  const bannerTitle = hasQuotaError
    ? t("auth_files.status_error_banner_title")
    : t("auth_files.runtime_error_banner_title");

  return (
    <>
      {botFlagBanner}
      <div
        className="mb-3 shrink-0"
        data-testid="auth-file-detail-status-alert"
        data-error-code={formatted.code}
        data-error-source={errorSource}
      >
        <Callout
          tone="danger"
          title={`${bannerTitle} · ${formatted.badge}`}
        >
          <p className="text-xs font-medium text-sn-label">{formatted.title}</p>
          {formatted.suggestion ? (
            <p className="mt-1 text-xs text-sn-label2">
              {t("structured_errors.next_step")}: {formatted.suggestion}
            </p>
          ) : null}
          {formatted.detail ? (
            <p className="mt-1 break-all font-mono text-2xs text-sn-label3">
              {t("auth_files.status_error_detail_label")}: {formatted.detail}
            </p>
          ) : null}
        </Callout>
      </div>
    </>
  );
}
