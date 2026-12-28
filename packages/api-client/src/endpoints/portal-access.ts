import { apiClient } from "../client/client";

/** 门户里能按权限模板开关的部分（后端 internal/portalaccess）。 */
export type PortalFeature =
  | "quota-resets"
  | "reset-periods"
  | "service-status"
  | "manage-keys"
  | "privacy-masking"
  | "billing";

export interface PortalFeatureAccess {
  /** 后端比面板新时可能有这里没列出的功能。 */
  id: PortalFeature | (string & {});
  /** 没有单独设置的用户按这个。 */
  default: boolean;
  /** 租户还没在别处启用它（例如没公开服务状态），打开了也看不到东西。 */
  ready: boolean;
  /** 和默认不同的模板。 */
  exceptions: Record<string, boolean>;
}

export interface PortalAccess {
  features: PortalFeatureAccess[];
  profiles: { id: string; name: string; accounts: number }[];
  /** 没绑模板的门户账号数，它们一律按默认。 */
  unbound_accounts: number;
}

/** 只写改了的部分；模板那一项写 null 是去掉例外、改回跟随默认。 */
export interface PortalAccessChange {
  default?: Record<string, boolean>;
  profiles?: Record<string, Record<string, boolean | null>>;
}

export const portalAccessApi = {
  get: () => apiClient.get<PortalAccess>("/portal-access"),
  update: (change: PortalAccessChange) => apiClient.put<PortalAccess>("/portal-access", change),
};
