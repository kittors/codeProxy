import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pencil, Plus, Trash2, TriangleAlert } from "@code-proxy/ui/icons";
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
  GridRowActions,
  HoverTooltip,
  OverflowTooltip,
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
        width: 128,
        minWidth: 104,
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
        width: 128,
        minWidth: 96,
        grow: 0.5,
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
        header: t("channel_groups_page.table_channel_count"),
        align: "center",
        width: 108,
        cell: (group) => {
          if (group.system) {
            return (
              <span className="inline-flex min-w-0 items-center truncate whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]">
                {t("channel_groups_page.default_pool_label")}
              </span>
            );
          }
          const channels = editor.resolveGroupChannels(group);
          return (
            <span className="inline-flex h-5 min-w-[24px] items-center justify-center rounded-md px-1.5 text-xs font-semibold tabular-nums bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07] colorful:bg-sky-50 colorful:text-sky-700 colorful:dark:bg-sky-900/30 colorful:dark:text-sky-300">
              {channels.length}
            </span>
          );
        },
      },
      {
        id: "status",
        header: t("channel_groups_page.table_status"),
        width: 88,
        cell: (group) => {
          const staleChannels = editor.staleChannelsByGroup.get(group.id) ?? [];
          if (staleChannels.length === 0) {
            return (
              <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {t("channel_groups_page.status_normal")}
              </span>
            );
          }
          return (
            <button
              type="button"
              onClick={() => setIssueGroup(group)}
              disabled={disabled}
              title={t("channel_groups_page.view_issue_reason")}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2 py-1 text-xs font-semibold text-rose-700 transition-[background-color,box-shadow] hover:bg-rose-500/15 focus-visible:border-sn-focus focus-visible:shadow-[0_0_0_3px_var(--sn-ring)] focus-visible:outline-none disabled:opacity-40 dark:text-rose-300"
            >
              <TriangleAlert size={14} />
              <span>{t("channel_groups_page.status_invalid")}</span>
            </button>
          );
        },
      },
      {
        id: "defaultScope",
        header: t("channel_groups_page.table_default_scope"),
        headerHint: t("channel_groups_page.table_default_scope_tooltip"),
        width: 96,
        cell: (group) => {
          if (group.system) {
            return (
              <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]">
                {t("channel_groups_page.system_default_route")}
              </span>
            );
          }
          return group.excludeFromDefault ? (
            <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
              {t("channel_groups_page.default_scope_isolated")}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]">
              {t("channel_groups_page.default_scope_included")}
            </span>
          );
        },
      },
      {
        id: "channels",
        header: t("channel_groups_page.table_channels"),
        width: 128,
        minWidth: 96,
        cell: (group) => {
          if (group.system) {
            return (
              <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]">
                {t("channel_groups_page.default_pool_label")}
              </span>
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
        width: 196,
        minWidth: 168,
        grow: 1,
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
        width: 128,
        minWidth: 96,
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
        <div className="flex flex-wrap items-center justify-between gap-3 md:shrink-0">
          {title ? (
            <h3 className="text-base font-semibold tracking-tight text-sn-label">{title}</h3>
          ) : (
            <span aria-hidden="true" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
            <Button variant="primary" size="sm" onClick={editor.openCreateGroup} disabled={disabled}>
              <Plus size={14} />
              {t("channel_groups_page.add_group")}
            </Button>
          </div>
        </div>

        {/* 行底色走 DataGrid 的 --grid-bg：悬停、选中色在它之上照常叠加，冻结列也跟着变色。 */}
        <DataGrid<RoutingChannelGroupEntry>
          fill
          id="routing-channel-groups"
          rows={editor.displayGroups}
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
