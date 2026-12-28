import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { PermissionIdentity } from "@code-proxy/api-client";

export interface PermissionText {
  label: (permission: PermissionIdentity) => string;
  resource: (resource: string) => string;
  /** 给出去会有什么后果；没有特别要提醒的返回空串。 */
  risk: (permission: PermissionIdentity) => string;
}

/** 中文「动作 + 资源」直接拼接，资源以英文开头时补一个空格：查看 AI 账号。 */
const spaced = (text: string) => text.replace(/([\u4e00-\u9fff])([A-Za-z])/g, "$1 $2");

/** i18next 用点号分层，权限码里的点换成下划线再当键。 */
const keyOf = (permission: PermissionIdentity) => permission.code.replaceAll(".", "_");

export function usePermissionText(): PermissionText {
  const { t } = useTranslation();
  return useMemo(() => {
    const resource = (name: string) =>
      t(`identity_admin.permission_resources.${name}`, { defaultValue: name });
    return {
      resource,
      label: (permission) =>
        t(`identity_admin.permission_names.${keyOf(permission)}`, {
          defaultValue: spaced(
            t("identity_admin.permission_label", {
              action: t(`identity_admin.permission_actions.${permission.action}`, {
                defaultValue: permission.action,
              }),
              resource: resource(permission.resource),
            }),
          ),
        }),
      risk: (permission) =>
        t(`identity_admin.permission_risks.${keyOf(permission)}`, { defaultValue: "" }),
    };
  }, [t]);
}
