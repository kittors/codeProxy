import { describe, expect, test } from "vitest";
import zhCN from "../../../../i18n/src/locales/zh-CN.json";
import en from "../../../../i18n/src/locales/en.json";
import ru from "../../../../i18n/src/locales/ru.json";
import {
  formatStructuredError,
  resolveStructuredErrorCode,
  sanitizeClientErrorText,
  type StructuredErrorCode,
} from "../structuredErrors";
import { diagnoseUrl, isValidUrlHostname } from "../urlValidation";

const readPath = (obj: Record<string, unknown>, path: string): unknown =>
  path.split(".").reduce<unknown>((acc, seg) => {
    if (acc && typeof acc === "object" && seg in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[seg];
    }
    return undefined;
  }, obj);

const makeTranslator = (dict: Record<string, unknown>) => {
  return (key: string, options?: Record<string, unknown>): string => {
    const raw = readPath(dict, key);
    let template = typeof raw === "string" ? raw : String(options?.defaultValue ?? key);
    if (options) {
      for (const [k, v] of Object.entries(options)) {
        if (k === "defaultValue") continue;
        template = template.replaceAll(`{{${k}}}`, String(v ?? ""));
      }
    }
    return template;
  };
};

const ALL_CODES: StructuredErrorCode[] = [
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
];

describe("structuredErrors", () => {
  test("all three locales define badge/title/suggestion for every structured error code", () => {
    const locales = { "zh-CN": zhCN, en, ru } as const;
    for (const [lang, dict] of Object.entries(locales)) {
      expect(readPath(dict, "structured_errors.next_step"), `${lang}.next_step`).toBeTruthy();
      expect(readPath(dict, "structured_errors.detail"), `${lang}.detail`).toBeTruthy();
      for (const code of ALL_CODES) {
        expect(readPath(dict, `structured_errors.codes.${code}.badge`), `${lang}.${code}.badge`).toBeTruthy();
        expect(readPath(dict, `structured_errors.codes.${code}.title`), `${lang}.${code}.title`).toBeTruthy();
        expect(
          readPath(dict, `structured_errors.codes.${code}.suggestion`),
          `${lang}.${code}.suggestion`,
        ).toBeTruthy();
      }
      expect(
        readPath(dict, "structured_errors.codes.upstream_server_error.badge_with_status"),
        `${lang}.badge_with_status`,
      ).toBeTruthy();
    }
  });

  test("resolves legacy generic phrases and raw errors into precise structured codes", () => {
    expect(
      resolveStructuredErrorCode({
        code: "probe_failed",
        summary: "socks connect tcp 10.0.0.2:1080: username/password authentication failed",
      }),
    ).toBe("proxy_auth_failed");
    expect(
      resolveStructuredErrorCode({
        code: "egress_unavailable",
        message: "egress proxy unavailable; request not sent",
      }),
    ).toBe("proxy_breaker_open");
    expect(
      resolveStructuredErrorCode({
        message: "proxyconnect tcp: dial tcp 198.51.100.1:8080: i/o timeout",
      }),
    ).toBe("proxy_timeout");
    expect(
      resolveStructuredErrorCode({
        message: "proxyconnect tcp: dial tcp 198.51.100.1:8080: connect: connection refused",
      }),
    ).toBe("proxy_connection_refused");
    expect(
      resolveStructuredErrorCode({
        message: "proxyconnect tcp: lookup bad-proxy.invalid: no such host",
      }),
    ).toBe("proxy_dns_failed");
    expect(
      resolveStructuredErrorCode({
        message: "proxyconnect tcp: tls: failed to verify certificate: x509: certificate signed by unknown authority",
      }),
    ).toBe("proxy_tls_failed");
    expect(resolveStructuredErrorCode({ message: "failed to build proxy transport" })).toBe("proxy_invalid_url");
    expect(resolveStructuredErrorCode({ message: "bad url" })).toBe("invalid_url");
    expect(resolveStructuredErrorCode({ message: "invalid body" })).toBe("invalid_request_body");
    expect(resolveStructuredErrorCode({ message: "failed to read body" })).toBe("read_body_failed");
    expect(
      resolveStructuredErrorCode({ code: "probe_failed", message: "upstream status probe failed" }),
    ).toBe("upstream_connection_failed");
    expect(resolveStructuredErrorCode({ statusCode: 401, message: "unauthorized" })).toBe("upstream_unauthorized");
    expect(resolveStructuredErrorCode({ statusCode: 403, message: "forbidden" })).toBe("upstream_forbidden");
    expect(resolveStructuredErrorCode({ statusCode: 429, message: "rate limit" })).toBe("upstream_rate_limited");
    expect(resolveStructuredErrorCode({ statusCode: 503, message: "service unavailable" })).toBe(
      "upstream_server_error",
    );
  });

  test("formats proxy and upstream errors into localized badge, title, suggestion, and tooltip without legacy boilerplate", () => {
    const t = makeTranslator(zhCN as unknown as Record<string, unknown>);
    const proxyAuth = formatStructuredError(t, {
      code: "proxy_auth_failed",
      summary: "出站代理 HK-Res-01（proxy-hk）认证失败",
      detail: "socks5://alice:super-secret@203.0.113.9:1080: username/password authentication failed",
      proxyName: "HK-Res-01",
      proxyId: "proxy-hk",
    });
    expect(proxyAuth.badge).toBe("代理认证失败");
    expect(proxyAuth.title).toContain("HK-Res-01");
    expect(proxyAuth.suggestion).toContain("代理管理");
    expect(proxyAuth.detail).toContain("socks5://***@203.0.113.9:1080");
    expect(proxyAuth.detail).not.toContain("super-secret");
    expect(proxyAuth.tooltip).toContain("排查建议");

    const serverErr = formatStructuredError(t, {
      code: "upstream_server_error",
      statusCode: 502,
      summary: "upstream HTTP 502",
    });
    expect(serverErr.badge).toBe("上游异常 502");
    expect(serverErr.title).toContain("502");

    const legacyProbe = formatStructuredError(t, {
      code: "probe_failed",
      summary: "upstream status probe failed",
    });
    expect(legacyProbe.code).toBe("upstream_connection_failed");
    expect(legacyProbe.badge).toBe("上游连接失败");
    expect(legacyProbe.detail).toBeUndefined();
  });

  test("sanitizeClientErrorText strips credentials, tokens, cookies, and API keys", () => {
    const fakeSk = ["sk", "liveSecretToken1234567890"].join("-");
    const fakeJwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV"].join(
      ".",
    );
    const raw =
      `connect socks5://alice:MyPass!99@10.1.2.3:1080 failed; ` +
      `Authorization: Bearer ${fakeSk}; ` +
      `Proxy-Authorization: Basic dXNlcjpwYXNzMTIz; ` +
      `Cookie: sessionKey=secret-cookie-val; ` +
      `token=${fakeJwt}`;
    const cleaned = sanitizeClientErrorText(raw);
    expect(cleaned).toContain("socks5://***@10.1.2.3:1080");
    expect(cleaned).not.toContain("MyPass!99");
    expect(cleaned).not.toContain("alice:");
    expect(cleaned).not.toContain("liveSecretToken1234567890");
    expect(cleaned).not.toContain("dXNlcjpwYXNzMTIz");
    expect(cleaned).not.toContain("secret-cookie-val");
    expect(cleaned).not.toContain("SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV");
  });
});

