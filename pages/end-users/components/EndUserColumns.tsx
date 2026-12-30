import {
  BarChart3,
  History,
  Key,
  KeyRound,
  LayoutGrid,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Trash2,
  Unlock,
  Wallet,
} from "@code-proxy/ui/icons";
import {
  effectiveQuotaLimits,
  pricingOver,
  type AccessFreeze,
  type ApiKeyPermissionProfile,
  type EndUser,
} from "@code-proxy/api-client";
import {
  Avatar,
  GRID_WIDTH,
  HUE_GLYPH,
  HUE_SOFT,
  HoverTooltip,
  gridRowActionsColumn,
  GridRowActions,
  GridTwoLineCell,
  StatusTag,
  Tag,
  cn,
  type DataGridColumn,
} from "@code-proxy/ui";
import { formatInteger, maskSensitiveIdentity } from "@code-proxy/domain";
import { AccessFreezeChips } from "@features/access-freeze";
import {
  PolicyBadges,
  QuotaUsageCell,
  RateTag,
  WithAddQuota,
  formatQuotaAmount,
  formatUsdAmount,
  type QuotaColumnSizing,
} from "@features/access-policy";
import { hasResettableQuota } from "../endUserForm";

type Translate = (key: string, options?: Record<string, unknown>) => string;

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** 「3 天前」「2 小时前」：最近登录看的是新旧，不是精确到秒的时刻（悬停显示完整时间）。 */
const formatRelativeTime = (iso: string, locale: string): string => {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "-";
  const seconds = Math.round((time - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  }
  return formatter.format(0, "minute");
};

function ExpiryTag({ expiresAt, t }: { expiresAt?: string | null; t: Translate }) {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime();
  if (Number.isNaN(ms)) return null;
  const diff = ms - Date.now();
  const expired = diff <= 0;
  const soon = !expired && diff <= 3 * 24 * 3600 * 1000;
  const days = Math.max(1, Math.ceil(diff / (24 * 3600 * 1000)));
  return (
    <HoverTooltip content={new Date(ms).toLocaleString()}>
      <StatusTag
        tone={expired ? "bad" : soon ? "warn" : "neutral"}
        dot={expired || soon}
        className="shrink-0 tabular-nums"
      >
        {expired
          ? t("billing.expiry_expired")
          : t("billing.expiry_remaining_days", { days })}
      </StatusTag>
    </HoverTooltip>
  );
}

function AccountCell({ row, masked, t }: { row: EndUser; masked: boolean; t: Translate }) {
  const displayName = masked ? maskSensitiveIdentity(row.display_name) : row.display_name;
  const username = masked ? maskSensitiveIdentity(row.username) : row.username;
  const avatarSeed = masked ? "masked-account" : (row.display_name || row.username || row.id);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="inline-flex shrink-0">
        <Avatar name={avatarSeed} size={32} decorative />
      </span>
      <GridTwoLineCell
        primary={
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium text-sn-label">{displayName}</span>
            <StatusTag tone="neutral" dot={false} className="shrink-0 tabular-nums">
              {t("access_policy.key_count", { count: row.api_key_count ?? 0 })}
            </StatusTag>
          </span>
        }
        secondary={
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-xs text-sn-label3">{username}</span>
            <ExpiryTag expiresAt={row.expires_at} t={t} />
          </span>
        }
      />
    </div>
  );
}

function SourceCell({
  row,
  profileById,
  t,
}: {
  row: EndUser;
  profileById: ReadonlyMap<string, ApiKeyPermissionProfile>;
  t: Translate;
}) {
  const id = row["permission-profile-id"]?.trim() ?? "";
  if (!id) {
    return (
      <Tag className="max-w-full">
        <SlidersHorizontal size={12} aria-hidden="true" className={cn("shrink-0 text-sn-label3", HUE_GLYPH.indigo)} />
        <span className="truncate">{t("access_policy.source_custom_short")}</span>
      </Tag>
    );
  }
  const profile = profileById.get(id);
  if (!profile) {
    return (
      <HoverTooltip content={id}>
        <Tag tone="warn" className="max-w-full">
          <ShieldAlert size={12} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{t("access_policy.profile_missing")}</span>
        </Tag>
      </HoverTooltip>
    );
  }
  return (
    <Tag className={cn("max-w-full", HUE_SOFT.violet)} title={profile.name}>
      <ShieldCheck size={12} aria-hidden="true" className={cn("shrink-0 text-sn-label3", HUE_GLYPH.violet)} />
      <span className="truncate">{profile.name}</span>
    </Tag>
  );
}

