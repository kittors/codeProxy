import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import {
  ApiError,
  extractApiErrorCode,
  tutorialsApi,
  type PortalAudience,
  type TutorialLibrary,
  type TutorialSelection,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  confirmDialog,
  DocsLink,
  DropdownMenu,
  EmptyState,
  PageHeader,
  SkeletonSection,
  Surface,
  useToast,
} from "@code-proxy/ui";
import { ArrowDown, ArrowUp, Copy, FileText, MoreHorizontal, Pencil, Plus, Trash2 } from "@code-proxy/ui/icons";
import { useCan } from "@app/providers/useCan";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { BUILTIN_TUTORIALS, TutorialMark, useTutorialLanguage } from "@features/tutorials";
import { AUDIENCES, orderOf, readEntries, selectionFor, type TutorialEntry } from "./library";
import { TutorialEditor, type EditorSeed } from "./TutorialEditor";
import { TutorialList } from "./TutorialList";
import { PreviewDeviceSwitch, TutorialPreview, usePreviewDevice } from "./TutorialPreview";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const BLANK = "blank";

/**
 * 使用教程：左边是所有的教程和它们各在哪个页面显示，右边是用户会看到的样子。自带的那几篇跟着面板更新，
 * 不能直接改；想改就复制一份，图片和按钮都带过来。
 *
 * 正在看哪一篇、是不是在写，都记在地址里，刷新了还在原处。
 */
