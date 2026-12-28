import { useCallback, useEffect, useMemo, useState, type MutableRefObject, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "@code-proxy/ui/icons";
import { useTranslation } from "react-i18next";
import type { ChannelGroupChannelDetail } from "@code-proxy/api-client/endpoints/channel-groups";
import {
  NO_ROUTING_CONFIG_SUPPORT,
  type RoutingConfigSupport,
} from "@code-proxy/api-client/endpoints/routing-config";
import type {
  RoutingChannelGroupEntry,
  VisualConfigValues,
} from "@features/visual-config-editor";
import { schedulingFromStrategy } from "@features/visual-config-editor";
import {
  Button,
  ConfirmModal,
  DataGrid,
  GRID_WIDTH,
  GridRowActions,
  HoverTooltip,
  OverflowTooltip,
  StatusTag,
  Tag,
  TooltipChip,
  gridRowActionsColumn,
  type DataGridColumn,
} from "@code-proxy/ui";
import type { RoutingModelLoadResult } from "./types";
import { schedulingLabel, summarizeList, summarizePriorityMode } from "./routingHelpers";
import { RoutingIssueModal } from "./RoutingIssueModal";
import { GroupEditorModal } from "./GroupEditorModal";
import { STALE_ROW_TINT, useGroupDraftEditor } from "./useGroupDraftEditor";

export type { RoutingModelOption } from "./types";

export function RoutingConfigEditor({
  title,
  headerActions,
  hideHeader = false,
  loading = false,
  createActionRef,
  values,
  disabled,
  modelGateSupport = NO_ROUTING_CONFIG_SUPPORT,
  availableChannels,
  availableChannelDetails = {},
  availableChannelDetailsByGroup = {},
  onRefreshAvailableChannels,
  loadModelsForChannels,
  onChange,
}: {
  title?: string;
  /** Tools shown next to「新增分组」, such as the routing simulator. */
  headerActions?: ReactNode;
  /** When the parent renders PageHeader, hide this component's inline header row. */
  hideHeader?: boolean;
  /** 还没读到配置：表格画占位行，不先摆一行「系统默认」充数。 */
  loading?: boolean;
  /** Exposes openCreateGroup to a parent PageHeader primary button. */
  createActionRef?: MutableRefObject<(() => void) | null>;
  values: VisualConfigValues;
  disabled?: boolean;
  /** What the backend stores for channel groups: model gates and distributions (routing-config capabilities). */
  modelGateSupport?: RoutingConfigSupport;
  availableChannels: string[];
  availableChannelDetails?: Record<string, ChannelGroupChannelDetail>;
  availableChannelDetailsByGroup?: Record<string, Record<string, ChannelGroupChannelDetail>>;
  onRefreshAvailableChannels?: () => Promise<void> | void;
  loadModelsForChannels?: (
    channels: string[],
    groupName?: string,
  ) => Promise<RoutingModelLoadResult[]>;
  onChange: (values: Partial<VisualConfigValues>) => void | boolean | Promise<void | boolean>;
}) {
  const { t } = useTranslation();
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<RoutingChannelGroupEntry | null>(null);
  const [issueGroup, setIssueGroup] = useState<RoutingChannelGroupEntry | null>(null);

  const editor = useGroupDraftEditor({
    values,
    modelGateSupport,
    availableChannels,
    availableChannelDetails,
    availableChannelDetailsByGroup,
    onRefreshAvailableChannels,
    loadModelsForChannels,
    onChange,
  });

  useEffect(() => {
    if (!createActionRef) return;
    createActionRef.current = editor.openCreateGroup;
    return () => {
      createActionRef.current = null;
    };
  }, [createActionRef, editor.openCreateGroup]);

  const issueStaleChannels = useMemo(
    () => (issueGroup ? (editor.staleChannelsByGroup.get(issueGroup.id) ?? []) : []),
    [editor.staleChannelsByGroup, issueGroup],
  );

  const confirmRemoveRoutingGroup = useCallback(() => {
    if (!deleteGroupTarget) return;
    editor.removeRoutingGroup(deleteGroupTarget.id);
    setDeleteGroupTarget(null);
  }, [deleteGroupTarget, editor]);

  const groupColumns = useMemo<DataGridColumn<RoutingChannelGroupEntry>[]>(
    () => [
      {
        id: "name",
        header: t("channel_groups_page.table_group"),
        pin: "start",
        width: 200,
        minWidth: 200,
        cell: (group, { rowIndex }) => {
          const name = group.system
            ? t("channel_groups_page.system_default_route")
            : group.name.trim() || t("visual_config.group_n", { n: rowIndex + 1 });
          return (
            <OverflowTooltip content={name} className="block min-w-0">
              <span className="block truncate whitespace-nowrap font-medium">{name}</span>
            </OverflowTooltip>
          );
        },
      },
      {
        id: "description",
        header: t("channel_groups_page.description_label"),
        width: 168,
        minWidth: 120,
        grow: 0.2,
        cell: (group) => {
          const description = group.system
            ? t("channel_groups_page.system_default_route_description")
            : group.description.trim() || t("channel_groups_page.no_description");
          return (
            <OverflowTooltip content={description} className="block min-w-0">
              <span className="block truncate whitespace-nowrap text-sn-label3">{description}</span>
            </OverflowTooltip>
          );
        },
      },
      {
        id: "channelCount",
        skeleton: "pill",
        header: t("channel_groups_page.table_channel_count"),
        align: "start",
        width: 110,
        minWidth: 92,
        cell: (group) => {
          if (group.system) {
            return (
              <Tag className="max-w-full overflow-hidden">
                <span className="min-w-0 truncate">{t("channel_groups_page.default_pool_label")}</span>
              </Tag>
            );
          }
          const channels = editor.resolveGroupChannels(group);
          return (
            <Tag className="min-w-6 justify-center px-1.5 colorful:bg-sky-50 colorful:text-sky-700 colorful:dark:bg-sky-900/30 colorful:dark:text-sky-300">
              {channels.length}
            </Tag>
          );
        },
      },
      {
        id: "status",
        header: t("channel_groups_page.table_status"),
        width: GRID_WIDTH.status,
        minWidth: 92,
        cell: (group) => {
          const staleChannels = editor.staleChannelsByGroup.get(group.id) ?? [];
          if (staleChannels.length === 0) {
            return (
              <StatusTag tone="ok" className="max-w-full overflow-hidden">
                <span className="min-w-0 truncate">{t("channel_groups_page.status_normal")}</span>
              </StatusTag>
            );
          }
          return (
            <button
              type="button"
              onClick={() => setIssueGroup(group)}
              disabled={disabled}
              title={t("channel_groups_page.view_issue_reason")}
              className="sn-tag sn-bad cursor-pointer transition-[filter,box-shadow] hover:brightness-95 focus-visible:border-sn-focus focus-visible:shadow-[0_0_0_3px_var(--sn-ring)] focus-visible:outline-none disabled:opacity-40"
            >
              <i aria-hidden="true" />
              <span>{t("channel_groups_page.status_invalid")}</span>
            </button>
          );
        },
      },
      {
        id: "defaultScope",
        skeleton: "pill",
        header: t("channel_groups_page.table_default_scope"),
        headerHint: t("channel_groups_page.table_default_scope_tooltip"),
        width: 120,
        minWidth: 108,
        cell: (group) => {
          if (group.system) {
            return (
              <Tag className="max-w-full overflow-hidden">
                <span className="min-w-0 truncate">{t("channel_groups_page.system_default_route")}</span>
              </Tag>
            );
          }
          return group.excludeFromDefault ? (
            <StatusTag tone="warn" dot={false} className="max-w-full overflow-hidden">
              <span className="min-w-0 truncate">{t("channel_groups_page.default_scope_isolated")}</span>
            </StatusTag>
          ) : (
            <Tag className="max-w-full overflow-hidden">
              <span className="min-w-0 truncate">{t("channel_groups_page.default_scope_included")}</span>
            </Tag>
          );
        },
      },
      {
        id: "channels",
        skeleton: "text",
        header: t("channel_groups_page.table_channels"),
        width: 116,
        minWidth: 96,
        grow: 0.2,
        cell: (group) => {
          if (group.system) {
            return (
              <Tag className="max-w-full overflow-hidden">
                <span className="min-w-0 truncate">{t("channel_groups_page.default_pool_label")}</span>
              </Tag>
            );
          }
          const channels = editor.resolveGroupChannels(group);
          const names = channels.map((channel) => channel.name.trim()).filter(Boolean);
          if (names.length === 0) {
            return <span className="text-sn-label3">{t("channel_groups_page.none")}</span>;
          }
          return (
            <HoverTooltip
              className="block min-w-0"
              content={
                <div className="flex max-w-xs flex-wrap gap-1.5">
                  {channels.map((channel) => (
                    <TooltipChip key={channel.id}>
                      {channel.name}
                      {channel.priority.trim()
                        ? ` · ${t("channel_groups_page.priority_short", {
                            value: channel.priority.trim(),
                          })}`
                        : ""}
                    </TooltipChip>
                  ))}
                </div>
              }
            >
              <span className="block min-w-0 truncate whitespace-nowrap text-sn-label2">
                {summarizeList(names, t("channel_groups_page.more_suffix"))}
              </span>
            </HoverTooltip>
          );
        },
      },
      {
        id: "priorityMode",
        header: t("channel_groups_page.table_priority_mode"),
        width: 172,
        minWidth: 100,
        grow: 0.6,
        cell: (group) => {
          // The distribution and the weights are independent facts, so both are
          // shown. The old column hid weights entirely for sticky/fill-first
          // groups, which is exactly where a mis-set weight did the most damage.
          const scheduling = group.scheduling ?? schedulingFromStrategy(group.strategy);
          const weights = summarizePriorityMode(
            editor.resolveGroupChannels(group),
            "",
            t("channel_groups_page.priority_short"),
          );
          const summary = weights
            ? `${schedulingLabel(t, scheduling)} · ${weights}`
            : schedulingLabel(t, scheduling);
          return (
            <OverflowTooltip content={summary} className="block min-w-0">
              <span className="block truncate whitespace-nowrap text-sn-label2">{summary}</span>
            </OverflowTooltip>
          );
        },
      },
      {
        id: "routes",
        header: t("channel_groups_page.table_routes"),
        width: 90,
        minWidth: 88,
        cell: (group) => {
          if (group.system) {
            return (
              <span className="text-sn-label">
                <span className="font-mono leading-none">/</span>
              </span>
            );
          }
          const routes = editor.routesByGroup.get(group.name.trim().toLowerCase()) ?? [];
          const routePaths = routes.map((route) => route.path.trim()).filter(Boolean);
          if (routePaths.length === 0) {
            return <span className="text-sn-label3">{t("channel_groups_page.none")}</span>;
          }
          return (
            <HoverTooltip
              className="block min-w-0"
              content={
                <div className="flex max-w-xs flex-wrap gap-1.5">
                  {routePaths.map((path) => (
                    <TooltipChip key={path} mono>
                      {path}
                    </TooltipChip>
                  ))}
                </div>
              }
            >
              <span className="block min-w-0 truncate whitespace-nowrap text-sn-label2">
                {summarizeList(routePaths, t("channel_groups_page.more_suffix"))}
              </span>
            </HoverTooltip>
          );
        },
      },
      {
        id: "actions",
        header: t("common.action"),
        ...gridRowActionsColumn(2),
        cell: (group) => (
          <GridRowActions
            actions={[
              {
                key: "edit",
                label: t("channel_groups_page.edit_group"),
                icon: <Pencil />,
                disabled,
                onClick: () => editor.openEditGroup(group),
              },
              {
                key: "delete",
                label: t("visual_config.delete_group"),
                icon: <Trash2 />,
                destructive: true,
                unavailable: group.system,
                disabled,
                onClick: () => setDeleteGroupTarget(group),
              },
            ]}
          />
        ),
      },
    ],
    [
      disabled,
      editor.openEditGroup,
      editor.resolveGroupChannels,
      editor.routesByGroup,
      editor.staleChannelsByGroup,
      t,
    ],
  );

  return (
    <>
      <div className="space-y-3 md:flex md:min-h-0 md:flex-1 md:flex-col">
        {hideHeader ? null : (
          <div className="flex flex-wrap items-center justify-between gap-3 md:shrink-0">
            {title ? (
              <h3 className="text-base font-semibold tracking-tight text-sn-label">{title}</h3>
            ) : (
              <span aria-hidden="true" />
            )}
            <div className="flex flex-wrap items-center gap-2">
              {headerActions}
              <Button variant="primary" onClick={editor.openCreateGroup} disabled={disabled}>
                <Plus size={16} />
                {t("channel_groups_page.add_group")}
              </Button>
            </div>
          </div>
        )}

        {/* 行底色走 DataGrid 的 --grid-bg：悬停、选中色在它之上照常叠加，冻结列也跟着变色。 */}
        <DataGrid<RoutingChannelGroupEntry>
          fill
          fitColumns
          id="routing-channel-groups"
          rows={loading ? [] : editor.displayGroups}
          loading={loading}
          columns={groupColumns}
          rowKey={(group) => group.id}
          label={t("channel_groups_page.table_group")}
          empty={{ title: t("channel_groups_page.empty_groups") }}
          rowClassName={(group) =>
            group.system
              ? "[--grid-bg:var(--sn-fill-subtle)]"
              : (editor.staleChannelsByGroup.get(group.id)?.length ?? 0) > 0
                ? STALE_ROW_TINT
                : undefined
          }
        />
      </div>

      <RoutingIssueModal
        open={issueGroup !== null}
        groupName={issueGroup?.name.trim() || t("channel_groups_page.unnamed_group")}
        staleChannels={issueGroup ? issueStaleChannels : []}
        disabled={disabled}
        onClose={() => setIssueGroup(null)}
        onCleanup={() => {
          const group = issueGroup;
          setIssueGroup(null);
          if (group) editor.openEditGroup(group, { notifyStale: false });
        }}
      />

      <GroupEditorModal
        open={editor.groupEditorOpen}
        groupEditorId={editor.groupEditorId}
        editingSystemDefaultGroup={editor.editingSystemDefaultGroup}
        groupDraft={editor.groupDraft}
        setGroupDraft={editor.setGroupDraft}
        groupEditorTab={editor.groupEditorTab}
        setGroupEditorTab={editor.setGroupEditorTab}
        groupSaving={editor.groupSaving}
        groupDraftError={editor.groupDraftError}
        disabled={disabled}
        modelGateSupport={modelGateSupport}
        availableChannels={availableChannels}
        availableChannelDetails={availableChannelDetails}
        tagOptions={editor.tagOptions}
        selectedChannelValues={editor.selectedChannelValues}
        selectedTagValues={editor.selectedTagValues}
        resolvedDraftChannels={editor.resolvedDraftChannels}
        resolvedDraftChannelValues={editor.resolvedDraftChannelValues}
        primaryRoute={editor.primaryRoute}
        draftStaleChannels={editor.draftStaleChannels}
        draftStaleChannelIds={editor.draftStaleChannelIds}
        modelOptions={editor.modelOptions}
        modelsLoading={editor.modelsLoading}
        modelsError={editor.modelsError}
        getChannelDetail={editor.getChannelDetail}
        onClose={editor.closeGroupEditor}
        onSave={editor.saveGroupDraft}
        onUpdatePrimaryRoute={editor.updatePrimaryRoute}
        onUpdateDraftChannels={editor.updateDraftChannels}
        onUpdateDraftTags={editor.updateDraftTags}
        onUpdateDraftChannelPriority={editor.updateDraftChannelPriority}
        onRemoveDraftChannel={editor.removeDraftChannel}
        onUpdateDraftModels={editor.updateDraftModels}
      />

      <ConfirmModal
        open={deleteGroupTarget !== null}
        title={t("channel_groups_page.delete_group_title")}
        description={t("channel_groups_page.delete_group_desc", {
          group: deleteGroupTarget?.name.trim() || t("channel_groups_page.unnamed_group"),
          count:
            deleteGroupTarget === null
              ? 0
              : (editor.routesByGroup.get(deleteGroupTarget.name.trim().toLowerCase()) ?? []).length,
        })}
        confirmText={t("channel_groups_page.delete_group_confirm")}
        onClose={() => setDeleteGroupTarget(null)}
        onConfirm={confirmRemoveRoutingGroup}
      />
    </>
  );
}
