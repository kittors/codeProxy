import {
  extractApiErrorCode,
  extractApiErrorMessage,
  isApiClientError,
} from "@code-proxy/api-client";
import { sanitizeClientErrorText } from "@code-proxy/domain";

/**
 * What went wrong with a login, in terms the dialog can act on. Each kind maps
 * to copy that tells the operator what to do next instead of echoing the
 * server's English message.
 */
export type LoginProblem =
  | { kind: "expired" }
  | { kind: "superseded" }
  | { kind: "provider_mismatch" }
  | { kind: "invalid_callback" }
  | { kind: "invalid_redirect_url" }
  | { kind: "proxy_auth_failed" }
  | { kind: "proxy_breaker_open" }
  | { kind: "proxy_unreachable" }
  | { kind: "proxy_invalid_url" }
  | { kind: "network" }
  | { kind: "failed"; message: string };

const fromMessage = (message: string): LoginProblem | null => {
  if (/superseded|replaced by another/i.test(message)) return { kind: "superseded" };
  if (/expired|unknown or expired state|state not found/i.test(message)) return { kind: "expired" };
  if (/provider does not match/i.test(message)) return { kind: "provider_mismatch" };
  if (/invalid redirect_url|redirect_url.*must include|redirect_url.*invalid/i.test(message)) {
    return { kind: "invalid_redirect_url" };
  }
  if (/invalid state|state is required|code or error is required/i.test(message)) {
    return { kind: "invalid_callback" };
  }
  if (/proxy authentication|username\/password authentication failed|\b407\b/i.test(message)) {
    return { kind: "proxy_auth_failed" };
  }
  if (/proxy_breaker_open|egress proxy unavailable|已触发熔断/i.test(message)) {
    return { kind: "proxy_breaker_open" };
  }
  if (/failed to build proxy transport|unsupported proxy scheme|invalid proxy/i.test(message)) {
    return { kind: "proxy_invalid_url" };
  }
  if (/proxyconnect|socks connect|egress proxy/i.test(message)) {
    return { kind: "proxy_unreachable" };
  }
  return null;
};

const fromCode = (code: string): LoginProblem | null => {
  switch (code) {
    case "oauth_login_expired":
      return { kind: "expired" };
    case "oauth_login_superseded":
      return { kind: "superseded" };
    case "invalid_redirect_url":
      return { kind: "invalid_redirect_url" };
    case "proxy_auth_failed":
      return { kind: "proxy_auth_failed" };
    case "proxy_breaker_open":
    case "egress_unavailable":
      return { kind: "proxy_breaker_open" };
    case "proxy_invalid_url":
      return { kind: "proxy_invalid_url" };
    case "proxy_timeout":
    case "proxy_connection_refused":
    case "proxy_dns_failed":
    case "proxy_tls_failed":
    case "proxy_unreachable":
    case "proxy_connection_failed":
      return { kind: "proxy_unreachable" };
    default:
      return null;
  }
};

/** A failed request: starting a login, polling it or submitting its callback. */
export function describeLoginError(error: unknown): LoginProblem {
  if (isApiClientError(error)) {
    const byCode = fromCode(extractApiErrorCode(error.payload));
    if (byCode) return byCode;
    if (error.status === 0 || error.isTimeout) return { kind: "network" };
    const message = sanitizeClientErrorText(extractApiErrorMessage(error.payload, error.message));
    // Older servers answer an unknown or expired state with a bare 404.
    if (error.status === 404) return fromMessage(message) ?? { kind: "expired" };
    return fromMessage(message) ?? { kind: "failed", message };
  }
  if (error instanceof TypeError) return { kind: "network" };
  const message = sanitizeClientErrorText(
    error instanceof Error ? error.message : typeof error === "string" ? error : "",
  );
  return fromMessage(message) ?? { kind: "failed", message };
}

/** A status poll that answered `{ status: "error" }`: the login itself failed. */
export function describeStatusError(status: { error?: string; code?: string }): LoginProblem {
  const byCode = status.code ? fromCode(status.code) : null;
  if (byCode) return byCode;
  const message = sanitizeClientErrorText(status.error);
  return fromMessage(message) ?? { kind: "failed", message };
}
