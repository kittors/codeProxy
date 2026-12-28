import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button, EmptyState, buttonClassName } from "@code-proxy/ui";

export interface ForbiddenPageProps {
  /** 这个人一个角色都没有：去哪儿都是这一页，只能告诉他找谁。 */
  noRole?: boolean;
  /** 他能打开的第一个页面；没有就不给按钮。 */
  target?: { to: string; label: string } | null;
}

/**
 * 无权访问。复用统一空状态（lock 场景插画）：不用红色，因为这不是出错，只是这个账号没有这项权限。
 */
export function ForbiddenPage({ noRole = false, target = null }: ForbiddenPageProps) {
  const { t } = useTranslation();

  if (noRole) {
    return (
      <EmptyState
        fill
        heading
        scene="lock"
        title={t("forbidden.no_role_title")}
        description={t("forbidden.no_role_description")}
        action={
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {t("forbidden.no_role_retry")}
          </Button>
        }
      />
    );
  }

  return (
    <EmptyState
      fill
      heading
      scene="lock"
      title={t("forbidden.title")}
      description={t("forbidden.description")}
      action={
        target ? (
          <Link to={target.to} className={buttonClassName({ variant: "primary" })}>
            {target.label}
          </Link>
        ) : null
      }
    />
  );
}
