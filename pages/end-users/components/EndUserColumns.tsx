import {
  BarChart3,
  History,
  Key,
  KeyRound,
  Lock,
  Pencil,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Trash2,
  Unlock,
  Wallet,
} from "@code-proxy/ui/icons";
import type { AccessFreeze, ApiKeyPermissionProfile, EndUser } from "@code-proxy/api-client";
import {
  Avatar,
  HUE_GLYPH,
  HUE_SOFT,
  HoverTooltip,
  GRID_ROW_ACTIONS_COLUMN,
  GridRowActions,
  GridTwoLineCell,
  StatusTag,
  cn,
  type DataGridColumn,
} from "@code-proxy/ui";
import { maskSensitiveIdentity } from "@code-proxy/domain";
import { AccessFreezeChips } from "@features/access-freeze";
import { PolicyBadges, QuotaUsageCell, formatQuotaAmount, formatUsdAmount } from "@features/access-policy";
import { hasResettableQuota } from "../endUserForm";

type Translate = (key: string, options?: Record<string, unknown>) => string;

// 表格直接放在页面上（外壳内容区 canvas），冻结列的底色跟着它走；用 surface 的话深色下是一条亮一档的竖条。
const CHIP = "inline-flex h-5 max-w-full items-center gap-1 rounded-full px-2 text-xs font-medium leading-4";
const NEUTRAL = "bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]";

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
      <span className={cn(CHIP, NEUTRAL)}>
        <SlidersHorizontal size={12} aria-hidden="true" className={cn("text-sn-label3", HUE_GLYPH.indigo)} />
        {t("access_policy.source_custom_short")}
      </span>
    );
  }
  const profile = profileById.get(id);
  if (!profile) {
    return (
      <HoverTooltip content={id}>
        <span className={cn(CHIP, "bg-amber-500/10 text-amber-700 dark:text-amber-300")}>
          <ShieldAlert size={12} aria-hidden="true" />
          {t("access_policy.profile_missing")}
        </span>
      </HoverTooltip>
    );
  }
  return (
    <span className={cn(CHIP, NEUTRAL, HUE_SOFT.violet)} title={profile.name}>
      <ShieldCheck size={12} aria-hidden="true" className={cn("shrink-0 text-sn-label3", HUE_GLYPH.violet)} />
      <span className="truncate">{profile.name}</span>
    </span>
  );
}

