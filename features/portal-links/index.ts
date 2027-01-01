/**
 * 发给用户的几个地址：门户（用户名登录）、某个租户的门户（还能注册）和 Key 查询（贴 Key，不用登录）。
 * 面板由后端挂在 `/manage` 下，路由见 pages/api-key-lookup 与 pages/api-key-usage；
 * 旧地址 `apikey-lookup`、`apikey-usage` 会跳到这里，已经发出去的链接不会失效。
 */
export const PORTAL_PATH = "/portal";
export const KEY_USAGE_PATH = "/key";

/** 所有租户的用户都从这里登录，但这里没有注册：不知道该注册到谁家。 */
export const portalUrl = (): string => `${window.location.origin}/manage${PORTAL_PATH}`;
export const keyUsageUrl = (): string => `${window.location.origin}/manage${KEY_USAGE_PATH}`;

/**
 * 某个租户的门户，注册到哪一家只看这个地址。开放注册时登录框下面会有注册入口；再带上邀请码，
 * 打开就是注册，码已经填好。
 */
export const tenantPortalUrl = (slug: string, invite = ""): string =>
  `${portalUrl()}?${new URLSearchParams(invite ? { tenant: slug, invite } : { tenant: slug }).toString()}`;

/**
 * 在门户和 Key 查询之间来回走时，把租户和邀请码带上，回来还能接着注册。只带这两样：Key 查询的地址里
 * 可能有 Key 明文，页面抹掉了地址栏，路由里记着的那份还在。
 */
export function keepTenant(path: string, search: string): string {
  const from = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const name of from.get("tenant") ? ["tenant", "invite"] : []) {
    const value = from.get(name);
    if (value) kept.set(name, value);
  }
  const query = kept.toString();
  return query ? `${path}?${query}` : path;
}
