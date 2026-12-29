import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  announcementsApi,
  ApiError,
  extractApiErrorCode,
  type Announcement,
  type AnnouncementList,
  type AnnouncementRecipients,
  type AnnouncementStatus,
} from "@code-proxy/api-client";
import {
  Button,
  ConfirmModal,
  DataGrid,
  DocsLink,
  FilterBar,
  gridRowActionsColumn,
  GRID_WIDTH,
  GridRowActions,
  GridTwoLineCell,
  PageHeader,
  StatusTag,
  useInterval,
  useToast,
  type DataGridColumn,
  type StatusTagTone,
} from "@code-proxy/ui";
import { Copy, Pencil, Plus, Trash2, Undo2 } from "@code-proxy/ui/icons";
import { useCan } from "@app/providers/useCan";
import { AnnouncementEditor, type EditorTarget } from "./AnnouncementEditor";
import { draftOf, type AnnouncementForm } from "./announcementForm";
import { accountName } from "./RecipientFields";

const STATUS_TONE: Record<AnnouncementStatus, StatusTagTone> = {
  live: "ok",
  scheduled: "need",
  over: "neutral",
};
const STATUSES: AnnouncementStatus[] = ["live", "scheduled", "over"];
/** 定时的到点会变成正在显示，到期的会结束：开着页面时自己跟上。 */
const REFRESH_MS = 60_000;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const conflicted = (error: unknown) =>
  error instanceof ApiError && extractApiErrorCode(error.payload) === "announcement_changed";

