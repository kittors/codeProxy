export type UrlDiagnosticReason =
  | "empty"
  | "url_control_chars"
  | "url_whitespace"
  | "url_missing_scheme"
  | "url_protocol"
  | "url_missing_host"
  | "url_invalid_host"
  | "url_invalid_port"
  | "url";

export interface UrlDiagnosticIssue {
  key: UrlDiagnosticReason;
  params?: Record<string, string | number>;
}

export interface DiagnoseUrlOptions {
  protocols?: readonly string[];
  allowEmpty?: boolean;
}

const DEFAULT_HTTP_PROTOCOLS = ["http", "https"] as const;

const isValidHostLabel = (label: string): boolean =>
  label.length >= 1 &&
  label.length <= 63 &&
  /^[a-z0-9]([a-z0-9-_]{0,61}[a-z0-9])?$/i.test(label);

export function isValidUrlHostname(rawHost: string): boolean {
  const host = rawHost.trim();
  if (!host || host.length > 253) return false;
  const ipv6 = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (ipv6.includes(":")) {
    return /^[0-9a-f:.]+$/i.test(ipv6) && ipv6.split(":").length <= 8;
  }
  if (/^\d+(\.\d+){3}$/.test(host)) {
    return host.split(".").every((part) => Number(part) <= 255 && String(Number(part)) === part);
  }
  const trimmed = host.endsWith(".") ? host.slice(0, -1) : host;
  if (!trimmed || trimmed.startsWith(".") || trimmed.includes("..")) return false;
  return trimmed.split(".").every(isValidHostLabel);
}

const isValidPortValue = (rawPort: string): boolean => {
  if (!/^\d{1,5}$/.test(rawPort)) return false;
  const parsed = Number(rawPort);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535;
};

const inspectAuthorityPort = (afterScheme: string): { badPort: boolean; port?: string } => {
  const cut = afterScheme.search(/[/?#]/);
  let authority = cut >= 0 ? afterScheme.slice(0, cut) : afterScheme;
  const atIndex = authority.lastIndexOf("@");
  if (atIndex >= 0) {
    authority = authority.slice(atIndex + 1);
  }
  if (authority.startsWith("[")) {
    const end = authority.indexOf("]");
    if (end < 0) return { badPort: false };
    const rest = authority.slice(end + 1);
    if (!rest) return { badPort: false };
    if (rest.startsWith(":")) {
      const port = rest.slice(1);
      return isValidPortValue(port) ? { badPort: false } : { badPort: true, port };
    }
    return { badPort: false };
  }
  const colonCount = (authority.match(/:/g) ?? []).length;
  if (colonCount !== 1) return { badPort: false };
  const port = authority.slice(authority.indexOf(":") + 1);
  return isValidPortValue(port) ? { badPort: false } : { badPort: true, port };
};

/**
 * 精确诊断 URL 格式问题，彻底替代笼统的 "bad url" / "invalid url" 提示：
 * 区分空值、控制字符、非法空格、缺少协议、协议不支持、缺少主机、主机名非法、端口非法（1–65535）及语法错误。
 */
export function diagnoseUrl(
  raw: string,
  options: DiagnoseUrlOptions = {},
): UrlDiagnosticIssue | null {
  const protocols = (options.protocols?.length ? options.protocols : DEFAULT_HTTP_PROTOCOLS).map(
    (item) => item.trim().toLowerCase(),
  );
  const protocolDisplay = protocols.join(" / ");
  const schemeExamples = protocols.map((scheme) => `${scheme}://`).join(" / ");

  const trimmed = raw.trim();
  if (!trimmed) {
    return options.allowEmpty === false ? { key: "empty" } : null;
  }

  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return { key: "url_control_chars" };
    }
  }
  if (/\s/.test(trimmed)) {
    return { key: "url_whitespace" };
  }

  const schemeSep = trimmed.indexOf("://");
  if (schemeSep < 0) {
    return {
      key: "url_missing_scheme",
      params: { protocols: schemeExamples },
    };
  }

  const rawScheme = trimmed.slice(0, schemeSep).toLowerCase();
  if (!rawScheme) {
    return {
      key: "url_missing_scheme",
      params: { protocols: schemeExamples },
    };
  }
  if (!protocols.includes(rawScheme)) {
    return {
      key: "url_protocol",
      params: { scheme: `${rawScheme}://`, protocols: protocolDisplay },
    };
  }

  const afterScheme = trimmed.slice(schemeSep + 3);
  const authorityCut = afterScheme.search(/[/?#]/);
  const rawAuthority = authorityCut >= 0 ? afterScheme.slice(0, authorityCut) : afterScheme;
  const hostAndPort = rawAuthority.includes("@")
    ? rawAuthority.slice(rawAuthority.lastIndexOf("@") + 1)
    : rawAuthority;
  if (!hostAndPort || hostAndPort.startsWith(":")) {
    return { key: "url_missing_host" };
  }
  const portCheck = inspectAuthorityPort(afterScheme);
  if (portCheck.badPort) {
    return {
      key: "url_invalid_port",
      ...(portCheck.port ? { params: { port: portCheck.port } } : {}),
    };
  }
  const rawHost = hostAndPort.startsWith("[")
    ? hostAndPort.slice(0, hostAndPort.indexOf("]") + 1)
    : hostAndPort.split(":")[0] ?? "";
  if (rawHost && !isValidUrlHostname(rawHost)) {
    return { key: "url_invalid_host", params: { host: rawHost } };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { key: "url" };
  }

  const hostname = parsed.hostname.trim();
  if (!hostname) {
    return { key: "url_missing_host" };
  }
  if (!isValidUrlHostname(hostname)) {
    return { key: "url_invalid_host", params: { host: hostname } };
  }
  if (parsed.port && !isValidPortValue(parsed.port)) {
    return { key: "url_invalid_port", params: { port: parsed.port } };
  }

  return null;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|avif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;

function stripWhatwgUrlControls(raw: string): string {
  let start = 0;
  let end = raw.length;
  while (start < end && raw.charCodeAt(start) <= 0x20) start += 1;
  while (end > start && raw.charCodeAt(end - 1) <= 0x20) end -= 1;
  let out = "";
  for (let i = start; i < end; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 0x09 || code === 0x0a || code === 0x0d) continue;
    out += raw[i];
  }
  return out;
}

/**
 * 清洗并校验用于 `<a href>` / 媒体 src 的外部 URL，阻断 `javascript:` / `vbscript:` / `data:text/html` / `data:image/svg+xml` 注入。
 * 先按 WHATWG URL 规范剥离首尾控制字符与中间 CR/LF/TAB，确保判断值与浏览器解析值一致。
 */
export function safeExternalHref(
  raw: string | null | undefined,
  options: { allowDataImage?: boolean } = {},
): string | null {
  if (typeof raw !== "string") return null;
  const normalized = stripWhatwgUrlControls(raw);
  if (!normalized) return null;
  if (options.allowDataImage && SAFE_DATA_IMAGE_RE.test(normalized)) {
    return normalized;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}
