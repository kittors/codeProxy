import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { RoleIdentity } from "@code-proxy/api-client";
import { SUPER_ADMIN_ROLE, TENANT_ADMIN_ROLE } from "./roles";

export interface RoleText {
  name: (role: RoleIdentity) => string;
  description: (role: RoleIdentity) => string;
}

/**
 * 角色的名称和一句话说明。系统自带角色的名字存在库里是英文，跟着界面语言走要按 code 翻译；
 * 自己建的角色原样显示——名字可能恰好和自带的一样，所以只认 `system_protected`。
 */
export function useRoleText(): RoleText {
  const { t } = useTranslation();
  return useMemo(() => {
    const builtin = (role: RoleIdentity, suffix: string, fallback: string) =>
      role.system_protected
        ? t(`identity_admin.builtin_roles.${role.code}${suffix}`, { defaultValue: fallback })
        : fallback;
    const isAdmin = (role: RoleIdentity) =>
      role.code === SUPER_ADMIN_ROLE || role.code === TENANT_ADMIN_ROLE;
    return {
      name: (role) => {
        if (role.code === SUPER_ADMIN_ROLE) return t("identity_admin.administrator_role");
        if (role.code === TENANT_ADMIN_ROLE) return t("identity_admin.tenant_administrator_role");
        return builtin(role, "", role.name);
      },
      description: (role) => builtin(role, isAdmin(role) ? "" : "_desc", role.description),
    };
  }, [t]);
}