/** 公告：发给使用者的话，一条一行；写、改、撤下、再发一次都在这里，结束的也留着。 */
export function AnnouncementsPage() {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const canWrite = useCan()("tenant_settings.write");
  const [list, setList] = useState<AnnouncementList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recipients, setRecipients] = useState<AnnouncementRecipients | null>(null);
  const [recipientsError, setRecipientsError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [target, setTarget] = useState<EditorTarget | null>(null);
  /** 正在改的那条的版本：中途被别人改过就换成新的，写了一半的内容不动。 */
  const [version, setVersion] = useState(0);
  const [problem, setProblem] = useState("");
  const [asking, setAsking] = useState<{ what: "withdraw" | "remove"; item: Announcement } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const next = await announcementsApi.list();
      setList(next);
      setError("");
      return next;
    } catch (reason) {
      if (!quiet) setError(messageOf(reason));
      return null;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);
  const loadRecipients = useCallback(() => {
    setRecipientsError("");
    announcementsApi
      .recipients()
      .then(setRecipients)
      .catch((reason: unknown) => setRecipientsError(messageOf(reason)));
  }, []);
  useEffect(() => {
    void load();
    loadRecipients();
  }, [load, loadRecipients]);
  useInterval(() => void load(true), REFRESH_MS);

  // 还看得到、还会出现的在前，已经结束的沉到后面；同一种里照后端给的顺序，新的在前。
  const items = useMemo(
    () => [...(list?.items ?? [])].sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status)),
    [list],
  );
  const names = useMemo(
    () => ({
      accounts: new Map(recipients?.accounts.map((account) => [account.id, accountName(account)])),
      keys: new Map(recipients?.keys.map((key) => [key.id, key.name])),
    }),
    [recipients],
  );
  const audienceOf = useCallback(
    (item: Announcement) => {
      if (item.audience !== "selected") return t(`announcements.audience.${item.audience}`);
      return [
        item.account_ids.length
          ? t("announcements.accounts_count", { count: item.account_ids.length })
          : "",
        item.key_ids.length ? t("announcements.keys_count", { count: item.key_ids.length }) : "",
      ]
        .filter(Boolean)
        .join(t("announcements.and"));
    },
    [t],
  );
  /** 指定的人都有谁；名单还没读到、或者已经删掉的，就不列。 */
  const namesOf = useCallback(
    (item: Announcement) =>
      item.audience === "selected"
        ? [
            ...item.account_ids.map((id) => names.accounts.get(id)),
            ...item.key_ids.map((id) => names.keys.get(id)),
          ].filter((name): name is string => Boolean(name))
        : [],
    [names],
  );

  const words = search.trim().toLowerCase();
  const rows = items.filter(
    (item) =>
      (!status || item.status === status) &&
      (!words ||
        [item.title, item.body, audienceOf(item), ...namesOf(item)].some((text) =>
          text.toLowerCase().includes(words),
        )),
  );

  const moment = useCallback(
    (iso: string) => {
      const at = new Date(iso);
      return new Intl.DateTimeFormat(i18n.resolvedLanguage, {
        ...(at.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(at);
    },
    [i18n.resolvedLanguage],
  );

  const open = (next: EditorTarget) => {
    setProblem("");
    setVersion(next.mode === "edit" ? next.announcement.version : 0);
    setTarget(next);
  };

  const columns: DataGridColumn<Announcement>[] = [
    {
      id: "words",
      skeleton: "two-line",
      header: t("announcements.col_words"),
      width: 320,
      grow: true,
      overflowTooltip: (item) => [item.title, item.body].filter(Boolean).join("\n"),
      cell: (item) => (
        <GridTwoLineCell
          primary={
            <>
              <span className="truncate font-medium text-sn-label">{item.title || item.body}</span>
              {item.level === "important" ? (
                <StatusTag tone="warn" dot={false} className="ml-2 shrink-0">
                  {t("announcements.important_tag")}
                </StatusTag>
              ) : null}
            </>
          }
          secondary={item.title ? <span className="truncate">{item.body}</span> : undefined}
        />
      ),
    },
    {
      id: "audience",
      skeleton: "two-line",
      header: t("announcements.to"),
      width: 220,
      overflowTooltip: (item) => namesOf(item).join(t("announcements.and")) || null,
      cell: (item) => (
        <GridTwoLineCell
          primary={<span className="truncate">{audienceOf(item)}</span>}
          secondary={
            namesOf(item).length ? (
              <span className="truncate">{namesOf(item).join(t("announcements.and"))}</span>
            ) : undefined
          }
        />
      ),
    },
    {
      id: "status",
      header: t("announcements.col_status"),
      width: GRID_WIDTH.status,
      skeleton: "pill",
      cell: (item) => (
        <StatusTag tone={STATUS_TONE[item.status]}>
          {t(`announcements.status.${item.status}`)}
        </StatusTag>
      ),
    },
    {
      id: "time",
      skeleton: "two-line",
      header: t("announcements.col_time"),
      width: 208,
      cell: (item) => (
        <GridTwoLineCell
          primary={t("announcements.from", { time: moment(item.starts_at) })}
          secondary={
            item.ends_at
              ? t(item.status === "over" ? "announcements.ended" : "announcements.ends", {
                  time: moment(item.ends_at),
                })
              : t("announcements.no_end")
          }
        />
      ),
    },
    {
      id: "author",
      header: t("announcements.col_author"),
      width: GRID_WIDTH.compact,
      cell: (item) => item.updated_by || item.created_by,
    },
    ...(canWrite
      ? [
          {
            id: "actions",
            header: t("announcements.col_actions"),
            ...gridRowActionsColumn(4),
            cell: (item: Announcement) => (
              <GridRowActions
                maxInline={4}
                moreLabel={t("common.more_actions")}
                actions={[
                  {
                    key: "edit",
                    label: t("announcements.edit"),
                    icon: <Pencil size={14} />,
                    unavailable: item.status === "over",
                    onClick: () => open({ mode: "edit", announcement: item }),
                  },
                  {
                    key: "withdraw",
                    label: t(
                      item.status === "scheduled" ? "announcements.call_off" : "announcements.withdraw",
                    ),
                    icon: <Undo2 size={14} />,
                    unavailable: item.status === "over",
                    onClick: () => setAsking({ what: "withdraw", item }),
                  },
                  {
                    key: "again",
                    label: t("announcements.again"),
                    icon: <Copy size={14} />,
                    onClick: () => open({ mode: "again", announcement: item }),
                  },
                  {
                    key: "remove",
                    label: t("common.delete"),
                    icon: <Trash2 size={14} />,
                    destructive: true,
                    onClick: () => setAsking({ what: "remove", item }),
                  },
                ]}
              />
            ),
          } satisfies DataGridColumn<Announcement>,
        ]
      : []),
  ];

  const save = async (form: AnnouncementForm) => {
    if (!target) return;
    const editing = target.mode === "edit" ? target.announcement : null;
    const live = editing?.status === "live" ? editing : null;
    const draft = draftOf(form, recipients, live);
    setBusy(true);
    setProblem("");
    try {
      const saved = editing
        ? await announcementsApi.change(editing.id, {
            ...draft,
            version,
            ...(form.quiet ? { quiet: true } : {}),
          })
        : await announcementsApi.publish(draft);
      setTarget(null);
      notify({
        type: "success",
        message:
          saved.status === "scheduled"
            ? t("announcements.scheduled_for", { time: moment(saved.starts_at) })
            : t(editing ? "announcements.saved" : "announcements.published"),
      });
      void load(true);
    } catch (reason) {
      const latest = conflicted(reason)
        ? (await load(true))?.items.find((item) => item.id === editing?.id)
        : undefined;
      if (latest) {
        // 别人先改了：写的还在，再点一次就按自己写的来。
        setVersion(latest.version);
        setProblem(t("announcements.changed", { name: latest.updated_by, text: latest.body }));
      } else setProblem(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!asking) return;
    setBusy(true);
    try {
      if (asking.what === "withdraw") await announcementsApi.withdraw(asking.item.id);
      else await announcementsApi.remove(asking.item.id);
      notify({
        type: "success",
        message: t(asking.what === "withdraw" ? "announcements.withdrawn" : "announcements.removed"),
      });
    } catch (reason) {
      notify({ type: "error", message: messageOf(reason) });
    } finally {
      setBusy(false);
      setAsking(null);
      void load(true);
    }
  };

  const filtered = Boolean(words || status);
  const shown = asking?.item.status !== "over";

  return (
    <section data-page-fill="always" className="flex flex-1 flex-col">
      <PageHeader
        title={t("shell.nav_announcements")}
        meta={<DocsLink page="admin/announcements" />}
        description={t("announcements.description")}
        actions={
          canWrite ? (
            <Button variant="primary" onClick={() => open({ mode: "new" })}>
              <Plus size={16} />
              {t("announcements.write")}
            </Button>
          ) : null
        }
      />
      <FilterBar
        className="mb-3 flex-shrink-0"
        search={{
          value: search,
          onChange: setSearch,
          placeholder: t("announcements.search"),
        }}
        filters={[
          {
            id: "status",
            label: t("announcements.col_status"),
            allLabel: t("announcements.status_all"),
            allCount: items.length,
            value: status,
            onChange: setStatus,
            options: STATUSES.map((value) => ({
              value,
              label: t(`announcements.status.${value}`),
              count: items.filter((item) => item.status === value).length,
            })),
          },
        ]}
        onClear={() => {
          setSearch("");
          setStatus("");
        }}
      />
      <div className="flex min-h-0 flex-1 flex-col">
        <DataGrid<Announcement>
          fill
          id="announcements"
          label={t("shell.nav_announcements")}
          rows={rows}
          columns={columns}
          rowKey={(item) => item.id}
          rowTone={(item) => (item.status === "over" ? "muted" : undefined)}
          loading={loading}
          error={error || null}
          onRetry={() => void load()}
          empty={
            filtered
              ? { title: t("announcements.none_found") }
              : {
                  title: t("announcements.none"),
                  description: t("announcements.none_hint"),
                }
          }
        />
      </div>

      <AnnouncementEditor
        target={target}
        recipients={recipients}
        recipientsError={recipientsError}
        onRetryRecipients={loadRecipients}
        limits={{
          title: list?.title_max ?? 60,
          body: list?.body_max ?? 2000,
          selected: list?.selected_max ?? 500,
        }}
        problem={problem}
        busy={busy}
        onSubmit={(form) => void save(form)}
        onClose={() => setTarget(null)}
      />
      <ConfirmModal
        open={asking !== null}
        variant={asking?.what === "remove" ? "danger" : "warning"}
        title={t(
          asking?.what === "remove"
            ? "announcements.remove_title"
            : asking?.item.status === "scheduled"
              ? "announcements.call_off_title"
              : "announcements.withdraw_title",
        )}
        description={t(
          asking?.what === "remove"
            ? shown
              ? "announcements.remove_shown_desc"
              : "announcements.remove_desc"
            : "announcements.withdraw_desc",
        )}
        subject={asking ? asking.item.title || asking.item.body : undefined}
        confirmText={t(
          asking?.what === "remove"
            ? "common.delete"
            : asking?.item.status === "scheduled"
              ? "announcements.call_off"
              : "announcements.withdraw",
        )}
        busy={busy}
        onConfirm={() => void confirm()}
        onClose={() => setAsking(null)}
      />
    </section>
  );
}
