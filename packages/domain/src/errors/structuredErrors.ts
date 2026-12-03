export type StructuredErrorCode =
  | "proxy_auth_failed"
  | "proxy_breaker_open"
  | "proxy_timeout"
  | "proxy_connection_refused"
  | "proxy_dns_failed"
  | "proxy_tls_failed"
  | "proxy_unreachable"
  | "proxy_invalid_url"
  | "upstream_unauthorized"
  | "upstream_forbidden"
  | "upstream_rate_limited"
  | "upstream_server_error"
  | "upstream_timeout"
  | "upstream_connection_failed"
  | "upstream_bad_request"
  | "request_canceled"
  | "unsupported_probe"
  | "stale_refresh"
  | "invalid_url"
  | "invalid_redirect_url"
  | "invalid_request_body"
  | "empty_request_body"
  | "invalid_json_syntax"
  | "invalid_field_type"
  | "missing_required_field"
  | "invalid_field"
  | "request_body_too_large"
  | "read_body_failed"
  | "not_found"
  | "service_unavailable"
  | "internal_error";

export interface StructuredErrorInput {
  code?: string | null;
  summary?: string | null;
  detail?: string | null;
  message?: string | null;
  suggestion?: string | null;
  statusCode?: number | null;
  field?: string | null;
  proxyId?: string | null;
  proxyName?: string | null;
  details?: Record<string, unknown> | null;
}

export interface FormattedStructuredError {
  code: string;
  /** 适合放在卡片/表格紧凑红标上的短文案（如「代理认证失败」「授权失效 401」） */
  badge: string;
  /** 清晰可读的主原因文案（附代理名称/ID、HTTP 状态码或字段名） */
  title: string;
  /** 可执行的下一步排查建议 */
  suggestion: string;
  /** 脱敏后的底层排查细节（仅在不冗余、非笼统英文时提供） */
  detail?: string;
  /** 单行合并摘要（适合 Toast 与精简提示） */
  summary: string;
  /** 多行悬浮详情（适合 HoverTooltip / 详情面板） */
  tooltip: string;
}

export type TranslateFn = (key: string, options?: Record<string, unknown>) => string;

const KNOWN_CODES: ReadonlySet<string> = new Set<StructuredErrorCode>([
  "proxy_auth_failed",
  "proxy_breaker_open",
  "proxy_timeout",
  "proxy_connection_refused",
  "proxy_dns_failed",
  "proxy_tls_failed",
  "proxy_unreachable",
  "proxy_invalid_url",
  "upstream_unauthorized",
  "upstream_forbidden",
  "upstream_rate_limited",
  "upstream_server_error",
  "upstream_timeout",
  "upstream_connection_failed",
  "upstream_bad_request",
  "request_canceled",
  "unsupported_probe",
  "stale_refresh",
  "invalid_url",
  "invalid_redirect_url",
  "invalid_request_body",
  "empty_request_body",
  "invalid_json_syntax",
  "invalid_field_type",
  "missing_required_field",
  "invalid_field",
  "request_body_too_large",
  "read_body_failed",
  "not_found",
  "service_unavailable",
  "internal_error",
]);

const GENERIC_LEGACY_PHRASES = new Set([
  "upstream status probe failed",
  "upstream probe failed",
  "probe_failed",
  "status_error",
  "request_failed",
  "request failed",
  "unknown error",
  "unknown_error",
  "bad url",
  "invalid url",
  "invalid test_url",
  "invalid body",
  "invalid_body",
  "failed to read body",
  "failed to build proxy transport",
  "failed to generate authorization url",
  "error",
]);

