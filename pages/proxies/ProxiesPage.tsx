import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRightLeft, CheckCircle2, Pencil, Plus, Share2, Trash2 } from "@code-proxy/ui/icons";
import { formatApiError } from "@code-proxy/api-client";
import { useCan } from "@app/providers/useCan";
import {
  NO_SHARING_CAPABILITY,
  type ResourceSharingCapability,
} from "@code-proxy/api-client/endpoints/resource-sharing";
import {
  egressStatusFor,
  proxiesApi,
  proxyIdKey,
  type ProxyCheckResult,
  type ProxyPoolEntry,
  type SharedProxyEntry,
} from "@code-proxy/api-client/endpoints/proxies";
import {
  Button,
  Callout,
  ConfirmModal,
  DataGrid,
  gridRowActionsColumn,
  GridRowActions,
  PageHeader,
  RefreshButton,
  Tag,
  useToast,
  type DataGridColumn,
  BusyIcon,
} from "@code-proxy/ui";
import {
  emptyProxyDraft,
  normalizeProxyCheckResultForDisplay,
  proxyEndpoint,
  proxyProtocol,
  readCachedProxyCheckState,
  slugifyProxyID,
  uniqueProxyID,
  validateProxyDraft,
  writeCachedProxyCheckState,
  type ProxyCheckState,
} from "@features/proxy-pool/proxy-utils";
import { SharingNoticeBadge } from "@features/resource-sharing";
import { ProxyEgressCell } from "./ProxyEgressCell";
import { ProxyFormModal, type ProxyFormField } from "./ProxyFormModal";
import { ProxyLatencyCell } from "./ProxyLatencyCell";
import { ProxySharingCell } from "./ProxySharingCell";
import { ProxySharingDialogs } from "./ProxySharingDialogs";
import { SharedProxiesSection } from "./SharedProxiesSection";
import { useEgressStatus } from "./useEgressStatus";
import { useProxySharing } from "./useProxySharing";