/**
 * 今日与累计消费，写的是真实花费。按倍率计费时从额度里扣的是另一个数（额度列用的就是它），悬停说明，
 * 免得两列对不上。
 */
function SpendCell({ row, t }: { row: EndUser; t: Translate }) {
  const real = row["real-spending"];
  const cell = (
    <GridTwoLineCell
      primary={
        <span className="text-xs text-sn-label2">
          <span className="mr-1 text-sn-label3">{t("access_policy.spend_today")}</span>
          {formatUsdAmount(real?.day ?? row["daily-spending-used"])}
        </span>
      }
      secondary={
        <span className="text-xs text-sn-label2">
          <span className="mr-1 text-sn-label3">{t("access_policy.spend_lifetime")}</span>
          {formatUsdAmount(real?.lifetime ?? row["lifetime-spending-used"])}
        </span>
      }
    />
  );
  if (!real) return cell;
  return (
    <HoverTooltip
      content={t("billing_rate.charged_tooltip", {
        day: formatUsdAmount(row["daily-spending-used"]),
        lifetime: formatUsdAmount(row["lifetime-spending-used"]),
      })}
    >
      {cell}
    </HoverTooltip>
  );
}

function RateCell({ row, t }: { row: EndUser; t: Translate }) {
  const parts = [
    row["concurrency-limit"] ? t("access_policy.rate_short.concurrency", { value: row["concurrency-limit"] }) : null,
    row["rpm-limit"] ? t("access_policy.rate_short.rpm", { value: formatInteger(row["rpm-limit"]) }) : null,
    row["tpm-limit"]
      ? t("access_policy.rate_short.tpm", { value: formatQuotaAmount("tokens", row["tpm-limit"], { compact: true }) })
      : null,
  ].filter(Boolean);
  if (parts.length === 0) {
    return (
      <span className="inline-flex h-5 items-center text-xs leading-4 text-sn-label-off">
        {t("access_policy.unlimited_short")}
      </span>
    );
  }
  return (
    <div className="flex flex-wrap gap-1">
      {parts.map((part) => (
        <Tag key={part} className="px-1.5 text-2xs">
          {part}
        </Tag>
      ))}
    </div>
  );
}

export interface EndUserColumnsParams {
  t: Translate;
  /** 相对时间（「3 天前」）用的语言。 */
  locale: string;
  can: (permission: string) => boolean;
  canWrite: boolean;
  busy: boolean;
  masked: boolean;
  profileById: ReadonlyMap<string, ApiKeyPermissionProfile>;
  /** 当前页预计算好的额度文字宽度与双列门槛，同一页所有行保持对齐。 */
  quotaColumnSizing?: QuotaColumnSizing;
  /** 传入时显示多选列（批量绑定模板）。 */
  /**
   * 门户账号 id → 它名下生效中的上游冻结（后端声明 access-freezes 能力时才传）。账号状态的「已冻结」
   * 是整个账号停用，和这里按上游的冻结是两回事：前者在状态徽章上，后者是下面一枚枚「Codex 已冻结」。
   */
  accessFreezes?: ReadonlyMap<string, readonly AccessFreeze[]>;
  /** 打开某个账号的上游冻结详情；不传时没有这个入口。 */
  onViewAccessFreezes?: (user: EndUser) => void;
  onConfigureBilling?: (user: EndUser) => void;
  /** 看这个用户在门户里能用哪些功能、由谁决定；旧后端没有这个接口时不传。 */
  onViewPortalAccess?: (user: EndUser) => void;
  onViewUsage: (user: EndUser) => void;
  onManageKeys: (user: EndUser) => void;
  onEdit: (user: EndUser) => void;
  onToggleFrozen: (user: EndUser) => void;
  /** 再给一些总额度；旧后端没有这个接口、或没有权限时不传。 */
  onAddQuota?: (user: EndUser) => void;
  onResetQuota: (user: EndUser) => void;
  onViewResetHistory: (user: EndUser) => void;
  onResetPassword: (user: EndUser) => void;
  onDelete: (user: EndUser) => void;
}

