import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@app/providers/AuthProvider";
import { FullPageFallback } from "@/app/bootstrap/FullPageFallback";

export function ProtectedRoute() {
  const location = useLocation();
  const {
    state: { isAuthenticated, isRestoring, principal },
  } = useAuth();

  if (isRestoring) return <FullPageFallback />;

  if (!isAuthenticated) {
    // 登录页代码可能还没下载，跳转提交前先垫一层画面，不留空白。
    return (
      <>
        <Navigate to="/login" replace state={{ from: location }} />
        <FullPageFallback />
      </>
    );
  }

  if (principal?.user.must_change_password && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}