/** 前端二次安全脱敏：即使旧后端/旧缓存残留凭据，也绝不渲染明文密码、Token 或 Cookie。 */
export function sanitizeClientErrorText(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  return trimmed
    .replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^\s/"']+)@/g, "$1***@")
    .replace(
      /\b((?:proxy-)?authorization\s*[:=]\s*)(?:(?:bearer|basic|digest|token)\s+[^\s,;'"}\]]+|[^\s,;'"}\]]+)/gi,
      "$1***",
    )
    .replace(/\b((?:set-)?cookie\s*[:=]\s*)[^\r\n"}\]]+/gi, "$1***")
    .replace(/\b(bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi, "$1***")
    .replace(/\b(basic\s+)[A-Za-z0-9+/=]{6,}/gi, "$1***")
    .replace(/\bsk-[A-Za-z0-9._-]{8,}\b/g, "sk-***")
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "jwt-***")
    .replace(/\s+/g, " ")
    .trim();
}

const readDetailString = (details: Record<string, unknown> | null | undefined, key: string): string => {
  const value = details?.[key];
  return typeof value === "string" ? value.trim() : "";
};

const readDetailNumber = (details: Record<string, unknown> | null | undefined, key: string): number | undefined => {
  const value = details?.[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const extractHttpStatus = (text: string, explicitStatus?: number | null): number | undefined => {
  if (typeof explicitStatus === "number" && Number.isFinite(explicitStatus) && explicitStatus >= 400) {
    return Math.round(explicitStatus);
  }
  const match = text.match(
    /(?:\b(?:upstream\s+http|http(?:\s+status)?|status(?:\s+code)?)|返回)\s*[:=]?\s*([45]\d{2})\b/i,
  );
  if (match?.[1]) {
    const status = Number(match[1]);
    if (Number.isFinite(status)) return status;
  }
  const leadMatch = text.match(/^([45]\d{2})\b/);
  if (leadMatch?.[1]) {
    const status = Number(leadMatch[1]);
    if (Number.isFinite(status)) return status;
  }
  return undefined;
};

const isProxyCue = (lower: string): boolean =>
  lower.includes("proxyconnect") ||
  lower.includes("socks connect") ||
  lower.includes("socks5") ||
  lower.includes("socks4") ||
  lower.includes("proxy authentication") ||
  lower.includes("username/password authentication failed") ||
  lower.includes("no acceptable authentication methods") ||
  lower.includes("egress proxy") ||
  lower.includes("bound proxy") ||
  lower.includes("proxy transport") ||
  lower.includes("proxy dial") ||
  lower.includes("proxy timeout") ||
  lower.includes("invalid proxy") ||
  lower.includes("bad proxy") ||
  lower.includes("出站代理");

/**
 * 将后端结构化错误码或旧缓存/旧后端裸英文错误统一归一为标准 StructuredErrorCode。
 */
export function resolveStructuredErrorCode(input: StructuredErrorInput): string {
  const rawCode = (input.code ?? "").trim().toLowerCase();
  const combined = sanitizeClientErrorText(
    [input.summary, input.message, input.detail].filter(Boolean).join(" "),
  );
  const lower = combined.toLowerCase();
  const httpStatus = extractHttpStatus(
    combined,
    input.statusCode ?? readDetailNumber(input.details, "http_status"),
  );

  // 1. 已经是标准细化码：直接保留
  if (KNOWN_CODES.has(rawCode)) {
    return rawCode;
  }

  // 2. 兼容旧版后端机器码映射
  if (rawCode === "egress_unavailable") return "proxy_breaker_open";
  if (rawCode === "invalid_body") return "invalid_request_body";
  if (rawCode === "unsupported_url_scheme" || rawCode === "missing_url_host" || rawCode === "missing_url") {
    return "invalid_url";
  }
  if (rawCode === "proxy_connection_failed") {
    if (lower.includes("407") || lower.includes("auth")) return "proxy_auth_failed";
    if (lower.includes("refused")) return "proxy_connection_refused";
    if (lower.includes("no such host") || lower.includes("dns")) return "proxy_dns_failed";
    if (lower.includes("tls") || lower.includes("x509") || lower.includes("certificate")) return "proxy_tls_failed";
    if (lower.includes("timeout") || lower.includes("deadline")) return "proxy_timeout";
    return "proxy_unreachable";
  }
  if (
    rawCode === "dns_lookup_failed" ||
    rawCode === "upstream_tls_error" ||
    rawCode === "connection_refused" ||
    rawCode === "connection_reset" ||
    rawCode === "network_unreachable" ||
    rawCode === "upstream_request_failed"
  ) {
    return "upstream_connection_failed";
  }

  // 3. 针对旧缓存/旧后端裸文本（如 "probe_failed" + "upstream status probe failed" / "bad url"）做智能模式识别
  if (
    lower.includes("proxy_breaker_open") ||
    (lower.includes("egress proxy unavailable") && lower.includes("request not sent")) ||
    lower.includes("已触发熔断")
  ) {
    return "proxy_breaker_open";
  }
  if (
    httpStatus === 407 ||
    lower.includes("proxy authentication required") ||
    lower.includes("proxy authentication rejected") ||
    lower.includes("username/password authentication failed") ||
    lower.includes("no acceptable authentication methods")
  ) {
    return "proxy_auth_failed";
  }
  if (
    lower.includes("failed to build proxy transport") ||
    lower.includes("bound proxy is unavailable") ||
    lower.includes("unsupported proxy scheme") ||
    lower.includes("invalid proxy") ||
    lower.includes("bad proxy") ||
    lower.includes("proxy url must include")
  ) {
    return "proxy_invalid_url";
  }
  if (isProxyCue(lower)) {
    if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("deadline")) {
      return "proxy_timeout";
    }
    if (lower.includes("connection refused")) return "proxy_connection_refused";
    if (lower.includes("no such host") || lower.includes("dns") || lower.includes("name resolution")) {
      return "proxy_dns_failed";
    }
    if (lower.includes("tls:") || lower.includes("x509:") || lower.includes("certificate")) {
      return "proxy_tls_failed";
    }
    return "proxy_unreachable";
  }

  if (
    httpStatus === 401 ||
    lower.includes("unauthorized") ||
    lower.includes("upstream authorization failed") ||
    lower.includes("token unavailable") ||
    lower.includes("invalid_grant") ||
    lower.includes("reauth_required")
  ) {
    return "upstream_unauthorized";
  }
  if (
    httpStatus === 403 ||
    lower.includes("forbidden") ||
    lower.includes("access denied") ||
    lower.includes("upstream access was denied") ||
    lower.includes("account suspended")
  ) {
    return "upstream_forbidden";
  }
  if (
    httpStatus === 429 ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("quota exceeded")
  ) {
    return "upstream_rate_limited";
  }
  if (typeof httpStatus === "number" && httpStatus >= 500 && httpStatus <= 599) {
    return "upstream_server_error";
  }
  if (
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("deadline exceeded") ||
    lower.includes("upstream status probe timed out")
  ) {
    return "upstream_timeout";
  }
  if (lower === "bad url" || lower === "invalid url" || lower === "invalid test_url") {
    return "invalid_url";
  }
  if (lower === "invalid body" || lower === "invalid json" || lower.includes("unexpected end of json")) {
    return "invalid_request_body";
  }
  if (lower === "failed to read body") {
    return "read_body_failed";
  }
  if (
    lower.includes("upstream status probe failed") ||
    lower.includes("upstream probe failed") ||
    lower === "request failed" ||
    lower === "request_failed" ||
    lower.includes("connection refused") ||
    lower.includes("connection reset") ||
    lower.includes("no such host") ||
    lower.includes("network is unreachable") ||
    lower.includes("unexpected eof") ||
    lower.includes("tls:") ||
    lower.includes("x509:") ||
    rawCode === "probe_failed" ||
    rawCode === "request_failed"
  ) {
    return "upstream_connection_failed";
  }

  return rawCode || "unknown";
}

const isGenericLegacyPhrase = (text: string): boolean => {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return true;
  if (GENERIC_LEGACY_PHRASES.has(normalized)) return true;
  return /^(?:upstream\s+http|http)\s+[45]\d{2}$/.test(normalized);
};

const formatProxyLabel = (proxyName?: string | null, proxyId?: string | null): string => {
  const name = (proxyName ?? "").trim();
  const id = (proxyId ?? "").trim();
  if (name && id && name.toLowerCase() !== id.toLowerCase()) return `${name} (${id})`;
  return name || id;
};

/**
 * 全站统一结构化错误格式化器：
 * - 将后端新增的结构化错误码及旧缓存/旧后端裸英文统一转换为本地化徽章 + 精准原因 + 排查建议；
 * - 若后端已提供精准中文/脱敏 summary 且非笼统占位文案，保留其具体上下文（如代理名称/ID、出错字段或状态码）。
 */
export function formatStructuredError(
  t: TranslateFn,
  input: StructuredErrorInput,
): FormattedStructuredError {
  const code = resolveStructuredErrorCode(input);
  const proxyName = input.proxyName ?? readDetailString(input.details, "proxy_name");
  const proxyId = input.proxyId ?? readDetailString(input.details, "proxy_id");
  const proxyLabel = formatProxyLabel(proxyName, proxyId);
  const field = (input.field ?? readDetailString(input.details, "field")).trim();

  const rawSummary = sanitizeClientErrorText(input.summary || input.message);
  const rawDetail = sanitizeClientErrorText(input.detail || readDetailString(input.details, "detail"));
  const httpStatus = extractHttpStatus(
    [rawSummary, rawDetail].filter(Boolean).join(" "),
    input.statusCode ?? readDetailNumber(input.details, "http_status"),
  );

  const interpolation = {
    proxy: proxyLabel ? `（${proxyLabel}）` : "",
    proxyName: proxyLabel,
    status: httpStatus ? String(httpStatus) : "",
    field,
  };

  const hasCatalog = KNOWN_CODES.has(code);
  const badgeKey = hasCatalog ? `structured_errors.codes.${code}.badge` : "structured_errors.fallback.badge";
  const titleKey = hasCatalog ? `structured_errors.codes.${code}.title` : "structured_errors.fallback.title";
  const suggestionKey = hasCatalog
    ? `structured_errors.codes.${code}.suggestion`
    : "structured_errors.fallback.suggestion";

  const defaultBadge = t(badgeKey, { ...interpolation, defaultValue: t("common.error") });
  const badge =
    code === "upstream_server_error" && httpStatus
      ? t("structured_errors.codes.upstream_server_error.badge_with_status", {
          status: httpStatus,
          defaultValue: `${defaultBadge} ${httpStatus}`,
        })
      : defaultBadge;

  const catalogTitle = t(titleKey, { ...interpolation, defaultValue: defaultBadge });
  const catalogSuggestion = (input.suggestion ?? "").trim() ||
    readDetailString(input.details, "suggestion") ||
    t(suggestionKey, { ...interpolation, defaultValue: "" });

  // 如果后端已经给了非笼统的精准可读原因（且不等于裸码或旧占位词），优先保留它的上下文细节
  const serverSummaryUseful =
    rawSummary !== "" &&
    !isGenericLegacyPhrase(rawSummary) &&
    rawSummary.toLowerCase() !== code.toLowerCase();

  let title = catalogTitle;
  if (serverSummaryUseful) {
    // 若后端已给出中文或带明确代理/字段/状态说明的精准摘要，直接使用；若为纯英文底层报错，以本地化标题为主、原文放到 detail
    const hasCJK = /[\u4e00-\u9fff]/.test(rawSummary);
    if (hasCJK || !hasCatalog) {
      title = rawSummary;
    }
  }

  const candidateDetail =
    rawDetail && !isGenericLegacyPhrase(rawDetail) && rawDetail !== title
      ? rawDetail
      : serverSummaryUseful && rawSummary !== title
        ? rawSummary
        : undefined;

  const summary =
    catalogSuggestion && !title.includes(catalogSuggestion)
      ? `${title}：${catalogSuggestion}`
      : title;

  const tooltipLines = [title];
  if (catalogSuggestion && !title.includes(catalogSuggestion)) {
    tooltipLines.push(`${t("structured_errors.next_step")}: ${catalogSuggestion}`);
  }
  if (candidateDetail && !title.includes(candidateDetail)) {
    tooltipLines.push(`${t("structured_errors.detail")}: ${candidateDetail}`);
  }

  return {
    code,
    badge,
    title,
    suggestion: catalogSuggestion,
    ...(candidateDetail ? { detail: candidateDetail } : {}),
    summary,
    tooltip: tooltipLines.join("\n"),
  };
}
