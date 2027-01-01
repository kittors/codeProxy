/** 只拦明显不是邮箱的；能不能收到信，发一封就知道。规则比后端（internal/signup/email.go）宽，不会拦错。 */
export function looksLikeEmail(raw: string): boolean {
  const value = raw.trim();
  return value.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(value);
}

export const emailDomain = (raw: string): string => raw.trim().toLowerCase().split("@").pop() ?? "";

/** 常用邮箱，按出现的多少排；只收名字够长的，短域名差一个字母就是另一家真实存在的。 */
const COMMON = ["gmail.com", "outlook.com", "hotmail.com", "foxmail.com", "icloud.com", "yahoo.com", "proton.me", "yandex.ru"];

/** 和上面只差一个字母、但确实有人在用的域名。 */
const REAL = new Set(["mail.com", "email.com", "ymail.com", "gmx.com", "aol.com", "yahoo.co", "cloud.com", "proton.ch"]);

/** 敲错的后缀。 */
const SUFFIXES: Record<string, string> = {
  con: "com",
  cmo: "com",
  ocm: "com",
  vom: "com",
  xom: "com",
  comm: "com",
};

/** 是不是只差一步：多一个、少一个、错一个字母，或相邻两个换了位置。 */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  const left = a.slice(start, a.length - end);
  const right = b.slice(start, b.length - end);
  if (left.length <= 1 && right.length <= 1) return true;
  return left.length === 2 && right.length === 2 && left[0] === right[1] && left[1] === right[0];
}

/** 域名像是敲错了就给出改好的整个地址，否则空串。 */
export function suggestEmail(raw: string): string {
  const value = raw.trim();
  if (!looksLikeEmail(value)) return "";
  const at = value.lastIndexOf("@");
  const domain = value.slice(at + 1).toLowerCase();
  if (COMMON.includes(domain) || REAL.has(domain)) return "";
  const dot = domain.lastIndexOf(".");
  const suffix = SUFFIXES[domain.slice(dot + 1)];
  const fixed = suffix ? `${domain.slice(0, dot)}.${suffix}` : domain;
  const known = COMMON.includes(fixed) ? fixed : COMMON.find((item) => oneSlip(fixed, item));
  const next = known ?? fixed;
  return next === domain ? "" : `${value.slice(0, at)}@${next}`;
}