export function ProxiesPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const can = useCan();
  const canWrite = can("proxies.write");
  const canTest = can("proxies.test");
  const [entries, setEntries] = useState<ProxyPoolEntry[]>([]);
  const [loading, setLoading] = useState(true);
  // 读取失败写在表格里（给「重试」），不只弹一条会消失的提示。
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [draft, setDraft] = useState<ProxyPoolEntry>(() => emptyProxyDraft());
  const [editingID, setEditingID] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProxyPoolEntry | null>(null);
  const [formError, setFormError] = useState<ProxyFormField | null>(null);
  const [checkState, setCheckState] = useState<ProxyCheckState>(() => readCachedProxyCheckState());
  // 平台共享（租户视角）：只读的共享代理，以及自有代理里覆盖了共享条目、可以改用共享版本的那条。
  const [sharedEntries, setSharedEntries] = useState<SharedProxyEntry[]>([]);
  const [sharingCapability, setSharingCapability] =
    useState<ResourceSharingCapability>(NO_SHARING_CAPABILITY);
  const [switchTarget, setSwitchTarget] = useState<ProxyPoolEntry | null>(null);
  // 出口熔断：旧后端没有接口时整列不显示；节点关了熔断时也不显示，改为一行提示。第一次回答
  // 到达之前先占住这一列（见 useEgressStatus），免得它被表格排到最后。
  const {
    listing: egressListing,
    known: egressKnown,
    refresh: refreshEgress,
  } = useEgressStatus();
  const showEgressColumn = !egressKnown || (egressListing.supported && egressListing.enabled);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => a.name.localeCompare(b.name)),
    [entries],
  );
  const overriddenSharedKeys = useMemo(
    () =>
      new Set(sharedEntries.filter((entry) => entry.overridden).map((entry) => proxyIdKey(entry.id))),
    [sharedEntries],
  );

  const storeCheckResult = useCallback(
    (id: string, result: ProxyCheckResult) => {
      const normalized = normalizeProxyCheckResultForDisplay(t, result);
      setCheckState((prev) => {
        const next = { ...prev, [id]: normalized };
        writeCachedProxyCheckState(next);
        return next;
      });
    },
    [t],
  );

  // 按 ID 在服务端检测：自有代理和平台共享代理都一样（共享代理的地址不下发到面板）。
  const refreshCheckResults = useCallback(
    async (ids: string[]) => {
      // 没有检测权限时不自动测延迟：每条都会被拒绝，整列变成一片「失败」。
      if (!ids.length || !canTest) return;

      setCheckState((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = { ...next[id], checking: true };
        }
        return next;
      });

      await Promise.all(
        ids.map(async (id) => {
          try {
            const result = await proxiesApi.check({ id });
            storeCheckResult(id, result);
          } catch (error) {
            const formatted = formatApiError(error, t, t("common.error"));
            storeCheckResult(id, {
              ok: false,
              code: formatted.code,
              errorSummary: formatted.title,
              errorDetail: formatted.detail,
              suggestion: formatted.suggestion,
              message: formatted.title,
            });
          }
        }),
      );
    },
    [canTest, storeCheckResult, t],
  );

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const listing = await proxiesApi.listWithSharing();
      setLoadError(null);
      setEntries(listing.items);
      setSharedEntries(listing.sharedItems);
      setSharingCapability(listing.sharing);
      // 被本租户同 ID 代理覆盖的共享条目不测：按 ID 检测测到的会是自有那条。
      void refreshCheckResults([
        ...listing.items.map((entry) => entry.id),
        ...listing.sharedItems.filter((entry) => !entry.overridden).map((entry) => entry.id),
      ]);
    } catch (error) {
      setLoadError(formatApiError(error, t, t("common.error")).summary);
    } finally {
      setLoading(false);
    }
  }, [refreshCheckResults, t]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const closeModal = useCallback(() => {
    setEditingID(null);
    setDraft(emptyProxyDraft());
    setFormError(null);
  }, []);

  const openCreate = useCallback(() => {
    setEditingID("");
    setDraft(emptyProxyDraft());
    setFormError(null);
  }, []);

  const openEdit = useCallback((entry: ProxyPoolEntry) => {
    setEditingID(entry.id);
    setDraft({ ...entry });
    setFormError(null);
  }, []);

  const saveDraft = async () => {
    const invalidField = validateProxyDraft(draft);
    if (invalidField) {
      // 错误就地标在对应输入框下（ProxyFormModal），不再只弹 toast。
      setFormError(invalidField === "name" ? "name" : "url");
      return;
    }

    const baseID = draft.id.trim() || slugifyProxyID(draft.name, draft.url);
    const normalized: ProxyPoolEntry = {
      ...draft,
      id: editingID ? editingID : uniqueProxyID(baseID, entries, editingID),
      name: draft.name.trim(),
      url: draft.url.trim(),
      description: draft.description?.trim() ?? "",
      enabled: draft.enabled,
    };

    setSaving(true);
    try {
      if (editingID) {
        await proxiesApi.update(editingID, {
          name: normalized.name,
          url: normalized.url,
          enabled: normalized.enabled,
          description: normalized.description,
        });
        setEntries((prev) => prev.map((entry) => (entry.id === editingID ? normalized : entry)));
        setCheckState((prev) => {
          const next = { ...prev };
          delete next[editingID];
          writeCachedProxyCheckState(next);
          return next;
        });
        void refreshCheckResults([normalized.id]);
      } else {
        // 整表替换只提交自有条目：平台共享的代理不在 entries 里，混进来就会被复制成本租户的一份。
        const nextEntries = [...entries, normalized];
        await proxiesApi.saveAll(nextEntries);
        setEntries(nextEntries);
        void refreshCheckResults([normalized.id]);
      }
      notify({ type: "success", message: t("proxies.saved") });
      closeModal();
    } catch (error) {
      notify({
        type: "error",
        message: formatApiError(error, t, t("common.error")).summary,
      });
    } finally {
      setSaving(false);
    }
  };

  // 从本租户的代理池里删掉一条自有代理（整表替换，只提交自有条目）。成功返回 true，失败时
  // 弹窗保持打开。删除和「改用平台共享」都走这里，区别只在提示文案。
  const removeOwnEntry = useCallback(
    async (id: string, successMessage: string) => {
      const nextEntries = entries.filter((entry) => entry.id !== id);
      setDeleting(true);
      try {
        await proxiesApi.saveAll(nextEntries);
        setEntries(nextEntries);
        setCheckState((prev) => {
          const next = { ...prev };
          delete next[id];
          writeCachedProxyCheckState(next);
          return next;
        });
        notify({ type: "success", message: successMessage });
        return true;
      } catch (error) {
        notify({
          type: "error",
          message: formatApiError(error, t, t("common.error")).summary,
        });
        return false;
      } finally {
        setDeleting(false);
      }
    },
    [entries, notify, t],
  );

  const checkEntry = useCallback(
    async (entry: { id: string }) => {
      await refreshCheckResults([entry.id]);
    },
    [refreshCheckResults],
  );
  const checkSharedEntry = useCallback(
    (entry: SharedProxyEntry) => void checkEntry(entry),
    [checkEntry],
  );

  const proxySharing = useProxySharing({ capability: sharingCapability, reload: loadEntries });
  const { manageable: sharingManageable, openAdopt, openSharing } = proxySharing;
  const sharingTenantNames = proxySharing.tenants.names;
  // 只有系统租户的条目会带共享信息；非平台管理员也能看到共享状态，但没有任何编辑入口。
  const showSharingColumn =
    sharingCapability.supported &&
    (sharingManageable || entries.some((entry) => entry.sharing || entry.overriddenBy));
  const switchSharedEntry = switchTarget
    ? sharedEntries.find((entry) => proxyIdKey(entry.id) === proxyIdKey(switchTarget.id))
    : undefined;
  const switchBlocked = switchSharedEntry ? !switchSharedEntry.enabled : false;

  const columns = useMemo<DataGridColumn<ProxyPoolEntry>[]>(
    () => [
      {
        id: "name",
        skeleton: "two-line",
        header: t("proxies.name"),
        width: 184,
        minWidth: 144,
        grow: 0.8,
        cell: (entry) => (
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="truncate leading-5 font-semibold text-sn-label">{entry.name}</p>
              {overriddenSharedKeys.has(proxyIdKey(entry.id)) ? (
                <SharingNoticeBadge
                  label={t("proxies.overrides_shared_badge")}
                  tooltip={t("proxies.overrides_shared_tooltip")}
                  testId="proxy-overrides-shared"
                />
              ) : null}
            </div>
            <p className="truncate text-xs leading-4 text-sn-label3">
              <span className="font-mono leading-none">{entry.id}</span>
            </p>
          </div>
        ),
      },
      {
        id: "endpoint",
        header: t("proxies.endpoint_label"),
        width: 248,
        minWidth: 220,
        grow: 1.2,
        cell: (entry) => (
          <div className="flex min-w-0 items-center gap-2">
            <Tag>{proxyProtocol(entry.url)}</Tag>
            <span className="min-w-0 truncate text-xs leading-4 text-sn-label2">
              <span className="font-mono leading-none">{proxyEndpoint(entry)}</span>
            </span>
          </div>
        ),
      },
      {
        id: "status",
        header: t("proxies.latency"),
        width: 108,
        minWidth: 96,
        cell: (entry) => <ProxyLatencyCell result={checkState[entry.id]} />,
      },
      ...(showEgressColumn
        ? [
            {
              id: "egress",
              header: t("proxies.egress_column"),
              width: 144,
              minWidth: 120,
              // 停用的代理不承载流量（选它的账号会回落到别的出口），没有熔断可言。
              cell: (entry: ProxyPoolEntry) =>
                entry.enabled ? (
                  <ProxyEgressCell
                    known={egressKnown}
                    status={egressStatusFor(egressListing, entry.id, false)}
                  />
                ) : (
                  <span className="text-xs text-sn-label3">--</span>
                ),
            },
          ]
        : []),
      ...(showSharingColumn
        ? [
            {
              id: "sharing",
              header: t("resource_sharing.column"),
              width: 144,
              minWidth: 120,
              cell: (entry: ProxyPoolEntry) => (
                <ProxySharingCell
                  entry={entry}
                  tenantNames={sharingTenantNames}
                  onAdopt={sharingManageable ? openAdopt : undefined}
                />
              ),
            },
          ]
        : []),
      {
        id: "description",
        header: t("proxies.remark_label"),
        width: 160,
        minWidth: 108,
        grow: 1,
        cell: (entry) => (
          <p className="truncate text-xs text-sn-label2">
            {entry.description || "--"}
          </p>
        ),
      },
      ...(canWrite || canTest || sharingManageable
        ? [
      {
        id: "actions",
        header: t("proxies.actions"),
        ...gridRowActionsColumn(sharingManageable ? 4 : canWrite ? 3 : 1),
        cell: (entry: ProxyPoolEntry) => {
          const result = checkState[entry.id];
          return (
            <GridRowActions
              // 普通租户三个（检测、编辑、删除）；平台管理员多出共享、切换时最多平铺四个，再多收进「更多」。
              maxInline={4}
              moreLabel={t("common.more_actions")}
              actions={[
                {
                  key: "check",
                  label: t("proxies.check_label", { name: entry.name }),
                  icon: result?.checking ? <BusyIcon /> : <CheckCircle2 />,
                  disabled: result?.checking,
                  visible: canTest,
                  onClick: () => void checkEntry(entry),
                },
                {
                  key: "edit",
                  label: t("proxies.edit_label", { name: entry.name }),
                  icon: <Pencil />,
                  visible: canWrite,
                  onClick: () => openEdit(entry),
                },
                {
                  key: "sharing",
                  label: t("proxies.sharing_label", { name: entry.name }),
                  icon: <Share2 />,
                  visible: sharingManageable,
                  onClick: () => openSharing(entry),
                },
                {
                  key: "switch",
                  label: t("proxies.switch_label", { name: entry.name }),
                  icon: <ArrowRightLeft />,
                  // 只有被覆盖的共享代理才有：不留空位，留了每行就多一个位置，删除会被挤进「更多」。
                  visible: canWrite && overriddenSharedKeys.has(proxyIdKey(entry.id)),
                  onClick: () => setSwitchTarget(entry),
                },
                {
                  key: "delete",
                  label: t("proxies.delete_label", { name: entry.name }),
                  icon: <Trash2 />,
                  destructive: true,
                  visible: canWrite,
                  onClick: () => setDeleteTarget(entry),
                },
              ]}
            />
          );
        },
      },
          ]
        : []),
    ],
    [
      canTest,
      canWrite,
      checkEntry,
      checkState,
      egressKnown,
      egressListing,
      openAdopt,
      openEdit,
      openSharing,
      overriddenSharedKeys,
      sharingManageable,
      sharingTenantNames,
      showEgressColumn,
      showSharingColumn,
      t,
    ],
  );


  // 有平台共享分区时改成随内容流动：两张表都按内容定高、整页滚动。钉满一屏的写法会让自有表
  // 吃掉所有剩余高度，几条自有代理下面空出一大片，共享分区却被挤到最底下。
  const hasSharedSection = sharedEntries.length > 0;

  return (
    // 钉满一屏时页面根 md:overflow-hidden，裁剪框就是它的内边距盒：页头的描边按钮贴着上沿，
    // 画在盒外的 1px 描边整条被裁掉（2026-11-09「刷新」只剩两个上角）。四边各让出 4px
    // （-m-1 p-1）：内容位置不变，描边和键盘焦点框（2px + 2px 偏移）都落在裁剪框里。
    <div
      data-page-fill={hasSharedSection ? undefined : "always"}
      className={
        hasSharedSection
          ? "flex flex-col gap-4"
          : "flex min-h-0 flex-1 flex-col md:-m-1 md:overflow-hidden md:p-1"
      }
    >
      <PageHeader
        title={t("shell.nav_proxies")}
        description={t("proxies.description")}
        actions={
          <>
            <RefreshButton
              onClick={() => {
                void loadEntries();
                void refreshEgress();
              }}
              busy={loading}
            />
            {canWrite ? (
              <Button onClick={openCreate} variant="primary">
                <Plus size={16} />
                {t("proxies.add")}
              </Button>
            ) : null}
          </>
        }
      />

      {egressListing.supported && !egressListing.enabled ? (
        <Callout tone="warning" className="mb-4">
          {t("proxies.egress_disabled_notice")}
        </Callout>
      ) : null}

      {/* 没有共享分区时表格铺满剩余高度（加载、空、行少行多同一个框）；有共享分区时整页随内容
          流动，两张表都按行数收高，自有表最高六成屏高，两张表都留在一屏里。 */}
      <div className={hasSharedSection ? "flex flex-col" : "flex min-h-0 flex-1 flex-col"}>
        <DataGrid<ProxyPoolEntry>
          id="proxy-pool"
          label={t("proxies.table_caption")}
          fill={!hasSharedSection}
          fitColumns
          maxHeight={hasSharedSection ? "60vh" : undefined}
          rows={sortedEntries}
          columns={columns}
          rowKey={(entry) => entry.id}
          loading={loading}
          error={loadError}
          onRetry={() => void loadEntries()}
          empty={{ title: t("proxies.empty_title") }}
        />
      </div>

      {/* 租户视角：平台共享给本租户的代理，只读；和上面同为页面级分区，不再套卡片。 */}
      {hasSharedSection ? (
        <SharedProxiesSection
          entries={sharedEntries}
          checkState={checkState}
          onCheck={canTest ? checkSharedEntry : undefined}
          egress={showEgressColumn ? { listing: egressListing, known: egressKnown } : undefined}
        />
      ) : null}

      <ProxyFormModal
        open={editingID !== null}
        editing={Boolean(editingID)}
        draft={draft}
        setDraft={setDraft}
        error={formError}
        onClearError={() => setFormError(null)}
        saving={saving}
        onSubmit={() => void saveDraft()}
        onClose={closeModal}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("proxies.delete_title")}
        description={t("proxies.delete_lead")}
        subject={deleteTarget ? <ProxySubject entry={deleteTarget} /> : null}
        consequences={[
          deleteTarget && overriddenSharedKeys.has(proxyIdKey(deleteTarget.id))
            ? t("proxies.delete_consequence_shared")
            : t("proxies.delete_consequence_bindings"),
          // 系统租户删除已共享的代理：被授权租户里选用它的账号也一起失去它。
          ...(deleteTarget?.sharing ? [t("proxies.delete_consequence_granted")] : []),
        ]}
        confirmText={t("proxies.delete_confirm")}
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          void removeOwnEntry(deleteTarget.id, t("proxies.deleted")).then((removed) => {
            if (removed) setDeleteTarget(null);
          });
        }}
      />

      {/* 租户视角：删掉覆盖了平台共享代理的那条自有代理，账号按 ID 引用，自动改用共享版本。 */}
      <ConfirmModal
        open={switchTarget !== null}
        variant="warning"
        icon={<ArrowRightLeft />}
        title={t("proxies.switch_title", { name: switchTarget?.name ?? "" })}
        description={t("proxies.switch_lead")}
        subject={switchTarget ? <ProxySubject entry={switchTarget} /> : null}
        consequences={[
          t("proxies.switch_consequence_delete"),
          t("proxies.switch_consequence_accounts"),
        ]}
        confirmText={t("proxies.switch_confirm")}
        confirmDisabled={switchBlocked}
        busy={deleting}
        onClose={() => setSwitchTarget(null)}
        onConfirm={() => {
          if (!switchTarget) return;
          const target = switchTarget;
          void removeOwnEntry(target.id, t("proxies.switch_done", { name: target.name })).then(
            (removed) => {
              if (!removed) return;
              setSwitchTarget(null);
              // 共享分区的「已被覆盖」标记与延迟检测以服务端为准，重新拉一次。
              void loadEntries();
            },
          );
        }}
      >
        {switchBlocked ? (
          <Callout tone="warning">{t("proxies.switch_blocked_disabled")}</Callout>
        ) : null}
      </ConfirmModal>

      <ProxySharingDialogs sharing={proxySharing} />
    </div>
  );
}

/** 确认框里的对象卡片：名称 + 协议 · 主机（不显示账号密码）。 */
function ProxySubject({ entry }: { entry: ProxyPoolEntry }) {
  return (
    <span className="flex min-w-0 items-center justify-between gap-3">
      <span className="truncate font-medium">{entry.name}</span>
      <span className="shrink-0 font-mono text-xs text-sn-label3">
        {proxyProtocol(entry.maskedUrl || entry.url)} · {proxyEndpoint(entry)}
      </span>
    </span>
  );
}
