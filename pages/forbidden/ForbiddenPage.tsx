import { Link } from "react-router-dom";
import { EmptyState, buttonClassName } from "@code-proxy/ui";

/**
 * 无权访问。复用统一空状态（lock 场景插画）：不用红色，因为这不是出错，只是这个账号没有这项权限。
 */
export function ForbiddenPage() {
  return (
    <div className="mx-auto flex h-full min-h-[480px] max-w-xl items-center justify-center text-center">
      <EmptyState
        scene="lock"
        title="Access denied"
        description="Your account does not have permission to open this page."
        action={
          <Link to="/dashboard" className={buttonClassName({ variant: "primary" })}>
            Back to dashboard
          </Link>
        }
      />
    </div>
  );
}