describe("diagnoseUrl", () => {
  test("diagnoses exact failure reason instead of generic bad url", () => {
    expect(diagnoseUrl("", { allowEmpty: false })?.key).toBe("empty");
    expect(diagnoseUrl("https://example.com\u0007/v1")?.key).toBe("url_control_chars");
    expect(diagnoseUrl("https://bad host.example.com/v1")?.key).toBe("url_whitespace");
    expect(diagnoseUrl("example.com/v1")?.key).toBe("url_missing_scheme");
    expect(diagnoseUrl("ftp://proxy.example.com:21", { protocols: ["http", "https", "socks5", "socks5h"] })?.key).toBe(
      "url_protocol",
    );
    expect(diagnoseUrl("https://")?.key).toBe("url_missing_host");
    expect(diagnoseUrl("https://256.0.0.1/v1")?.key).toBe("url_invalid_host");
    expect(diagnoseUrl("socks5://127.0.0.1:99999", { protocols: ["http", "https", "socks5", "socks5h"] })?.key).toBe(
      "url_invalid_port",
    );
    expect(diagnoseUrl("socks5h://user:pass@proxy.example.com:1080", { protocols: ["http", "https", "socks5", "socks5h"] })).toBeNull();
    expect(isValidUrlHostname("api.openai.com")).toBe(true);
    expect(isValidUrlHostname("[2001:db8::1]")).toBe(true);
    expect(isValidUrlHostname("999.1.2.3")).toBe(false);
  });
});
