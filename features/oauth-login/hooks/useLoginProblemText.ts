import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { formatStructuredError, resolveStructuredErrorCode } from "@code-proxy/domain";
import type { LoginProblem } from "../model/loginErrors";

/** Copy for a login problem: what happened and what to do about it. */
export function useLoginProblemText() {
  const { t } = useTranslation();
  return useCallback(
    (problem: LoginProblem, stage: "start" | "login" = "login") => {
      switch (problem.kind) {
        case "expired":
          return t("add_account.problems.expired");
        case "superseded":
          return t("add_account.problems.superseded");
        case "provider_mismatch":
          return t("add_account.problems.provider_mismatch");
        case "invalid_callback":
          return t("add_account.problems.invalid_callback");
        case "invalid_redirect_url":
          return t("add_account.problems.invalid_redirect_url");
        case "proxy_auth_failed":
          return t("add_account.problems.proxy_auth_failed");
        case "proxy_breaker_open":
          return t("add_account.problems.proxy_breaker_open");
        case "proxy_unreachable":
          return t("add_account.problems.proxy_unreachable");
        case "proxy_invalid_url":
          return t("add_account.problems.proxy_invalid_url");
        case "network":
          return t("add_account.problems.network");
        case "failed": {
          const raw = problem.message.trim();
          const lowered = raw.toLowerCase();
          // 拦截旧后端笼统的 "failed to generate authorization url" / "request_failed"
          if (!raw || lowered === "failed to generate authorization url" || lowered === "request_failed") {
            return stage === "start"
              ? t("add_account.problems.start_failed_generic")
              : t("add_account.problems.failed_generic");
          }
          const resolvedCode = resolveStructuredErrorCode({ message: raw });
          const displayMessage =
            resolvedCode !== "unknown"
              ? formatStructuredError(t, { code: resolvedCode, message: raw }).summary
              : raw;
          if (stage === "start") {
            return t("add_account.problems.start_failed", { message: displayMessage });
          }
          return t("add_account.problems.failed", { message: displayMessage });
        }
      }
    },
    [t],
  );
}
