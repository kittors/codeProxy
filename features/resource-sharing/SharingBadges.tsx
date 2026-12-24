import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Share2 } from "@code-proxy/ui/icons";
import type { ResourceSharing, TenantRef } from "@code-proxy/api-client";
import { HoverTooltip, Tag } from "@code-proxy/ui";
import { resolveTenantNames } from "./sharingTenants";

export type SharingBadgeTone = "info" | "warning";

/** 多行提示：一句说明 + 逐行列出租户。 */
export const tenantListTooltip = (lead: string, names: readonly string[]): string =>
  [lead, ...names.map((name) => `· ${name}`)].join("\n");

export function SharingNoticeBadge({
  label,
  tooltip,
  tone = "info",
  icon,
  onClick,
  ariaLabel,
  testId,
  className,
}: {
  label: ReactNode;
  tooltip: string;
  tone?: SharingBadgeTone;
  icon?: ReactNode;
  /** 有操作时渲染成按钮（例如「让它们改用共享版本」），否则是可聚焦的说明标签。 */
  onClick?: () => void;
  ariaLabel?: string;
  testId?: string;
  className?: string;
}) {
  const tagTone = tone === "warning" ? "warn" : "info";
  const classes = ["max-w-full [&_svg]:shrink-0", className].filter(Boolean).join(" ");
  const content = (
    <>
      {icon}
      <span className="min-w-0 truncate">{label}</span>
    </>
  );
  return (
    <HoverTooltip content={tooltip} className="max-w-full" placement="top">
      {onClick ? (
        <Tag
          tone={tagTone}
          className={classes}
          onClick={onClick}
          aria-label={ariaLabel}
          data-testid={testId}
        >
          {content}
        </Tag>
      ) : (
        // 可聚焦：键盘用户也要能读到悬停才出现的租户列表（HoverTooltip 在聚焦时同样展开）。
        <Tag
          tone={tagTone}
          tabIndex={0}
          className={`${classes} outline-none focus-visible:shadow-[0_0_0_3px_var(--sn-ring)]`}
          aria-label={ariaLabel}
          data-testid={testId}
        >
          {content}
        </Tag>
      )}
    </HoverTooltip>
  );
}

/** 共享状态：未共享不显示；「全部租户」或「N 个租户」，悬停列出租户名。 */
export function SharingStatusBadge({
  sharing,
  tenantNames,
  className,
}: {
  sharing: ResourceSharing | null;
  tenantNames?: ReadonlyMap<string, string>;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!sharing) return null;
  if (sharing.all) {
    return (
      <SharingNoticeBadge
        label={t("resource_sharing.badge_all")}
        tooltip={t("resource_sharing.badge_all_tooltip")}
        icon={<Share2 size={12} aria-hidden="true" />}
        testId="resource-sharing-badge"
        className={className}
      />
    );
  }
  const names = resolveTenantNames(sharing.tenantIds, tenantNames);
  return (
    <SharingNoticeBadge
      label={t("resource_sharing.badge_tenants", { count: names.length })}
      tooltip={tenantListTooltip(t("resource_sharing.badge_tenants_tooltip"), names)}
      icon={<Share2 size={12} aria-hidden="true" />}
      testId="resource-sharing-badge"
      className={className}
    />
  );
}

/** 点名一组租户的琥珀色提示（持有账号副本、仍用自有同 ID 代理……），悬停列出租户名。 */
export function TenantRefsBadge({
  tenants,
  label,
  lead,
  icon,
  onClick,
  ariaLabel,
  testId,
}: {
  tenants: readonly TenantRef[];
  label: ReactNode;
  lead: string;
  icon?: ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
  testId?: string;
}) {
  if (tenants.length === 0) return null;
  return (
    <SharingNoticeBadge
      tone="warning"
      label={label}
      tooltip={tenantListTooltip(
        lead,
        tenants.map((tenant) => tenant.name || tenant.id),
      )}
      icon={icon}
      onClick={onClick}
      ariaLabel={ariaLabel}
      testId={testId}
    />
  );
}
