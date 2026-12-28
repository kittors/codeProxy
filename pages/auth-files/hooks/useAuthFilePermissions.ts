import { useCan } from "@app/providers/useCan";

/**
 * 账号页上各个操作归哪个权限，和后端的路由权限一一对应。
 * 没有权限的操作不显示：点下去只会换来一句「没有权限」。
 */
export function useAuthFilePermissions() {
  const can = useCan();
  const canWrite = can("auth_files.write");
  const canExport = can("auth_files.export");
  return {
    /** 启停、删除、标签、预热、重置额度、现场探测额度、改字段。 */
    canWrite,
    /** 下载凭据文件。 */
    canExport,
    /** 批量条里一个操作都没有的人，不给勾选框。 */
    canSelect: canWrite || canExport,
    /** 登录添加、重新授权、按服务商排除模型和模型别名。 */
    canUseOAuth: can("auth_files.oauth"),
    canWriteModels: can("models.write"),
  };
}
