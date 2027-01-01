import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  registrationApi,
  type InviteReward,
  type InviteRewardStatus,
  type InviteUser,
  type RegistrationRecord,
  type RegistrationStats,
} from "@code-proxy/api-client";
import {
  Button,
  CopyButton,
  DataGrid,
  DataGridPagination,
  FilterBar,
  formatInteger,
  GridTwoLineCell,
  NumberFlow,
  RefreshButton,
  StatusTag,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { X } from "@code-proxy/ui/icons";
import { gift } from "@features/portal-desk/shell/gift";
import { minuteOf, TIME_WIDTH, usd } from "./cells";
import { describeFailure } from "./failures";
import { RecordDetail } from "./RecordDetail";
import type { RegistrationState } from "./useRegistration";

const SEARCH_DELAY_MS = 250;
const TONE: Record<string, StatusTagTone> = { active: "ok", disabled: "neutral", deleted: "bad" };

const TOTALS: readonly { key: string; of: (stats: RegistrationStats) => number; format: (value: number) => string }[] = [
  { key: "today", of: (stats) => stats.today, format: formatInteger },
  { key: "total", of: (stats) => stats.total, format: formatInteger },
  { key: "with_invite", of: (stats) => stats.with_invite, format: formatInteger },
  { key: "given", of: (stats) => stats.credit_usd + stats.reward_usd, format: usd },
];

/**
 * 谁注册了、谁邀请的、拿到多少。从邀请码那边点过来时只看那一个码的。
 * 一行只写到账了多少、还有多少没到；每份奖励给谁、卡在哪，点开那一行看。
 */
export function RecordsTab({
  state,
  inviteId,
  onClearInvite,
}: {
  state: RegistrationState;
  inviteId: string;
  onClearInvite: () => void;
}) {
  const { t } = useTranslation();
  const { overview, load: reloadOverview } = state;
  const [rows, setRows] = useState<RegistrationRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const asked = useRef(0);

  useEffect(() => setPage(1), [inviteId]);
  useEffect(() => {
    if (search.trim() === query) return undefined;
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query, search]);

  const load = useCallback(async () => {
    const mine = (asked.current += 1);
    setLoading(true);
    setError(null);
    try {
      const next = await registrationApi.records({ inviteCodeId: inviteId, search: query, page, size: pageSize });
      if (asked.current !== mine) return;
      setRows(next.items);
      setTotal(next.total);
    } catch (reason) {
      if (asked.current === mine) setError(describeFailure(t, reason).message);
    } finally {
      if (asked.current === mine) setLoading(false);
    }
  }, [inviteId, page, pageSize, query, t]);
  useEffect(() => void load(), [load]);

  const nameOf = useCallback(
    (user: InviteUser) => user.username || t("registration.invites.owner_deleted"),
    [t],
  );
  const columns = useMemo<DataGridColumn<RegistrationRecord>[]>(
    () => [
      {
        id: "email",
        header: t("registration.records.email"),
        pin: "start",
        width: 264,
        minWidth: 180,
        grow: 1,
        overflowTooltip: (item) => item.email,
        skeleton: "two-line",
        cell: (item) => (
          <span className="flex min-w-0 items-center gap-1">
            <GridTwoLineCell
              className="min-w-0"
              primary={<span className="truncate font-medium text-sn-label">{item.email}</span>}
              secondary={item.email_verified ? undefined : <span className="text-xs text-sn-label3">{t("registration.records.unverified")}</span>}
            />
            <CopyButton value={item.email} label={t("registration.records.copy_email", { email: item.email })} />
          </span>
        ),
      },
      {
        id: "account",
        header: t("registration.records.account"),
        width: 116,
        skeleton: "pill",
        cell: (item) => (
          <StatusTag tone={TONE[item.account_status] ?? "neutral"}>
            {t(`registration.records.account_${item.account_status in TONE ? item.account_status : "disabled"}`)}
          </StatusTag>
        ),
      },
      {
        id: "invite",
        header: t("registration.records.invite"),
        width: 208,
        minWidth: 140,
        grow: 0.6,
        skeleton: "two-line",
        overflowTooltip: (item) =>
          item.inviter ? `${item.invite_code} / ${t("registration.records.invited_by", { name: nameOf(item.inviter) })}` : item.invite_code,
        cell: (item) =>
          item.invite_code ? (
            <GridTwoLineCell
              primary={<span className="truncate font-mono text-sn-label">{item.invite_code}</span>}
              secondary={
                <span className="truncate text-xs text-sn-label3">
                  {item.inviter ? t("registration.records.invited_by", { name: nameOf(item.inviter) }) : t("registration.records.issued")}
                </span>
              }
            />
          ) : (
            <span className="text-sn-label3">{t("registration.records.no_invite")}</span>
          ),
      },
      {
        id: "credit",
        header: t("registration.records.credit"),
        align: "end",
        width: 104,
        skeleton: "number",
        cell: (item) => <Amount value={item.initial_credit_usd} />,
      },
      {
        id: "reward",
        header: t("registration.records.reward"),
        headerHint: t("registration.records.reward_hint"),
        align: "end",
        width: 128,
        skeleton: "two-line",
        cell: (item) => <Rewards t={t} rewards={item.rewards} />,
      },
      {
        id: "created",
        header: t("registration.records.created"),
        align: "end",
        width: TIME_WIDTH,
        cell: (item) => (
          <span className="whitespace-nowrap text-sn-label2 tabular-nums">{minuteOf(item.created_at)}</span>
        ),
      },
    ],
    [nameOf, t],
  );

  const stats = overview?.stats;
  const code = rows.find((item) => item.invite_code_id === inviteId)?.invite_code;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <FilterBar
        className="shrink-0"
        leading={
          <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            {TOTALS.map(({ key, of, format }) => (
              <div key={key} className="flex items-baseline gap-1.5">
                <dt className="text-xs text-sn-label3">{t(`registration.records.stat_${key}`)}</dt>
                <dd className="text-sm font-semibold text-sn-label tabular-nums">
                  {stats ? <NumberFlow value={of(stats)} format={format} /> : null}
                </dd>
              </div>
            ))}
          </dl>
        }
        search={{ value: search, onChange: setSearch, placeholder: t("registration.records.search") }}
        end={
          <>
            {inviteId ? (
              <Button variant="secondary" onClick={onClearInvite}>
                {code ? t("registration.records.only_code", { code }) : t("registration.records.only_one")}
                <X size={14} aria-hidden="true" />
              </Button>
            ) : null}
            <RefreshButton busy={loading} onClick={() => void Promise.all([load(), reloadOverview()])} />
          </>
        }
      />
      <DataGrid<RegistrationRecord>
        id="registration-records"
        fill
        fitColumns
        label={t("registration.tab.records")}
        columns={columns}
        rows={rows}
        rowKey={(item) => item.id}
        rowTone={(item) => (item.account_status === "deleted" ? "muted" : undefined)}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        renderExpanded={(item) => <RecordDetail record={item} triggers={state.book?.triggers ?? []} />}
        expandedKeys={expanded}
        onExpandedKeysChange={setExpanded}
        resetScrollKey={`${page}|${pageSize}|${query}|${inviteId}`}
        empty={
          query || inviteId
            ? {
                title: t("registration.records.no_match"),
                action: (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setQuery("");
                      setPage(1);
                      if (inviteId) onClearInvite();
                    }}
                  >
                    {t("common.clear_filters")}
                  </Button>
                ),
              }
            : { title: t("registration.records.empty"), description: t("registration.records.empty_desc") }
        }
        footer={
          total > 0 ? (
            <DataGridPagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          ) : undefined
        }
      />
    </div>
  );
}

function Amount({ value }: { value: number }) {
  return (
    <span className={`font-mono tabular-nums ${value > 0 ? "font-medium text-sn-label" : "text-sn-label3"}`}>
      {usd(value)}
    </span>
  );
}

/** 两边加起来到账了多少；没到账的写在下面，先说还等得到的。 */
function Rewards({ t, rewards }: { t: TFunction; rewards: readonly InviteReward[] }) {
  if (!rewards.length) return <span className="text-sn-label3">{t("registration.records.no_reward")}</span>;
  const sum = (...statuses: InviteRewardStatus[]) =>
    rewards.reduce((all, item) => all + (statuses.includes(item.status) ? item.amount_usd : 0), 0);
  const waiting = sum("pending");
  const lost = sum("skipped", "cancelled");
  return (
    <GridTwoLineCell
      align="end"
      primary={<Amount value={sum("granted")} />}
      secondary={
        waiting > 0 || lost > 0 ? (
          <span className="truncate text-xs text-sn-label3 tabular-nums">
            {waiting > 0 ? t("registration.records.waiting", { usd: gift(waiting) }) : t("registration.records.lost", { usd: gift(lost) })}
          </span>
        ) : undefined
      }
    />
  );
}
