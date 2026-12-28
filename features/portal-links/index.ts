/**
 * 发给用户的两个地址：门户（用户名登录）和 Key 查询（贴 Key，不用登录）。
 * 面板由后端挂在 `/manage` 下，路由见 pages/api-key-lookup 与 pages/api-key-usage；
 * 旧地址 `apikey-lookup`、`apikey-usage` 会跳到这里，已经发出去的链接不会失效。
 */
export const PORTAL_PATH = "/portal";
export const KEY_USAGE_PATH = "/key";

export const portalUrl = (): string => `${window.location.origin}/manage${PORTAL_PATH}`;
export const keyUsageUrl = (): string => `${window.location.origin}/manage${KEY_USAGE_PATH}`;
