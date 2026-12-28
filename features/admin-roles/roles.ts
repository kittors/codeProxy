import type { RoleIdentity } from "@code-proxy/api-client";

export const SUPER_ADMIN_ROLE = "platform_super_admin";
export const TENANT_ADMIN_ROLE = "tenant_admin";
/** 后端建库时自带的管理员账号（identity.SystemUserID）：谁都不能改它的角色、停用或删除它。 */
export const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000003";

/** 系统自带角色的固定顺序：从权限最大到最小，自己建的排在后面。 */
export const BUILTIN_ROLE_CODES = [
  SUPER_ADMIN_ROLE,
  TENANT_ADMIN_ROLE,
  "tenant_operator",
  "tenant_channels",
  "tenant_finance",
  "tenant_viewer",
];

const rank = (role: RoleIdentity): number => {
  const index = role.system_protected ? BUILTIN_ROLE_CODES.indexOf(role.code) : -1;
  return index === -1 ? BUILTIN_ROLE_CODES.length : index;
};

export const sortRoles = (roles: readonly RoleIdentity[]): RoleIdentity[] =>
  [...roles].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
