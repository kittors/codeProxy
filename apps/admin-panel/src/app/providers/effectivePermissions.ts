import type { ManagementPrincipal } from "@code-proxy/api-client";

/**
 * 权限目录第 2 版新拆出来的权限，以及旧后端上同一批接口实际要的那一个。
 *
 * 面板跟着最新 release 自动更新，后端可能还是旧版：旧后端不认识这些新权限，也就不会下发，
 * 面板如果只看新权限，会把原来能用的按钮和页面藏掉。所以旧后端上按它自己的规则换算，
 * 页面里统一只写新权限。
 */
const SPLIT_FROM: Record<string, string> = {
  "auth_files.export": "auth_files.read",
  "api_keys.reveal": "api_keys.read",
  "billing.read": "tenant_settings.read",
  "billing.write": "tenant_settings.write",
};

/** 会话里真正生效的权限；`permission_version` 小于 2 的旧后端补上拆分前就有的能力。 */
export function effectivePermissions(principal: ManagementPrincipal): Set<string> {
  const permissions = new Set(principal.permissions);
  if ((principal.permission_version ?? 1) >= 2) return permissions;
  for (const [split, from] of Object.entries(SPLIT_FROM)) {
    if (permissions.has(from)) permissions.add(split);
  }
  return permissions;
}
