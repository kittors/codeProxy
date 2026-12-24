import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Route, X } from "@code-proxy/ui/icons";
import { useTranslation } from "react-i18next";
import type { ChannelGroupChannelDetail } from "@code-proxy/api-client/endpoints/channel-groups";
import type { RoutingConfigSupport } from "@code-proxy/api-client/endpoints/routing-config";
import type {
  RoutingChannelGroupMemberEntry,
  RoutingPathRouteEntry,
} from "@features/visual-config-editor";
import {
  Button,
  Callout,
  Checkbox,
  DataGrid,
  GRID_WIDTH,
  GridRowActions,
  Modal,
  ModelIcon,
  OverflowTooltip,
  ScrollArea,
  SearchableCheckboxMultiSelect,
  Select,
  StatusTag,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
  TextInput,
  gridRowActionsColumn,
  type DataGridColumn,
} from "@code-proxy/ui";
import { hasVendorIcon } from "@code-proxy/assets";
import { DistributionField } from "./DistributionField";
import { Field, InfoTooltip, renderChannelTags } from "./fields";
import { StickyLimitFields, StreamGuardFields } from "./GroupLimitFields";
import { ModelSelectionPanel } from "./ModelSelectionPanel";
import type { ModelSelectionDraft } from "./modelSelectionDraft";
import {
  isDisabledChannel,
  normalizeChannelName,
  readChannelDisplayTags,
} from "./routingHelpers";
import type { RoutingModelOption } from "./types";
import { STALE_ROW_TINT, type GroupDraft } from "./useGroupDraftEditor";

export interface GroupEditorModalProps {
  open: boolean;
  groupEditorId: string | null;
  editingSystemDefaultGroup: boolean;
  groupDraft: GroupDraft;
  setGroupDraft: Dispatch<SetStateAction<GroupDraft>>;
  groupEditorTab: "basic" | "models";
  setGroupEditorTab: (tab: "basic" | "models") => void;
  groupSaving: boolean;
  groupDraftError: string;
  disabled?: boolean;
  modelGateSupport: RoutingConfigSupport;
  availableChannels: string[];
  availableChannelDetails: Record<string, ChannelGroupChannelDetail>;
  tagOptions: Array<{ value: string; label: string; searchText: string }>;
  selectedChannelValues: string[];
  selectedTagValues: string[];
  resolvedDraftChannels: RoutingChannelGroupMemberEntry[];
  resolvedDraftChannelValues: string[];
  primaryRoute: RoutingPathRouteEntry;
  draftStaleChannels: RoutingChannelGroupMemberEntry[];
  draftStaleChannelIds: Set<string>;
  modelOptions: RoutingModelOption[];
  modelsLoading: boolean;
  modelsError: string;
  getChannelDetail: (
    channelName: string,
    groupName?: string,
  ) => ChannelGroupChannelDetail | undefined;
  onClose: () => void;
  onSave: () => Promise<void>;
  onUpdatePrimaryRoute: (patch: Partial<RoutingPathRouteEntry>) => void;
  onUpdateDraftChannels: (selectedValues: string[]) => void;
  onUpdateDraftTags: (selectedValues: string[]) => void;
  onUpdateDraftChannelPriority: (target: RoutingChannelGroupMemberEntry, priority: string) => void;
  onRemoveDraftChannel: (channelId: string) => void;
  onUpdateDraftModels: (mutate: (models: ModelSelectionDraft) => ModelSelectionDraft) => void;
}

