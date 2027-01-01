import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  registrationApi,
  type InviteCode,
  type InviteStatus,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  confirmDialog,
  copyTextToClipboard,
  CopyButton,
  DataGrid,
  DataGridPagination,
  FilterBar,
  GridRowActions,
  gridRowActionsColumn,
  GridTwoLineCell,
  RefreshButton,
  StatusTag,
  useToast,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { Ban, CircleCheck, Link2, Pencil, Plus, Trash2 } from "@code-proxy/ui/icons";
import { describeFailure } from "./failures";
import { InviteModal } from "./InviteModal";
import { inviteUrl } from "./links";
import { minuteOf, TIME_WIDTH, usd } from "./cells";
import type { RegistrationState } from "./useRegistration";

const STATUSES: readonly InviteStatus[] = ["active", "disabled", "expired", "used_up"];
const TONE: Record<InviteStatus, StatusTagTone> = {
  active: "ok",
  disabled: "neutral",
  expired: "warn",
  used_up: "neutral",
};
const SEARCH_DELAY_MS = 250;

/** 邀请码：一张表，建、改、停用、删都在这里；点用掉的次数就看到是谁用的。 */
export function InvitesTab({ state, canWrite }: { state: RegistrationState; canWrite: boolean }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { overview, settings, load: reloadOverview } = state;
  const tenantSlug = overview?.tenant_slug ?? "";
  const [rows, setRows] = useState<InviteCode[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<InviteStatus | "">("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<InviteCode | "new" | null>(null);
  const asked = useRef(0);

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
      const next = await registrationApi.invites({ status, search: query, page, size: pageSize });
      if (asked.current !== mine) return;
      // 这一页的码刚好删光了，退到还有东西的那一页。
      if (!next.items.length && next.total > 0 && page > 1) {
        setPage(Math.ceil(next.total / pageSize));
        return;
      }
      setRows(next.items);
      setTotal(next.total);
      setSelected((keys) => new Set(next.items.filter((item) => keys.has(item.id)).map((item) => item.id)));
    } catch (reason) {
      if (asked.current === mine) setError(describeFailure(t, reason).message);
    } finally {
      if (asked.current === mine) setLoading(false);
    }
  }, [page, pageSize, query, status, t]);
  useEffect(() => void load(), [load]);

  const refresh = useCallback(async () => {
    await Promise.all([load(), reloadOverview()]);
  }, [load, reloadOverview]);

  const act = useCallback(
    async (run: () => Promise<unknown>, done: string) => {
      setBusy(true);
      try {
        await run();
        notify({ type: "success", message: done });
        await refresh();
      } catch (reason) {
        notify({ type: "error", message: describeFailure(t, reason).message });
      } finally {
        setBusy(false);
      }
    },
    [notify, refresh, t],
  );

  const copyLink = useCallback(
    async (code: string) => {
      const url = inviteUrl(code, tenantSlug);
      const ok = await copyTextToClipboard(url);
      notify(
        ok
          ? { type: "success", message: t("registration.invites.link_copied", { code }) }
          : { type: "error", message: t("registration.copy_failed", { text: url }) },
      );
    },
    [notify, t, tenantSlug],
  );

  const remove = useCallback(
    async (ids: string[], code?: string) => {
      const confirmed = await confirmDialog({
        title: code ? t("registration.invites.delete_title", { code }) : t("registration.invites.delete_many_title", { count: ids.length }),
        description: t("registration.invites.delete_desc"),
        confirmText: t("common.delete"),
        variant: "danger",
      });
      if (!confirmed) return;
      await act(
        () => (ids.length === 1 ? registrationApi.deleteInvite(ids[0]) : registrationApi.batchInvites("delete", ids)),
        t("registration.invites.deleted", { count: ids.length }),
      );
    },
    [act, t],
  );

  const setEnabled = useCallback(
    (ids: string[], enabled: boolean) =>
      act(
        () => registrationApi.batchInvites(enabled ? "enable" : "disable", ids),
        t(enabled ? "registration.invites.enabled" : "registration.invites.disabled", { count: ids.length }),
      ),
    [act, t],
  );

  const columns = useMemo<DataGridColumn<InviteCode>[]>(() => {
    const list: DataGridColumn<InviteCode>[] = [
      {
        id: "code",
        header: t("registration.invites.code"),
        pin: "start",
        width: 184,
        grow: 1,
        skeleton: "two-line",
        overflowTooltip: (item) => (item.note ? `${item.code} / ${item.note}` : item.code),
        cell: (item) => (
          <span className="flex min-w-0 items-center gap-1">
            <GridTwoLineCell
              className="min-w-0"
              primary={<span className="truncate font-mono font-medium text-sn-label">{item.code}</span>}
              secondary={item.note ? <span className="truncate text-xs text-sn-label3">{item.note}</span> : undefined}
            />
            <CopyButton value={item.code} label={t("registration.invites.copy_code", { code: item.code })} />
          </span>
        ),
      },
      {
        id: "status",
        header: t("registration.invites.status"),
        width: 108,
        skeleton: "pill",
        cell: (item) => <StatusTag tone={TONE[item.status]}>{t(`registration.invites.status_${item.status}`)}</StatusTag>,
      },
      {
        id: "reward",
        header: t("registration.invites.reward"),
        align: "end",
        width: 104,
        skeleton: "number",
        cell: (item) =>
          item.reward_usd > 0 ? (
            <span className="font-mono font-medium text-sn-label tabular-nums">{usd(item.reward_usd)}</span>
          ) : (
            <span className="text-sn-label3">{t("registration.invites.no_reward")}</span>
          ),
      },
      {
        id: "uses",
        header: t("registration.invites.uses"),
        headerHint: t("registration.invites.uses_hint"),
        align: "end",
        width: 128,
        skeleton: "number",
        overflowTooltip: false,
        cell: (item) => {
          const text = (
            <span className="whitespace-nowrap">
              <span className="font-mono tabular-nums">{`${item.used_count} / ${item.max_uses || ""}`}</span>
              {item.max_uses ? null : t("registration.invites.unlimited_short")}
            </span>
          );
          return item.used_count > 0 ? (
            <Link
              to={`?tab=records&invite=${item.id}`}
              className="sn-link"
              aria-label={t("registration.invites.see_users", { code: item.code, count: item.used_count })}
            >
              {text}
            </Link>
          ) : (
            <span className="text-sn-label2">{text}</span>
          );
        },
      },
      {
        id: "expires",
        header: t("registration.invites.expires"),
        width: TIME_WIDTH,
        cell: (item) =>
          item.expires_at ? (
            <span className="whitespace-nowrap text-sn-label2 tabular-nums">{minuteOf(item.expires_at)}</span>
          ) : (
            <span className="text-sn-label3">{t("registration.invites.never")}</span>
          ),
      },
      {
        id: "created",
        header: t("registration.invites.created"),
        width: TIME_WIDTH,
        skeleton: "two-line",
        cell: (item) => (
          <GridTwoLineCell
            primary={<span className="whitespace-nowrap text-sn-label2 tabular-nums">{minuteOf(item.created_at)}</span>}
            secondary={item.created_by ? <span className="truncate text-xs text-sn-label3">{item.created_by}</span> : undefined}
          />
        ),
      },
      {
        id: "actions",
        header: t("common.actions"),
        ...gridRowActionsColumn(canWrite ? 4 : 1),
        cell: (item) => (
          <GridRowActions
            maxInline={4}
            actions={[
              {
                key: "link",
                label: t("registration.invites.copy_link"),
                icon: <Link2 size={16} />,
                onClick: () => void copyLink(item.code),
              },
              {
                key: "edit",
                label: t("common.edit"),
                icon: <Pencil size={16} />,
                visible: canWrite,
                onClick: () => setEditing(item),
              },
              {
                key: "toggle",
                label: t(item.enabled ? "registration.invites.disable" : "registration.invites.enable"),
                icon: item.enabled ? <Ban size={16} /> : <CircleCheck size={16} />,
                visible: canWrite,
                disabled: busy,
                onClick: () => void setEnabled([item.id], !item.enabled),
              },
              {
                key: "delete",
                label: t("common.delete"),
                icon: <Trash2 size={16} />,
                destructive: true,
                visible: canWrite,
                disabled: busy,
                onClick: () => void remove([item.id], item.code),
              },
            ]}
          />
        ),
      },
    ];
    return list;
  }, [busy, canWrite, copyLink, remove, setEnabled, t]);

  const filtered = Boolean(query || status);
  const create = canWrite ? (
    <Button variant="primary" onClick={() => setEditing("new")}>
      <Plus size={16} aria-hidden="true" />
      {t("registration.invites.create")}
    </Button>
  ) : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {settings && !settings.invite_codes ? (
        <Callout
          tone="warning"
          className="shrink-0"
          actions={
            canWrite ? (
              <Button
                size="sm"
                onClick={() =>
                  void state.save({ invite_codes: true }).catch((reason: unknown) =>
                    notify({ type: "error", message: describeFailure(t, reason).message }),
                  )
                }
              >
                {t("registration.invites.turn_on")}
              </Button>
            ) : undefined
          }
        >
          {t("registration.invites.off")}
        </Callout>
      ) : null}
      <FilterBar
        className="shrink-0"
        search={{ value: search, onChange: setSearch, placeholder: t("registration.invites.search") }}
        filters={[
          {
            id: "status",
            label: t("registration.invites.status"),
            value: status,
            onChange: (next) => {
              setStatus(next as InviteStatus | "");
              setPage(1);
            },
            options: STATUSES.map((value) => ({ value, label: t(`registration.invites.status_${value}`) })),
          },
        ]}
        end={
          <>
            <RefreshButton busy={loading} onClick={() => void refresh()} />
            {create}
          </>
        }
      />
      <DataGrid<InviteCode>
        id="registration-invites"
        fill
        fitColumns
        label={t("registration.tab.invites")}
        columns={columns}
        rows={rows}
        rowKey={(item) => item.id}
        rowTone={(item) => (item.status === "active" ? undefined : "muted")}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        selectable={canWrite}
        rowLabel={(item) => item.code}
        selectedKeys={selected}
        onSelectedKeysChange={setSelected}
        selectionActions={() => (
          <>
            <Button size="xs" disabled={busy} onClick={() => void setEnabled([...selected], true)}>
              {t("registration.invites.enable")}
            </Button>
            <Button size="xs" disabled={busy} onClick={() => void setEnabled([...selected], false)}>
              {t("registration.invites.disable")}
            </Button>
            <Button size="xs" variant="secondary-danger" disabled={busy} onClick={() => void remove([...selected])}>
              {t("common.delete")}
            </Button>
          </>
        )}
        resetScrollKey={`${page}|${pageSize}|${query}|${status}`}
        empty={
          filtered
            ? {
                title: t("registration.invites.no_match"),
                action: (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setQuery("");
                      setStatus("");
                      setPage(1);
                    }}
                  >
                    {t("common.clear_filters")}
                  </Button>
                ),
              }
            : {
                title: t("registration.invites.empty"),
                description: t("registration.invites.empty_desc"),
                action: create,
              }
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
      <InviteModal
        target={editing}
        rewardApplies={overview?.reward_applies ?? true}
        tenantSlug={tenantSlug}
        onClose={() => setEditing(null)}
        onSaved={() => void refresh()}
      />
    </div>
  );
}