function RateCell({ row, t }: { row: EndUser; t: Translate }) {
  const parts = [
    row["concurrency-limit"] ? t("access_policy.rate_short.concurrency", { value: row["concurrency-limit"] }) : null,
    row["rpm-limit"] ? t("access_policy.rate_short.rpm", { value: row["rpm-limit"].toLocaleString() }) : null,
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
        <span key={part} className={cn("inline-flex h-5 items-center rounded-full px-1.5 text-2xs font-medium leading-4 tabular-nums", NEUTRAL)}>
          {part}
        </span>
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
  /** 传入时显示多选列（批量绑定模板）。 */
  /**
   * 门户账号 id → 它名下生效中的上游冻结（后端声明 access-freezes 能力时才传）。账号状态的「已冻结」
   * 是整个账号停用，和这里按上游的冻结是两回事：前者在状态徽章上，后者是下面一枚枚「Codex 已冻结」。
   */
  accessFreezes?: ReadonlyMap<string, readonly AccessFreeze[]>;
  /** 打开某个账号的上游冻结详情；不传时没有这个入口。 */
  onViewAccessFreezes?: (user: EndUser) => void;
  onConfigureBilling?: (user: EndUser) => void;
  onViewUsage: (user: EndUser) => void;
  onManageKeys: (user: EndUser) => void;
  onEdit: (user: EndUser) => void;
  onToggleFrozen: (user: EndUser) => void;
  onResetQuota: (user: EndUser) => void;
  onViewResetHistory: (user: EndUser) => void;
  onResetPassword: (user: EndUser) => void;
  onDelete: (user: EndUser) => void;
}

/**
 * 账号列表的列：账号 · 状态（含最近登录）· 权限来源 · 额度（只列配了的格子，按用量占比排序）·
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
  accessFreezes,
  onViewAccessFreezes,
  onConfigureBilling,
  onViewUsage,
  onManageKeys,
  onEdit,
  onToggleFrozen,
  onResetQuota,
  onViewResetHistory,
  onResetPassword,
  onDelete,
}: EndUserColumnsParams): DataGridColumn<EndUser>[] {
  const columns: DataGridColumn<EndUser>[] = [];
  columns.push(
    {
      id: "account",
      header: t("end_users.username"),
      width: 176,
      minWidth: 128,
      maxWidth: 480,
      pin: "start",
      cell: (row) => <AccountCell row={row} masked={masked} t={t} />,
    },
    {
      id: "status",
      header: t("end_users.status"),
      width: 104,
      minWidth: 96,
      align: "center",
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
            className="text-2xs text-sn-label3"
            title={row.last_login_at ? new Date(row.last_login_at).toLocaleString() : undefined}
          >
            {row.last_login_at
              ? t("access_policy.last_login_at", { time: formatRelativeTime(row.last_login_at, locale) })
              : t("access_policy.never_logged_in")}
          </span>
        );
        if (onViewAccessFreezes && upstreamFreezes.length > 0) {
          return (
            <div className="flex flex-col items-center">
              <span className="flex h-5 items-center leading-5">{statusTag}</span>
              <AccessFreezeChips freezes={upstreamFreezes} onOpen={() => onViewAccessFreezes(row)} />
              <span className="flex h-4 items-center leading-4">{lastLogin}</span>
            </div>
          );
        }
        return <GridTwoLineCell align="center" primary={statusTag} secondary={lastLogin} />;
      },
    },
    {
      id: "source",
      header: t("access_policy.col_source"),
      width: 112,
      minWidth: 100,
      grow: 0.4,
      cell: (row) => (
        <GridTwoLineCell
          className="h-9"
          primary={<SourceCell row={row} profileById={profileById} t={t} />}
        />
      ),
    },
    {
      id: "quota",
      header: t("access_policy.col_quota"),
      // 宽屏两列并排显示；1280px 窄列下由 adaptiveColumns 退为单列堆叠，完整展示上限且无横向滚动。
      width: 280,
      minWidth: 148,
      grow: 2.2,
      overflowTooltip: false,
      cell: (row) => (
        <div className="flex min-h-9 w-full min-w-0 items-start">
          <QuotaUsageCell
            limits={row["quota-limits"]}
            usage={row["quota-usage"]?.total}
            inFlight={row["quota-usage"]?.["in-flight"]}
            adaptiveColumns
            className="w-full"
          />
        </div>
      ),
    },
    {
      id: "models",
      header: t("access_policy.col_model_policy"),
      width: 88,
      minWidth: 84,
      grow: 0.4,
      overflowTooltip: false,
      cell: (row) => (
        <div className="flex min-h-9 min-w-0 items-start">
          <PolicyBadges rules={row["model-rules"]} routes={row["model-routes"]} usage={row["quota-usage"]} />
        </div>
      ),
    },
    {
      id: "spend",
      header: t("access_policy.col_spend"),
      width: 140,
      minWidth: 128,
      className: "whitespace-nowrap tabular-nums",
      cell: (row) => (
        <GridTwoLineCell
          primary={
            <span className="text-xs text-sn-label2">
              <span className="mr-1 text-sn-label3">{t("access_policy.spend_today")}</span>
              {formatUsdAmount(row["daily-spending-used"])}
            </span>
          }
          secondary={
            <span className="text-xs text-sn-label2">
              <span className="mr-1 text-sn-label3">{t("access_policy.spend_lifetime")}</span>
              {formatUsdAmount(row["lifetime-spending-used"])}
            </span>
          }
        />
      ),
    },
    {
      id: "rate",
      header: t("access_policy.col_rate"),
      width: 80,
      minWidth: 64,
      grow: 0.3,
      cell: (row) => (
        <div className="flex min-h-9 min-w-0 items-start">
          <RateCell row={row} t={t} />
        </div>
      ),
    },
    {
      id: "actions",
      header: t("common.action"),
      ...GRID_ROW_ACTIONS_COLUMN,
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
