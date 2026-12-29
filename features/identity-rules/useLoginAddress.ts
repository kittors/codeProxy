import { useHref } from "react-router-dom";

/** 管理面板的登录地址，交账号给别人时一起给出去。跟着当前部署走：/manage 路径或哈希路由都对。 */
export function useLoginAddress(): string {
  return new URL(useHref("/login"), window.location.href).href;
}