export function GroupEditorModal({
  open,
  groupEditorId,
  editingSystemDefaultGroup,
  groupDraft,
  setGroupDraft,
  groupEditorTab,
  setGroupEditorTab,
  groupSaving,
  groupDraftError,
  disabled,
  modelGateSupport,
  availableChannels,
  availableChannelDetails,
  tagOptions,
  selectedChannelValues,
  selectedTagValues,
  resolvedDraftChannels,
  resolvedDraftChannelValues,
  primaryRoute,
  draftStaleChannels,
  draftStaleChannelIds,
  modelOptions,
  modelsLoading,
  modelsError,
  getChannelDetail,
  onClose,
  onSave,
  onUpdatePrimaryRoute,
  onUpdateDraftChannels,
  onUpdateDraftTags,
  onUpdateDraftChannelPriority,
  onRemoveDraftChannel,
  onUpdateDraftModels,
}: GroupEditorModalProps) {
  const { t } = useTranslation();
  const [attemptedSave, setAttemptedSave] = useState(false);
  const wasOpenRef = useRef(false);
  const openedDraftSignatureRef = useRef("");
  const interactedDuringOpenRef = useRef(false);

  const draftSignature = useMemo(
    () =>
      JSON.stringify({
        name: groupDraft.name,
        description: groupDraft.description,
        routePath: primaryRoute.path,
        matchMode: groupDraft.matchMode,
        channels: groupDraft.channels,
        tags: groupDraft.tags,
        models: groupDraft.models,
        scheduling: groupDraft.scheduling,
        streamGuards: groupDraft.streamGuards,
        excludeFromDefault: groupDraft.excludeFromDefault,
      }),
    [groupDraft, primaryRoute.path],
  );

  if (open && !wasOpenRef.current) {
    openedDraftSignatureRef.current = draftSignature;
    interactedDuringOpenRef.current = false;
    if (attemptedSave) setAttemptedSave(false);
  }
  wasOpenRef.current = open;
  if (open && draftSignature !== openedDraftSignatureRef.current) {
    interactedDuringOpenRef.current = true;
  }

  const visibleDraftError =
    attemptedSave || interactedDuringOpenRef.current ? groupDraftError : "";

  const handleSaveClick = () => {
    if (groupDraftError) {
      setAttemptedSave(true);
      return;
    }
    void onSave();
  };

  const channelOptions = useMemo(() => {
    return availableChannels
      .map((channel) => channel.trim())
      .filter(Boolean)
      .filter((channel, index, list) => list.indexOf(channel) === index)
      .map((channel) => ({
        value: channel,
        label: (
          <span className="flex min-w-0 items-center justify-between gap-2">
            <span className="truncate">{channel}</span>
            {renderChannelTags(
              readChannelDisplayTags(availableChannelDetails[normalizeChannelName(channel)]),
            )}
          </span>
        ),
        searchText: channel,
      }));
  }, [availableChannelDetails, availableChannels]);

  const groupMemberColumns = useMemo<DataGridColumn<RoutingChannelGroupMemberEntry>[]>(
    () => [
      {
        id: "channel",
        header: t("channel_groups_page.table_channels"),
        width: 240,
        grow: true,
        cell: (channel) => {
          const detail = getChannelDetail(channel.name, groupDraft.name);
          const displayTags = readChannelDisplayTags(detail);
          const isStale = draftStaleChannelIds.has(channel.id);
          const isDisabled = isDisabledChannel(detail);
          const iconModelId =
            detail?.source && hasVendorIcon(detail.source) ? detail.source : channel.name;
          return (
            <OverflowTooltip content={channel.name} className="block min-w-0">
              <span className="block min-w-0 whitespace-nowrap">
                <span
                  className={`flex min-w-0 items-center gap-2 truncate text-sm ${
                    isStale
                      ? "text-rose-700 dark:text-rose-200"
                      : isDisabled
                        ? "text-sn-label3"
                        : "text-sn-label"
                  }`}
                >
                  <ModelIcon modelId={iconModelId} size={16} />
                  <span className="truncate">{channel.name}</span>
                  {isStale ? (
                    <StatusTag tone="bad">{t("channel_groups_page.deleted_badge")}</StatusTag>
                  ) : null}
                  {!isStale && isDisabled ? (
                    <StatusTag tone="neutral">{t("channel_groups_page.disabled_badge")}</StatusTag>
                  ) : null}
                </span>
                {displayTags.length > 0 ? (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {displayTags.map((tag) => (
                      <Tag
                        key={tag}
                        className="colorful:bg-sky-50 colorful:text-sky-700 colorful:dark:bg-sky-500/15 colorful:dark:text-sky-200"
                      >
                        {tag}
                      </Tag>
                    ))}
                  </span>
                ) : null}
              </span>
            </OverflowTooltip>
          );
        },
      },
      {
        id: "priority",
        header: t("channel_groups_page.channel_weight_label"),
        width: GRID_WIDTH.badgeGroup,
        overflowTooltip: false,
        cell: (channel) => (
          <TextInput
            value={channel.priority}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (!/^\d*$/.test(value)) return;
              onUpdateDraftChannelPriority(channel, value);
            }}
            placeholder="1"
            inputMode="numeric"
            pattern="[0-9]*"
            disabled={disabled}
          />
        ),
      },
      ...(groupDraft.matchMode === "tags"
        ? []
        : [
            {
              id: "actions",
              header: t("common.action"),
              ...gridRowActionsColumn(1),
              cell: (channel) => (
                <GridRowActions
                  actions={[
                    {
                      key: "remove",
                      label: t("channel_groups_page.remove_channel"),
                      icon: <X />,
                      disabled,
                      onClick: () => onRemoveDraftChannel(channel.id),
                    },
                  ]}
                />
              ),
            } satisfies DataGridColumn<RoutingChannelGroupMemberEntry>,
          ]),
    ],
    [
      disabled,
      draftStaleChannelIds,
      getChannelDetail,
      groupDraft.matchMode,
      groupDraft.name,
      onRemoveDraftChannel,
      onUpdateDraftChannelPriority,
      t,
    ],
  );

  return (
    <Modal
      open={open}
      title={
        editingSystemDefaultGroup
          ? t("channel_groups_page.edit_system_default_route")
          : groupEditorId
            ? t("channel_groups_page.edit_group")
            : t("channel_groups_page.add_group")
      }
      description={t("channel_groups_page.group_modal_desc")}
      icon={<Route />}
      onClose={onClose}
      size="xl"
      bodyTestId="group-editor-modal-body"
      bodyHeightClassName="h-[560px] max-h-[calc(100vh-8rem)]"
      bodyOverflowClassName="overflow-hidden"
      bodyClassName="flex flex-col"
      footerStart={
        visibleDraftError ? (
          <span role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
            {visibleDraftError}
          </span>
        ) : null
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={disabled || groupSaving}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            onClick={handleSaveClick}
            loading={groupSaving}
            disabled={disabled || Boolean(visibleDraftError) || groupSaving}
            data-testid="group-editor-save-button"
          >
            {groupEditorId ? t("common.save") : t("api_keys_page.create_btn")}
          </Button>
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5">
        {draftStaleChannels.length > 0 ? (
          <Callout tone="danger" role="alert" title={t("channel_groups_page.stale_alert_title")}>
            {t("channel_groups_page.stale_alert_message", { count: draftStaleChannels.length })}
            <span className="mt-2 flex flex-wrap gap-1.5">
              {draftStaleChannels.map((channel) => (
                <span key={channel.id} className="inline-flex h-5 items-center gap-1">
                  <Tag className="!bg-sn-raised !text-sn-label">{channel.name}</Tag>
                  <StatusTag tone="bad" dot={false}>
                    {t("channel_groups_page.deleted_badge")}
                  </StatusTag>
                </span>
              ))}
            </span>
          </Callout>
        ) : null}

        <Tabs
          value={groupEditorTab}
          onValueChange={(value) => setGroupEditorTab(value as "basic" | "models")}
        >
          <div data-testid="group-editor-tabs-shell" className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0">
              <TabsList>
                <TabsTrigger value="basic">
                  {t("channel_groups_page.basic_config_tab")}
                </TabsTrigger>
                <TabsTrigger value="models">{t("channel_groups_page.models_tab")}</TabsTrigger>
              </TabsList>
            </div>

            <div data-testid="group-editor-tab-viewport" className="mt-4 min-h-0 flex-1">
              <TabsContent value="basic" className="h-full min-h-0">
                <ScrollArea
                  data-testid="group-editor-basic-scroll-area"
                  className="h-full min-h-0 -mr-5"
                  contentClassName="space-y-5 pr-5"
                  scrollbarVisibility="always"
                >
                  {/* 先命名、再配置：名称、描述、访问路径放在最前面（与弹窗说明的顺序一致）；
                      系统默认路径没有这几项。 */}
                  {!editingSystemDefaultGroup ? (
                    <>
                      <div className="grid gap-4 md:grid-cols-2">
                        <Field label={t("channel_groups_page.group_name_label")} required>
                          <TextInput
                            value={groupDraft.name}
                            onChange={(event) => {
                              const value = event.currentTarget.value;
                              setGroupDraft((current) => ({ ...current, name: value }));
                            }}
                            placeholder="pro"
                            disabled={disabled}
                          />
                        </Field>
                        <Field label={t("channel_groups_page.description_label")} optional>
                          <TextInput
                            value={groupDraft.description}
                            onChange={(event) => {
                              const value = event.currentTarget.value;
                              setGroupDraft((current) => ({ ...current, description: value }));
                            }}
                            placeholder={t("channel_groups_page.description_placeholder")}
                            disabled={disabled}
                          />
                        </Field>
                      </div>

                      <div className="grid gap-4 md:grid-cols-1">
                        <Field
                          label={t("channel_groups_page.route_path_label")}
                          hint={t("channel_groups_page.route_path_hint")}
                          required
                        >
                          <TextInput
                            value={primaryRoute.path}
                            onChange={(event) =>
                              onUpdatePrimaryRoute({ path: event.currentTarget.value })
                            }
                            placeholder="/pro"
                            disabled={disabled}
                          />
                        </Field>
                      </div>
                    </>
                  ) : null}

                  <DistributionField
                    value={groupDraft.scheduling.distribution}
                    resetAwareSupported={modelGateSupport.channelGroupResetAwareDistribution}
                    disabled={disabled}
                    onChange={(distribution) =>
                      setGroupDraft((current) => ({
                        ...current,
                        scheduling: { ...current.scheduling, distribution },
                      }))
                    }
                  />

                  <label className="flex items-start gap-3 rounded-xl bg-sn-subtle px-3 py-3 text-sm">
                    <span className="flex h-5 shrink-0 items-center">
                      <Checkbox
                        checked={groupDraft.scheduling.sticky.enabled}
                        onCheckedChange={(checked) =>
                          setGroupDraft((current) => ({
                            ...current,
                            scheduling: {
                              ...current.scheduling,
                              sticky: { ...current.scheduling.sticky, enabled: checked },
                            },
                          }))
                        }
                        disabled={disabled}
                        aria-label={t("channel_groups_page.sticky_enabled_label")}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 leading-5 font-semibold text-sn-label">
                        <span>{t("channel_groups_page.sticky_enabled_label")}</span>
                        <InfoTooltip content={t("channel_groups_page.sticky_enabled_tooltip")} />
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-sn-label3">
                        {t("channel_groups_page.sticky_enabled_hint")}
                      </span>
                    </span>
                  </label>

                  {groupDraft.scheduling.sticky.enabled ? (
                    <StickyLimitFields
                      sticky={groupDraft.scheduling.sticky}
                      disabled={disabled}
                      onChange={(patch) =>
                        setGroupDraft((current) => ({
                          ...current,
                          scheduling: {
                            ...current.scheduling,
                            sticky: { ...current.scheduling.sticky, ...patch },
                          },
                        }))
                      }
                    />
                  ) : null}

                  <StreamGuardFields
                    draft={groupDraft.streamGuards}
                    support={modelGateSupport}
                    disabled={disabled}
                    onChange={(patch) =>
                      setGroupDraft((current) => ({
                        ...current,
                        streamGuards: { ...current.streamGuards, ...patch },
                      }))
                    }
                  />

                  {!editingSystemDefaultGroup ? (
                    <>
                      <label className="flex items-start gap-3 rounded-xl bg-sn-subtle px-3 py-3 text-sm">
                        <span className="flex h-5 shrink-0 items-center">
                          <Checkbox
                            checked={groupDraft.excludeFromDefault}
                            onCheckedChange={(checked) =>
                              setGroupDraft((current) => ({
                                ...current,
                                excludeFromDefault: checked,
                              }))
                            }
                            disabled={disabled}
                            aria-label={t("channel_groups_page.exclude_from_default_label")}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 leading-5 font-semibold text-sn-label">
                            <span>{t("channel_groups_page.exclude_from_default_label")}</span>
                            <InfoTooltip
                              content={t("channel_groups_page.exclude_from_default_tooltip")}
                            />
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-sn-label3">
                            {t("channel_groups_page.exclude_from_default_hint")}
                          </span>
                        </span>
                      </label>

                      <Field
                        label={t("channel_groups_page.match_strategy_label")}
                        hint={t("channel_groups_page.match_strategy_hint")}
                      >
                        <Select
                          aria-label={t("channel_groups_page.match_strategy_label")}
                          value={groupDraft.matchMode}
                          disabled={disabled}
                          className="w-full"
                          options={[
                            {
                              value: "channels",
                              label: t("channel_groups_page.match_strategy_channels"),
                            },
                            {
                              value: "tags",
                              label: t("channel_groups_page.match_strategy_tags"),
                            },
                          ]}
                          onChange={(value) => {
                            const matchMode = value === "tags" ? "tags" : "channels";
                            // Select reports re-picking the current value too. Only the
                            // member set changes; resetting the model gate here used to
                            // open the group to every model.
                            setGroupDraft((current) =>
                              current.matchMode === matchMode ? current : { ...current, matchMode },
                            );
                          }}
                        />
                      </Field>

                      <div className="space-y-3">
                        {groupDraft.matchMode === "tags" ? (
                          <Field
                            label={t("channel_groups_page.select_tag_label")}
                            hint={t("channel_groups_page.select_tag_hint")}
                          >
                            <SearchableCheckboxMultiSelect
                              value={selectedTagValues}
                              onChange={onUpdateDraftTags}
                              options={tagOptions}
                              placeholder={t("channel_groups_page.select_tag_placeholder")}
                              searchPlaceholder={t("channel_groups_page.search_tag_placeholder")}
                              selectFilteredLabel={t("channel_groups_page.select_filtered_tags")}
                              deselectFilteredLabel={t(
                                "channel_groups_page.deselect_filtered_tags",
                              )}
                              selectedCountLabel={(count) =>
                                t("channel_groups_page.selected_tags_count", { count })
                              }
                              noResultsLabel={t("channel_groups_page.no_search_results")}
                              aria-label={t("channel_groups_page.select_tag_label")}
                              disabled={disabled}
                            />
                          </Field>
                        ) : (
                          <Field
                            label={t("channel_groups_page.select_channel_label")}
                            hint={t("channel_groups_page.select_channel_hint")}
                          >
                            <SearchableCheckboxMultiSelect
                              value={selectedChannelValues}
                              onChange={onUpdateDraftChannels}
                              options={channelOptions}
                              placeholder={t("channel_groups_page.select_channel_placeholder")}
                              searchPlaceholder={t(
                                "channel_groups_page.search_channel_placeholder",
                              )}
                              selectFilteredLabel={t(
                                "channel_groups_page.select_filtered_channels",
                              )}
                              deselectFilteredLabel={t(
                                "channel_groups_page.deselect_filtered_channels",
                              )}
                              selectedCountLabel={(count) =>
                                t("channel_groups_page.selected_channels_count", { count })
                              }
                              noResultsLabel={t("channel_groups_page.no_search_results")}
                              aria-label={t("channel_groups_page.select_channel_label")}
                              disabled={disabled}
                            />
                          </Field>
                        )}
                      </div>
                    </>
                  ) : null}

                  {/* Shown for every group, including the root path: this is
                      the only place per-channel weights can be set, and the
                      root group used to hide it entirely. */}
                  <DataGrid<RoutingChannelGroupMemberEntry>
                    id="routing-channel-group-members"
                    frame={false}
                    rows={resolvedDraftChannels}
                    columns={groupMemberColumns}
                    rowKey={(channel) => channel.id}
                    label={
                      editingSystemDefaultGroup
                        ? t("channel_groups_page.default_members_label")
                        : groupDraft.matchMode === "tags"
                          ? t("channel_groups_page.matched_channel_label")
                          : t("channel_groups_page.select_channel_label")
                    }
                    empty={{
                      title:
                        groupDraft.matchMode === "tags"
                          ? t("channel_groups_page.empty_matched_channels")
                          : t("channel_groups_page.empty_group_channels"),
                    }}
                    rowClassName={(channel) =>
                      draftStaleChannelIds.has(channel.id) ? STALE_ROW_TINT : undefined
                    }
                  />
                </ScrollArea>
              </TabsContent>

              <TabsContent value="models" className="h-full min-h-0">
                <ScrollArea
                  data-testid="group-editor-models-scroll-area"
                  className="h-full min-h-0 -mr-5"
                  contentClassName="space-y-4 pr-5 pb-4"
                  scrollbarVisibility="always"
                >
                  <ModelSelectionPanel
                    selection={groupDraft.models}
                    modelOptions={modelOptions}
                    modelsLoading={modelsLoading}
                    modelsError={modelsError}
                    needsChannels={
                      !editingSystemDefaultGroup && resolvedDraftChannelValues.length === 0
                    }
                    disabled={disabled}
                    onChange={onUpdateDraftModels}
                  />
                </ScrollArea>
              </TabsContent>
            </div>
          </div>
        </Tabs>
      </div>
    </Modal>
  );
}
