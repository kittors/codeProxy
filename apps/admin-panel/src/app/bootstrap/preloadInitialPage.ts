import { peekPersistedAuthSnapshot } from "@code-proxy/api-client";
import { pageRoutes, preloadPageRoute } from "@pages/registry";
import { matchPageRoute } from "@pages/routeResolution";

/**
 * 首屏页面的代码和「恢复登录态」同时开始，不排在它后面。
 *
 * 以前要等 /auth/me 回来、路由放行后才去下页面代码，两次往返串着走；慢链路上一次往返就要
 * 0.3 到 5 秒。这里只是提前下载，去哪一页仍由路由守卫决定，猜错了最多多下一个分包。
 */
export function preloadInitialPage(pathname: string): void {
  const signedIn = Boolean(peekPersistedAuthSnapshot()?.managementKey);
  const route = matchPageRoute(pathname, pageRoutes);
  const isPublicPage = route?.auth === false && route.path !== "/login";
  let target = pathname;
  if (!isPublicPage) {
    if (!signedIn) target = "/login";
    else if (route?.path === "/login") target = "/dashboard";
  }
  // 失败由页面真正渲染时处理（硬刷新恢复 / 错误边界）。
  preloadPageRoute(target).catch(() => undefined);
}
