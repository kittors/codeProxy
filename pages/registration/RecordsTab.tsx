import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { registrationApi, type RegistrationRecord, type RegistrationStats } from "@code-proxy/api-client";
import {
  Button,
  CopyButton,
  DataGrid,
  DataGridPagination,
  FilterBar,
  formatInteger,
  NumberFlow,
  RefreshButton,
  StatusTag,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { X } from "@code-proxy/ui/icons";
import { describeFailure } from "./failures";
import { minuteOf, TIME_WIDTH, usd } from "./cells";
import type { RegistrationState } from "./useRegistration";

const SEARCH_DELAY_MS = 250;
const TONE: Record<string, StatusTagTone> = { active: "ok", disabled: "neutral", deleted: "bad" };

const TOTALS: readonly { key: string; of: (stats: RegistrationStats) => number; format: (value: number) => string }[] = [
  { key: "today", of: (stats) => stats.today, format: formatInteger },
  { key: "total", of: (stats) => stats.total, format: formatInteger },
  { key: "with_invite", of: (stats) => stats.with_invite, format: formatInteger },
  { key: "given", of: (stats) => stats.credit_usd + stats.reward_usd, format: usd },
];

/** 谁注册了、用的哪个码、拿到多少。从邀请码那边点过来时只看那一个码的。 */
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
        cell: (item) => (
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate font-medium text-sn-label">{item.email}</span>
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
        id: "verified",
        header: t("registration.records.verified"),
        width: 116,
        cell: (item) => (
          <span className={item.email_verified ? "text-sn-label2" : "text-sn-label3"}>
            {t(item.email_verified ? "registration.records.verified_yes" : "registration.records.verified_no")}
          </span>
        ),
      },
      {
        id: "invite",
        header: t("registration.records.invite"),
        width: 148,
        minWidth: 112,
        cell: (item) =>
          item.invite_code ? (
            <span className="truncate font-mono text-sn-label2">{item.invite_code}</span>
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
        align: "end",
        width: 104,
        skeleton: "number",
        cell: (item) => <Amount value={item.reward_usd} />,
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
    [t],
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
