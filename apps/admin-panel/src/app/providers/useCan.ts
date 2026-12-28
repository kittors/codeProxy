import { useOptionalAuth } from "./AuthProvider";

/**
 * 当前登录的人有没有某个权限，用来决定要不要给出会被后端拒绝的操作。
 * 不在登录态里渲染（组件单测、旧管理密钥）时一律放行，真正的把关在后端。
 */
export function useCan(): (permission: string) => boolean {
  const auth = useOptionalAuth();
  return (permission) => auth?.can(permission) ?? true;
}

/**
 * 后端是不是已经按第 2 版权限目录工作（凭据导出、Key 明文、收款各是单独的权限，读接口给没有权限的人打码）。
 * 跟着这一版一起加的接口也看它：面板会自动更新到旧后端上，那里还没有这些接口。
 */
export function useSplitPermissions(): boolean {
  return (useOptionalAuth()?.state?.principal?.permission_version ?? 1) >= 2;
}
