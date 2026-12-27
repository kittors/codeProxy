import type { EndUser, SavedPortalAccount } from "@code-proxy/api-client";

/** 「切换账号」里的名单：当前账号排第一，没存进本地账号簿（没勾记住）的也补上。 */
export function switchableAccounts(
  current: EndUser | null,
  saved: SavedPortalAccount[],
): SavedPortalAccount[] {
  if (!current) return saved;
  const entry = saved.find((row) => row.user.id === current.id) ?? {
    accountKey: `current:${current.id}`,
    apiBase: "",
    accessToken: "",
    refreshToken: "",
    remember: true,
    expiresAt: 0,
    lastUsedAt: Date.now(),
    user: {
      id: current.id,
      username: current.username,
      display_name: current.display_name || current.username,
    },
  };
  return [entry, ...saved.filter((row) => row.user.id !== current.id)];
}