export function TutorialsPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const canWrite = useCan()("tenant_settings.write");
  const capabilities = useConfigCapabilities();
  const language = useTutorialLanguage();
  const [params, setParams] = useSearchParams();
  const [library, setLibrary] = useState<TutorialLibrary | null>(null);
  const [entries, setEntries] = useState<TutorialEntry[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [device, setDevice] = usePreviewDevice();
  const supported = capabilities.status !== "ready" || capabilities.capabilities.tutorials;

  const load = useCallback(async () => {
    try {
      const next = await tutorialsApi.library();
      setLibrary(next);
      setError("");
      return next;
    } catch (reason) {
      setError(messageOf(reason));
      return null;
    }
  }, []);
  useEffect(() => {
    if (supported) void load();
  }, [load, supported]);
  useEffect(() => {
    if (!library) return;
    let current = true;
    void readEntries(library, language).then((next) => {
      if (!current) return;
      setEntries(next);
      // 已经排好的顺序不动，只把新的接上、没了的去掉。
      setOrder((held) => orderOf(next, { account: [...held, ...library.selection.account], key: library.selection.key }));
    });
    return () => {
      current = false;
    };
  }, [language, library]);

  const go = useCallback(
    (change: Record<string, string | null>) =>
      setParams((current) => {
        const query = new URLSearchParams(current);
        for (const [name, value] of Object.entries(change)) {
          if (value === null) query.delete(name);
          else query.set(name, value);
        }
        return query;
      }),
    [setParams],
  );

  const listed = useMemo(
    () => order.flatMap((id) => entries.find((entry) => entry.id === id) ?? []),
    [entries, order],
  );
  const current = listed.find((entry) => entry.id === params.get("id")) ?? listed[0];
  const selection = library?.selection;

  /** 先改屏幕上的，没存成再退回去。 */
  const save = async (change: Partial<TutorialSelection>, nextOrder = order) => {
    if (!library) return;
    const before = { library, order };
    setLibrary({ ...library, selection: { ...library.selection, ...change } });
    setOrder(nextOrder);
    try {
      const saved = await tutorialsApi.select(change);
      setLibrary((held) => held && { ...held, selection: saved });
    } catch (reason) {
      setLibrary(before.library);
      setOrder(before.order);
      notify({ type: "error", message: messageOf(reason) });
    }
  };
  const show = (id: string, audience: PortalAudience, on: boolean) => {
    if (!selection) return;
    const chosen = new Set(selection[audience]);
    if (on) chosen.add(id);
    else chosen.delete(id);
    void save({ [audience]: selectionFor(order, chosen, selection[audience]) });
  };
  const move = (id: string, by: 1 | -1) => {
    if (!selection) return;
    const next = [...order];
    const at = next.indexOf(id);
    next.splice(at, 1);
    next.splice(at + by, 0, id);
    void save(
      Object.fromEntries(
        AUDIENCES.map((audience) => [
          audience,
          selectionFor(next, new Set(selection[audience]), selection[audience]),
        ]),
      ),
      next,
    );
  };
  const remove = async (entry: TutorialEntry) => {
    const sure = await confirmDialog({
      variant: "danger",
      title: t("tutorials_page.remove_title", { title: entry.title }),
      description: t("tutorials_page.remove_desc"),
      confirmText: t("tutorials_page.remove"),
    });
    if (!sure) return;
    try {
      await tutorialsApi.remove(entry.id);
      notify({ type: "success", message: t("tutorials_page.removed") });
      go({ id: null });
      await load();
    } catch (reason) {
      notify({ type: "error", message: messageOf(reason) });
    }
  };

  // ── 写 ──
  const editing = params.get("edit");
  const from = params.get("new");
  const seed = useMemo<EditorSeed | null>(() => {
    if (!canWrite || !entries.length) return null;
    const own = entries.find((entry) => entry.id === editing && !entry.builtin);
    if (own) return { id: own.id, version: own.version, title: own.title, summary: own.summary, body: own.body };
    if (from === null) return null;
    const source = entries.find((entry) => entry.id === from);
    return source
      ? {
          title: source.builtin ? source.title : t("tutorials_page.copy_of", { title: source.title }).slice(0, library?.limits.title),
          summary: source.summary,
          body: source.body,
          basedOn: source.builtin ? source.id : undefined,
        }
      : { title: "", summary: "", body: t("tutorials_page.starter") };
  }, [canWrite, editing, entries, from, library?.limits.title, t]);

  if (seed && library) {
    return (
      <TutorialEditor
        key={seed.id ?? `new:${from}`}
        seed={seed}
        limits={library.limits}
        onClose={() => go({ edit: null, new: null })}
        onSave={async (draft) => {
          const saved = seed.id
            ? await tutorialsApi.change(seed.id, { ...draft, version: draft.version })
            : await tutorialsApi.create({ ...draft, based_on: seed.basedOn });
          await load();
          return saved;
        }}
        onSaved={(id) => {
          notify({ type: "success", message: t("tutorials_page.saved") });
          go({ edit: null, new: null, id });
        }}
        onConflict={async () => {
          const next = await load();
          return next?.items.find((item) => item.id === seed.id) ?? null;
        }}
        isConflict={(reason) =>
          reason instanceof ApiError && extractApiErrorCode(reason.payload) === "tutorial_changed"
        }
      />
    );
  }

  const position = current ? order.indexOf(current.id) : -1;
  return (
    <section className="flex min-h-0 flex-col">
      <PageHeader
        title={t("shell.nav_tutorials")}
        meta={<DocsLink page="admin/tutorials" />}
        description={
          <>
            {t("tutorials_page.description")}{" "}
            <Link to="/access/portal-settings" className="text-sn-accent-ink hover:underline">
              {t("tutorials_page.to_settings")}
            </Link>
          </>
        }
        actions={
          canWrite && library ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button variant="primary">
                  <Plus size={16} aria-hidden="true" />
                  {t("tutorials_page.create")}
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={6} className="min-w-56">
                  <DropdownMenu.Item onSelect={() => go({ new: BLANK })}>
                    <FileText size={16} aria-hidden="true" />
                    {t("tutorials_page.from_blank")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator />
                  {entries
                    .filter((entry) => (BUILTIN_TUTORIALS as readonly string[]).includes(entry.id))
                    .map((entry) => (
                      <DropdownMenu.Item key={entry.id} onSelect={() => go({ new: entry.id })}>
                        <Copy size={16} aria-hidden="true" />
                        {t("tutorials_page.from_builtin", { title: entry.title })}
                      </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : undefined
        }
      />

      {!supported ? (
        <EmptyState title={t("tutorials_page.unsupported")} description={t("tutorials_page.unsupported_hint")} />
      ) : error && !library ? (
        <Callout
          tone="danger"
          role="alert"
          actions={
            <Button size="sm" onClick={() => void load()}>
              {t("common.retry")}
            </Button>
          }
        >
          {error}
        </Callout>
      ) : !library || !current ? (
        <SkeletonSection />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[26rem_minmax(0,1fr)]">
          <TutorialList
            entries={listed}
            selection={library.selection}
            max={library.limits.selected}
            current={current.id}
            canWrite={canWrite}
            onPick={(id) => go({ id })}
            onShow={show}
          />
          <Surface className="flex min-w-0 flex-col overflow-hidden xl:sticky xl:top-4 xl:h-[calc(100dvh-9rem)]">
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <TutorialMark id={current.id} size={20} />
              <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-sn-label">{current.title}</h3>
              <PreviewDeviceSwitch value={device} onChange={setDevice} />
              {canWrite ? (
                <>
                  <Button onClick={() => go(current.builtin ? { new: current.id } : { edit: current.id })}>
                    {current.builtin ? <Copy size={16} aria-hidden="true" /> : <Pencil size={16} aria-hidden="true" />}
                    {t(current.builtin ? "tutorials_page.copy_to_edit" : "tutorials_page.edit")}
                  </Button>
                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <Button variant="ghost" aria-label={t("tutorials_page.more")}>
                        <MoreHorizontal size={16} aria-hidden="true" />
                      </Button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content align="end" sideOffset={6} className="min-w-44">
                        <DropdownMenu.Item disabled={position <= 0} onSelect={() => move(current.id, -1)}>
                          <ArrowUp size={16} aria-hidden="true" />
                          {t("tutorials_page.move_up")}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                          disabled={position >= order.length - 1}
                          onSelect={() => move(current.id, 1)}
                        >
                          <ArrowDown size={16} aria-hidden="true" />
                          {t("tutorials_page.move_down")}
                        </DropdownMenu.Item>
                        {current.builtin ? null : (
                          <>
                            <DropdownMenu.Item onSelect={() => go({ new: current.id })}>
                              <Copy size={16} aria-hidden="true" />
                              {t("tutorials_page.duplicate")}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item onSelect={() => void remove(current)}>
                              <Trash2 size={16} aria-hidden="true" />
                              {t("tutorials_page.remove")}
                            </DropdownMenu.Item>
                          </>
                        )}
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                </>
              ) : null}
            </div>
            <TutorialPreview
              key={`${current.id}:${current.version}`}
              title={current.title}
              summary={current.summary}
              body={current.body}
              device={device}
              className="min-h-0 flex-1 max-xl:max-h-[80dvh]"
            />
          </Surface>
        </div>
      )}
    </section>
  );
}
