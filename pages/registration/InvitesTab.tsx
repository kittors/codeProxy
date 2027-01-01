import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { registrationApi, type InviteCode, type InviteKind, type InviteStatus } from "@code-proxy/api-client";
import {
  Button,
  Callout,
  confirmDialog,
  copyTextToClipboard,
  DataGrid,
  DataGridPagination,
  FilterBar,
  RefreshButton,
  SegmentedControl,
  useToast,
} from "@code-proxy/ui";
import { Plus } from "@code-proxy/ui/icons";
import { tenantPortalUrl } from "@features/portal-links";
import { describeFailure } from "./failures";
import { inviteColumns } from "./inviteColumns";
import { InviteModal } from "./InviteModal";
import type { RegistrationState } from "./useRegistration";

const KINDS: readonly InviteKind[] = ["issued", "personal"];
/** 用户自己的码不限次、不过期，只有这两种状态。 */
const STATUSES: Record<InviteKind, readonly InviteStatus[]> = {
  issued: ["active", "disabled", "expired", "used_up"],
  personal: ["active", "disabled"],
};
const SEARCH_DELAY_MS = 250;

/**
 * 邀请码：后台发的和用户自己的分开看，要办的事不一样：后台发的建、改、停用、删都在这里；用户的码跟着
 * 人走，只能停用、启用、写备注。看的是哪一种写在地址栏里，点进注册记录再退回来还在原处。
 */
export function InvitesTab({ state, canWrite }: { state: RegistrationState; canWrite: boolean }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const { overview, settings, load: reloadOverview } = state;
  const tenantSlug = overview?.tenant_slug ?? "";
  const [params, setParams] = useSearchParams();
  const kind: InviteKind = params.get("kind") === "personal" ? "personal" : "issued";
  /** 和读到它的那一种一起换：换了一种先留着旧表，读到了再整张换，列和行不会对不上。 */
  const [list, setList] = useState<{ kind: InviteKind; rows: InviteCode[]; total: number }>({ kind, rows: [], total: 0 });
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
      const next = await registrationApi.invites({ kind, status, search: query, page, size: pageSize });
      if (asked.current !== mine) return;
      // 这一页的码刚好删光了，退到还有东西的那一页。
      if (!next.items.length && next.total > 0 && page > 1) {
        setPage(Math.ceil(next.total / pageSize));
        return;
      }
      setList({ kind, rows: next.items, total: next.total });
      setSelected((keys) => new Set(next.items.filter((item) => keys.has(item.id)).map((item) => item.id)));
    } catch (reason) {
      if (asked.current === mine) setError(describeFailure(t, reason).message);
    } finally {
      if (asked.current === mine) setLoading(false);
    }
  }, [kind, page, pageSize, query, status, t]);
  useEffect(() => void load(), [load]);

  const showKind = (next: InviteKind) => {
    setParams(
      (current) => {
        const all = new URLSearchParams(current);
        if (next === "personal") all.set("kind", next);
        else all.delete("kind");
        return all;
      },
      { replace: true },
    );
    setSelected(new Set());
    setPage(1);
    if (!STATUSES[next].some((item) => item === status)) setStatus("");
  };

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
      const url = tenantPortalUrl(tenantSlug, code);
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

  const columns = useMemo(
    () =>
      inviteColumns(t, list.kind, {
        canWrite,
        busy,
        onCopyLink: (code) => void copyLink(code),
        onEdit: setEditing,
        onToggle: (item) => void setEnabled([item.id], !item.enabled),
        onRemove: (item) => void remove([item.id], item.code),
      }),
    [busy, canWrite, copyLink, list.kind, remove, setEnabled, t],
  );

  const filtered = Boolean(query || status);
  /** 哪个开关关着，这些码现在才用不了。 */
  const closed = !settings || (settings.invite_codes && (kind === "issued" || settings.user_invites)) ? null : settings.invite_codes ? "users" : "codes";
  const create = canWrite ? (
    <Button variant="primary" onClick={() => setEditing("new")}>
      <Plus size={16} aria-hidden="true" />
      {t("registration.invites.create")}
    </Button>
  ) : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {closed ? (
        <Callout
          tone="warning"
          className="shrink-0"
          actions={
            canWrite ? (
              <Button
                size="sm"
                onClick={() =>
                  void state
                    .save(closed === "codes" ? { invite_codes: true } : { user_invites: true })
                    .catch((reason: unknown) => notify({ type: "error", message: describeFailure(t, reason).message }))
                }
              >
                {t("registration.invites.turn_on")}
              </Button>
            ) : undefined
          }
        >
          {t(closed === "codes" ? "registration.invites.off" : "registration.invites.users_off")}
        </Callout>
      ) : null}
      <FilterBar
        className="shrink-0"
        leading={
          <SegmentedControl
            ariaLabel={t("registration.invites.whose")}
            value={kind}
            onChange={showKind}
            options={KINDS.map((value) => ({ value, label: t(`registration.invites.whose_${value}`) }))}
          />
        }
        search={{
          value: search,
          onChange: setSearch,
          placeholder: t(kind === "issued" ? "registration.invites.search" : "registration.invites.search_users"),
        }}
        filters={[
          {
            id: "status",
            label: t("registration.invites.status"),
            value: status,
            onChange: (next) => {
              setStatus(next as InviteStatus | "");
              setPage(1);
            },
            options: STATUSES[kind].map((value) => ({ value, label: t(`registration.invites.status_${value}`) })),
          },
        ]}
        end={
          <>
            <RefreshButton busy={loading} onClick={() => void refresh()} />
            {kind === "issued" ? create : null}
          </>
        }
      />
      <DataGrid<InviteCode>
        key={list.kind}
        id={list.kind === "issued" ? "registration-invites" : "registration-invites-personal"}
        fill
        fitColumns
        label={t("registration.tab.invites")}
        columns={columns}
        rows={list.rows}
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
            {kind === "issued" ? (
              <Button size="xs" variant="secondary-danger" disabled={busy} onClick={() => void remove([...selected])}>
                {t("common.delete")}
              </Button>
            ) : null}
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
            : list.kind === "personal"
              ? { title: t("registration.invites.empty_users"), description: t("registration.invites.empty_users_desc") }
              : { title: t("registration.invites.empty"), description: t("registration.invites.empty_desc"), action: create }
        }
        footer={
          list.total > 0 ? (
            <DataGridPagination
              page={page}
              pageSize={pageSize}
              total={list.total}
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
        state={state}
        onClose={() => setEditing(null)}
        onSaved={() => void refresh()}
      />
    </div>
  );
}
