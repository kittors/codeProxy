import {
  formatStructuredError,
  type FormattedStructuredError,
  type StructuredErrorInput,
  type TranslateFn,
} from "@code-proxy/domain";
import { isRecord } from "./response";

const MAX_ERROR_TEXT_LENGTH = 2000;

export interface ApiErrorOptions {
  message: string;
  status?: number;
  statusText?: string;
  url?: string;
  method?: string;
  payload?: unknown;
  data?: unknown;
  isTimeout?: boolean;
  isAuthError?: boolean;
  cause?: unknown;
}

export type ApiClientErrorOptions = ApiErrorOptions;
export type ApiErrorBody = Record<string, unknown> | string | null;

export const isAbortError = (error: unknown): error is DOMException =>
  typeof DOMException !== "undefined" &&
  error instanceof DOMException &&
  error.name === "AbortError";

export const truncateErrorText = (text: string): string => {
  if (text.length <= MAX_ERROR_TEXT_LENGTH) return text;
  return `${text.slice(0, MAX_ERROR_TEXT_LENGTH)}...`;
};

/**
 * Detects an HTML error page (e.g. Cloudflare 502/503/504 or nginx error document)
 * so API clients never dump raw markup into user-facing toasts.
 */
export const isHtmlDocument = (contentType: string, text: string): boolean => {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const startsLikeHtml = /^<!doctype html\b|^<html[\s>]/i.test(trimmed);
  if (contentType.toLowerCase().includes("text/html")) {
    return startsLikeHtml;
  }
  return startsLikeHtml;
};

export const buildHtmlErrorMessage = (
  response: Pick<Response, "status" | "statusText">,
  label = "Service",
): string => {
  const status = response.status || 0;
  const suffix = response.statusText?.trim()
    ? `${status} ${response.statusText.trim()}`
    : String(status);
  return `${label} temporarily returned an HTML error page (${suffix}).`;
};

/**
 * Reads the flat `{"error": "<code>", "message": "<reason>"}` body several CliRelay
 * management handlers answer with (PUT /config.yaml's invalid_yaml / invalid_config,
 * the update and Vertex import handlers) as "code: reason". The string `error` alone
 * gave operators the bare code and hid the reason they act on, such as which YAML
 * line or channel group failed; the code stays in front so a message can still be
 * matched against server logs. Handled here rather than reshaped on the server: the
 * panel auto-updates onto older backends that keep answering this way.
 */
const joinErrorCodeAndReason = (error: unknown, message: unknown): string => {
  if (typeof error !== "string" || typeof message !== "string") return "";
  const code = error.trim();
  const reason = message.trim();
  if (!code || !reason) return "";
  const lowerCode = code.toLowerCase();
  const lowerReason = reason.toLowerCase();
  // A reason that already is, or leads with, its code is not prefixed twice.
  if (lowerReason === lowerCode || lowerReason.startsWith(`${lowerCode}:`)) return reason;
  return `${code}: ${reason}`;
};

export const extractApiErrorMessage = (payload: unknown, fallback: string): string => {
  if (typeof payload === "string" && payload.trim()) {
    return truncateErrorText(payload.trim());
  }
  if (!isRecord(payload)) return fallback;

  const codeWithReason = joinErrorCodeAndReason(payload.error, payload.message);
  if (codeWithReason) return truncateErrorText(codeWithReason);

  const nestedError = isRecord(payload.error) ? payload.error : null;
  const candidates = [payload.error, nestedError?.message, payload.message, payload.detail];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return truncateErrorText(candidate.trim());
    }
  }
  return fallback;
};

export const extractApiErrorCode = (payload: unknown): string => {
  if (!isRecord(payload)) return "";
  if (typeof payload.error_code === "string" && payload.error_code.trim()) {
    return payload.error_code.trim();
  }
  if (typeof payload.code === "string" && payload.code.trim()) return payload.code.trim();
  if (isRecord(payload.error) && typeof payload.error.code === "string" && payload.error.code.trim()) {
    return payload.error.code.trim();
  }
  // Flat error envelopes like {"error": "request_failed", "message": "..."}
  if (
    typeof payload.error === "string" &&
    /^[a-z][a-z0-9_]{2,63}$/.test(payload.error.trim()) &&
    typeof payload.message === "string" &&
    payload.message.trim()
  ) {
    return payload.error.trim();
  }
  return "";
};

