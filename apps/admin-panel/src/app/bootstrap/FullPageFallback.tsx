import { PageLoader } from "@code-proxy/ui";
import { hasAppLoader } from "./dismissAppLoader";

/**
 * 整屏等待时的画面：恢复登录态、跳转登录页、页面代码还没到。
 *
 * HTML 里的首屏加载画面还在时什么都不画（它就盖在上面，再画一个会叠成两层）；它撤掉以后，
 * 比如刚登录完、刚退出时，由这里接着给画面，不能回退成空——空就是整屏白。
 */
export function FullPageFallback() {
  return hasAppLoader() ? null : <PageLoader />;
}
