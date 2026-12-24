import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EmptyState, buttonClassName } from "@code-proxy/ui";

/**
 * 无权访问。复用统一空状态（lock 场景插画）：不用红色，因为这不是出错，只是这个账号没有这项权限。
 */
export function ForbiddenPage() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto flex max-w-xl items-start justify-center pt-24 text-center">
      <EmptyState
        scene="lock"
        title={t("forbidden.title")}
        description={t("forbidden.description")}
        action={
          <Link to="/dashboard" className={buttonClassName({ variant: "primary" })}>
            {t("forbidden.back_to_dashboard")}
          </Link>
        }
      />
    </div>
  );
}