/**
 * The structured `details` an error carries alongside its code — for example a
 * cooldown's `retry_after_seconds`, which is the difference between telling a
 * locked-out user "try again later" and telling them how much later.
 */
export const extractApiErrorDetails = (payload: unknown): Record<string, unknown> => {
  if (!isRecord(payload)) return {};
  if (isRecord(payload.details)) return payload.details;
  if (isRecord(payload.error) && isRecord(payload.error.details)) return payload.error.details;
  return {};
};

export const extractApiErrorField = (payload: unknown): string => {
  if (!isRecord(payload)) return "";
  if (typeof payload.field === "string" && payload.field.trim()) return payload.field.trim();
  const details = extractApiErrorDetails(payload);
  return typeof details.field === "string" ? details.field.trim() : "";
};

export const extractApiErrorDetail = (payload: unknown): string => {
  if (!isRecord(payload)) return "";
  for (const candidate of [payload.error_detail, payload.detail]) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  const details = extractApiErrorDetails(payload);
  return typeof details.detail === "string" ? details.detail.trim() : "";
};

export const extractApiErrorSuggestion = (payload: unknown): string => {
  if (!isRecord(payload)) return "";
  if (typeof payload.suggestion === "string" && payload.suggestion.trim()) {
    return payload.suggestion.trim();
  }
  const details = extractApiErrorDetails(payload);
  return typeof details.suggestion === "string" ? details.suggestion.trim() : "";
};

/**
 * 从任意 API 异常或错误对象提取结构化错误上下文，供全站统一的 formatStructuredError 消费。
 */
export const extractStructuredApiError = (error: unknown): StructuredErrorInput => {
  if (isApiClientError(error)) {
    const payload = error.payload ?? error.data;
    const details = extractApiErrorDetails(payload);
    const code =
      extractApiErrorCode(payload) ||
      (error.isTimeout ? "upstream_timeout" : error.status === 0 ? "upstream_connection_failed" : "");
    const payloadRecord = isRecord(payload) ? payload : null;
    const summary =
      (typeof payloadRecord?.error_summary === "string" && payloadRecord.error_summary.trim()) ||
      extractApiErrorMessage(payload, error.message);
    return {
      code,
      summary,
      detail: extractApiErrorDetail(payload),
      message: error.message,
      suggestion: extractApiErrorSuggestion(payload),
      statusCode: error.status || undefined,
      field: extractApiErrorField(payload),
      details,
    };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  if (typeof error === "string") {
    return { message: error };
  }
  if (isRecord(error)) {
    const details = extractApiErrorDetails(error);
    return {
      code: extractApiErrorCode(error),
      summary:
        (typeof error.error_summary === "string" && error.error_summary.trim()) ||
        extractApiErrorMessage(error, ""),
      detail: extractApiErrorDetail(error),
      suggestion: extractApiErrorSuggestion(error),
      field: extractApiErrorField(error),
      details,
    };
  }
  return {};
};

export const formatApiError = (
  error: unknown,
  t: TranslateFn,
  fallback?: string,
): FormattedStructuredError => {
  const extracted = extractStructuredApiError(error);
  if (!extracted.code && !extracted.summary && !extracted.message && fallback) {
    return formatStructuredError(t, { message: fallback });
  }
  return formatStructuredError(t, extracted);
};

export class ApiError extends Error {
  readonly name: string = "ApiError";

  readonly status: number;

  readonly statusText: string;

  readonly url: string;

  readonly method: string;

  readonly payload: unknown;

  readonly data: unknown;

  readonly isTimeout: boolean;

  readonly isAuthError: boolean;

  constructor({
    message,
    status = 0,
    statusText = "",
    url = "",
    method = "",
    payload = null,
    data,
    isTimeout = false,
    isAuthError = false,
    cause,
  }: ApiErrorOptions) {
    super(message);
    this.status = status;
    this.statusText = statusText;
    this.url = url;
    this.method = method;
    this.payload = data ?? payload;
    this.data = this.payload;
    this.isTimeout = isTimeout;
    this.isAuthError = isAuthError;
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

export class ApiClientError extends ApiError {
  readonly name = "ApiClientError";
}

export const isApiClientError = (error: unknown): error is ApiError => error instanceof ApiError;