/**
 * 账号列表的列：账号 · 状态（含最近登录）· 额度来源 · 额度（只列配了的格子，按用量占比排序）·
 * 模型策略 · 消费 · 速率。以前每种限额各占一列，大多数格子写着「不限制」，表格宽到 1720px；
 * 现在一行读得出「它按什么模板、哪项快用完、模型有没有被单独限住」。
 */
export function getEndUserColumns({
  t,
  locale,
  can,
  canWrite,
  busy,
  masked,
  profileById,
  quotaColumnSizing,
  accessFreezes,
  onViewAccessFreezes,
  onConfigureBilling,
  onViewPortalAccess,
  onViewUsage,
  onManageKeys,
  onEdit,
  onToggleFrozen,
  onAddQuota,
  onResetQuota,
  onViewResetHistory,
  onResetPassword,
  onDelete,
}: EndUserColumnsParams): DataGridColumn<EndUser>[] {
  const columns: DataGridColumn<EndUser>[] = [];
  columns.push(
    {
      id: "account",
      skeleton: "avatar",
      header: t("end_users.username"),
      width: 174,
      minWidth: 148,
      maxWidth: 480,
      pin: "start",
      cell: (row) => <AccountCell row={row} masked={masked} t={t} />,
    },
    {
      id: "status",
      skeleton: "pill",
      header: t("end_users.status"),
      width: GRID_WIDTH.status,
      minWidth: 96,
      cell: (row) => {
        const active = row.status === "active";
        const upstreamFreezes = accessFreezes?.get(row.id) ?? [];
        const statusTag = (
          <StatusTag tone={active ? "ok" : "warn"}>
            {active ? t("end_users.status_active") : t("end_users.status_frozen")}
          </StatusTag>
        );
        const lastLogin = (
          <span
            className="block w-full min-w-0 truncate text-2xs text-sn-label3"
            title={row.last_login_at ? new Date(row.last_login_at).toLocaleString() : undefined}
          >
            {row.last_login_at
              ? t("access_policy.last_login_at", { time: formatRelativeTime(row.last_login_at, locale) })
              : t("access_policy.never_logged_in")}
          </span>
        );
        if (onViewAccessFreezes && upstreamFreezes.length > 0) {
          return (
            <div className="flex flex-col items-start">
              <span className="flex h-5 items-center leading-5">{statusTag}</span>
              <AccessFreezeChips freezes={upstreamFreezes} onOpen={() => onViewAccessFreezes(row)} className="justify-start" />
              <span className="flex h-4 items-center leading-4">{lastLogin}</span>
            </div>
          );
        }
        return <GridTwoLineCell primary={statusTag} secondary={lastLogin} />;
      },
    },
    {
      id: "source",
      header: t("access_policy.col_source"),
      width: 124,
      minWidth: 108,
      overflowTooltip: false,
      cell: (row) => (
        <div className="flex min-w-0 flex-col items-start gap-1">
          <SourceCell row={row} profileById={profileById} t={t} />
          <RateTag pricing={pricingOver(row.pricing, row["profile-pricing"])} />
        </div>
      ),
    },
    {
      id: "quota",
      skeleton: "two-line",
      header: t("access_policy.col_quota"),
      // 按当前页最长额度文字动态定宽（上限 144px），在 1280px 与 1470px 下留足进度条宽度且不横滚。
      width: 280,
      minWidth: 196,
      grow: 2,
      overflowTooltip: false,
      cell: (row) => (
        <WithAddQuota onAdd={onAddQuota ? () => onAddQuota(row) : undefined}>
          <QuotaUsageCell
            limits={effectiveQuotaLimits(row)}
            usage={row["quota-usage"]?.total}
            inFlight={row["quota-usage"]?.["in-flight"]}
            adaptiveColumns
            columnSizing={quotaColumnSizing}
            className="w-full"
          />
        </WithAddQuota>
      ),
    },
    {
      id: "models",
      header: t("access_policy.col_model_policy"),
      width: 84,
      minWidth: 72,
      overflowTooltip: false,
      cell: (row) => (
        <div className="flex min-w-0 items-center">
          <PolicyBadges rules={row["model-rules"]} routes={row["model-routes"]} usage={row["quota-usage"]} />
        </div>
      ),
    },
    {
      id: "spend",
      skeleton: "two-line",
      header: t("access_policy.col_spend"),
      width: 136,
      minWidth: 120,
      className: "whitespace-nowrap tabular-nums",
      cell: (row) => <SpendCell row={row} t={t} />,
    },
    {
      id: "rate",
      skeleton: "pill",
      header: t("access_policy.col_rate"),
      width: 96,
      minWidth: 48,
      cell: (row) => (
        <div className="flex min-w-0 items-center">
          <RateCell row={row} t={t} />
        </div>
      ),
    },
    {
      id: "actions",
      header: t("common.action"),
      ...gridRowActionsColumn(4),
      cell: (row) => {
        const resettable = hasResettableQuota(row);
        const resets = row["daily-spending-reset-count"] ?? 0;
        const upstreamFreezeCount = accessFreezes?.get(row.id)?.length ?? 0;
        return (
          <GridRowActions
            moreLabel={t("common.more_actions")}
            actions={[
              {
                key: "usage",
                label: t("end_users.view_usage"),
                icon: <BarChart3 className="h-4 w-4" />,
                onClick: () => onViewUsage(row),
              },
              {
                key: "keys",
                label: t("end_users.manage_keys"),
                icon: <Key className="h-4 w-4" />,
                visible: can("api_keys.read"),
                onClick: () => onManageKeys(row),
              },
              {
                key: "edit",
                label: t("end_users.edit"),
                icon: <Pencil className="h-4 w-4" />,
                visible: canWrite,
                onClick: () => onEdit(row),
              },
              {
                key: "add-quota",
                label: t("quota_grant.action"),
                icon: <Plus className="h-4 w-4" />,
                visible: Boolean(onAddQuota),
                onClick: () => onAddQuota?.(row),
              },
              {
                key: "status",
                label: row.status === "active" ? t("end_users.freeze") : t("end_users.activate"),
                icon:
                  row.status === "active" ? <Snowflake className="h-4 w-4" /> : <Unlock className="h-4 w-4" />,
                visible: canWrite,
                disabled: busy,
                onClick: () => onToggleFrozen(row),
              },
              {
                key: "reset-spending",
                label: resettable
                  ? t("end_users.reset_period_spending")
                  : t("end_users.reset_period_spending_disabled"),
                icon: <RotateCcw className="h-4 w-4" />,
                visible: canWrite,
                disabled: busy || !resettable,
                onClick: () => onResetQuota(row),
              },
              {
                key: "reset-history",
                label: t("access_policy.reset_history_count", { count: resets }),
                icon: <History className="h-4 w-4" />,
                unavailable: resets === 0,
                onClick: () => onViewResetHistory(row),
              },
              {
                key: "access-freezes",
                label:
                  upstreamFreezeCount > 0
                    ? t("access_freeze.row_action_active", { count: upstreamFreezeCount })
                    : t("access_freeze.row_action"),
                icon: <Lock className="h-4 w-4" />,
                visible: Boolean(onViewAccessFreezes),
                onClick: () => onViewAccessFreezes?.(row),
              },
              {
                key: "billing",
                label: t("billing_admin.configure_billing"),
                icon: <Wallet className="h-4 w-4" />,
                visible: Boolean(onConfigureBilling),
                onClick: () => onConfigureBilling?.(row),
              },
              {
                key: "portal-access",
                label: t("end_users.portal_access_action"),
                icon: <LayoutGrid className="h-4 w-4" />,
                visible: Boolean(onViewPortalAccess),
                onClick: () => onViewPortalAccess?.(row),
              },
              {
                key: "reset-password",
                label: t("end_users.reset_password"),
                icon: <KeyRound className="h-4 w-4" />,
                visible: canWrite,
                onClick: () => onResetPassword(row),
              },
              {
                key: "delete",
                label: t("common.delete"),
                icon: <Trash2 className="h-4 w-4" />,
                visible: canWrite,
                destructive: true,
                onClick: () => onDelete(row),
              },
            ]}
          />
        );
      },
    },
  );
  return columns;
}
