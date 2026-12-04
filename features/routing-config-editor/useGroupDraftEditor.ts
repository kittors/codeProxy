import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ChannelGroupChannelDetail } from "@code-proxy/api-client/endpoints/channel-groups";
import type { RoutingConfigSupport } from "@code-proxy/api-client/endpoints/routing-config";
import type {
  RoutingChannelGroupEntry,
  RoutingChannelGroupMemberEntry,
  RoutingPathRouteEntry,
  VisualConfigValues,
} from "@features/visual-config-editor";
import {
  defaultScheduling,
  makeClientId,
  schedulingFromStrategy,
} from "@features/visual-config-editor";
import { useToast } from "@code-proxy/ui";
import type { RoutingModelLoadResult, RoutingModelOption } from "./types";
import {
  EMPTY_ROUTE_DRAFT,
  SYSTEM_DEFAULT_GROUP_ID,
  SYSTEM_DEFAULT_GROUP_NAME,
  buildGroupDraftSavePatch,
  channelMatchesTags,
  cloneMembers,
  createEmptyGroupDraft,
  normalizeChannelName,
  normalizeRoutePathInput,
  normalizeRoutingModelOption,
  normalizeTagName,
  readChannelDisplayTags,
  routePathInputIsRoot,
  routePathUsesReservedPrefix,
  syncDraftChannels,
  syncDraftTags,
  type GroupDraft,
} from "./routingHelpers";
import { streamGuardsError, streamGuardsFromEntry } from "./streamGuards";
import {
  modelSelectionFromEntry,
  modelSelectionSaveError,
  type ModelSelectionDraft,
} from "./modelSelectionDraft";

/** 有失效渠道的行淡淡染红（走 DataGrid 的行底色变量，冻结格一起变）。 */
export const STALE_ROW_TINT =
  "[--grid-bg:color-mix(in_srgb,var(--sn-backdrop)_95%,var(--color-rose-500))]";

export { SYSTEM_DEFAULT_GROUP_ID, SYSTEM_DEFAULT_GROUP_NAME, type GroupDraft };

export interface UseGroupDraftEditorParams {
  values: VisualConfigValues;
  modelGateSupport: RoutingConfigSupport;
  availableChannels: string[];
  availableChannelDetails: Record<string, ChannelGroupChannelDetail>;
  availableChannelDetailsByGroup: Record<string, Record<string, ChannelGroupChannelDetail>>;
  onRefreshAvailableChannels?: () => Promise<void> | void;
  loadModelsForChannels?: (
    channels: string[],
    groupName?: string,
  ) => Promise<RoutingModelLoadResult[]>;
  onChange: (values: Partial<VisualConfigValues>) => void | boolean | Promise<void | boolean>;
}

export function useGroupDraftEditor({
  values,
  modelGateSupport,
  availableChannels,
  availableChannelDetails,
  availableChannelDetailsByGroup,
  onRefreshAvailableChannels,
  loadModelsForChannels,
  onChange,
}: UseGroupDraftEditorParams) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [groupEditorOpen, setGroupEditorOpen] = useState(false);
  const [groupEditorId, setGroupEditorId] = useState<string | null>(null);
  const [groupDraft, setGroupDraft] = useState<GroupDraft>(() => createEmptyGroupDraft());
  const [groupEditorTab, setGroupEditorTab] = useState<"basic" | "models">("basic");
  const [groupSaving, setGroupSaving] = useState(false);
  const [modelOptions, setModelOptions] = useState<RoutingModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState("");

  const update = useCallback((patch: Partial<VisualConfigValues>) => onChange(patch), [onChange]);

  const routesByGroup = useMemo(() => {
    const map = new Map<string, RoutingPathRouteEntry[]>();
    values.routingPathRoutes.forEach((route) => {
      const key = route.group.trim().toLowerCase();
      if (!key) return;
      map.set(key, [...(map.get(key) ?? []), route]);
    });
    return map;
  }, [values.routingPathRoutes]);

  const displayGroups = useMemo<RoutingChannelGroupEntry[]>(() => {
    const defaultIndex = values.routingChannelGroups.findIndex(
      (group) => group.name.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME,
    );
    if (defaultIndex >= 0) {
      const defaultGroup = values.routingChannelGroups[defaultIndex];
      return [
        { ...defaultGroup, system: true },
        ...values.routingChannelGroups.filter((_, index) => index !== defaultIndex),
      ];
    }
    return [
      {
        id: SYSTEM_DEFAULT_GROUP_ID,
        name: SYSTEM_DEFAULT_GROUP_NAME,
        description: "",
        strategy: "round-robin",
        scheduling: defaultScheduling(),
        excludeFromDefault: false,
        matchMode: "channels",
        channels: [],
        tags: [],
        allowedModels: [],
        system: true,
      },
      ...values.routingChannelGroups,
    ];
  }, [values.routingChannelGroups]);

  const tagOptions = useMemo(() => {
    const seen = new Set<string>();
    const tags: string[] = [];
    Object.values(availableChannelDetails).forEach((detail) => {
      readChannelDisplayTags(detail).forEach((tag) => {
        const normalized = normalizeTagName(tag);
        if (!normalized || seen.has(normalized)) return;
        seen.add(normalized);
        tags.push(normalized);
      });
    });
    return tags
      .sort((a, b) => a.localeCompare(b))
      .map((tag) => ({
        value: tag,
        label: tag,
        searchText: tag,
      }));
  }, [availableChannelDetails]);

  const availableChannelSet = useMemo(() => {
    return new Set(
      availableChannels.map((channel) => normalizeChannelName(channel)).filter(Boolean),
    );
  }, [availableChannels]);

  const getChannelDetail = useCallback(
    (channelName: string, groupName?: string) => {
      const channelKey = normalizeChannelName(channelName);
      if (!channelKey) return undefined;
      const groupKey = normalizeChannelName(groupName ?? "");
      return (
        (groupKey ? availableChannelDetailsByGroup[groupKey]?.[channelKey] : undefined) ??
        availableChannelDetails[channelKey]
      );
    },
    [availableChannelDetails, availableChannelDetailsByGroup],
  );

  const resolveGroupChannels = useCallback(
    (group: Pick<RoutingChannelGroupEntry, "name" | "channels" | "matchMode" | "tags">) => {
      const weightByChannel = new Map(
        group.channels.map((channel) => [normalizeChannelName(channel.name), channel]),
      );
      const withConfiguredWeight = (channel: string, fallbackId: string) => {
        const configured = weightByChannel.get(normalizeChannelName(channel));
        return {
          id: configured?.id ?? fallbackId,
          name: channel,
          priority: configured?.priority ?? "",
        };
      };

      // The root group's membership is derived by the backend (every channel
      // without a prefix that is not isolated), so its rows come from the
      // resolved group listing rather than from a stored match list. Without
      // this the root group would render an empty member table and there would
      // be nowhere to set per-channel weights for it.
      if (group.name.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME) {
        const members = availableChannelDetailsByGroup[SYSTEM_DEFAULT_GROUP_NAME] ?? {};
        return Object.values(members)
          .map((detail) => String(detail.name ?? "").trim())
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b))
          .map((channel) =>
            withConfiguredWeight(channel, `default-member-${normalizeChannelName(channel)}`),
          );
      }

      if (group.matchMode !== "tags") return group.channels;
      return availableChannels
        .filter((channel) => channelMatchesTags(channel, group.tags ?? [], availableChannelDetails))
        .map((channel) =>
          withConfiguredWeight(channel, `tag-match-${normalizeChannelName(channel)}`),
        );
    },
    [availableChannelDetails, availableChannelDetailsByGroup, availableChannels],
  );

  const getStaleChannels = useCallback(
    (channels: RoutingChannelGroupMemberEntry[]) =>
      channels.filter((channel) => {
        const normalized = normalizeChannelName(channel.name);
        return normalized && !availableChannelSet.has(normalized);
      }),
    [availableChannelSet],
  );

  const staleChannelsByGroup = useMemo(() => {
    const map = new Map<string, RoutingChannelGroupMemberEntry[]>();
    values.routingChannelGroups.forEach((group) => {
      map.set(group.id, group.matchMode === "tags" ? [] : getStaleChannels(group.channels));
    });
    return map;
  }, [getStaleChannels, values.routingChannelGroups]);

  const selectedChannelValues = useMemo(
    () => groupDraft.channels.map((channel) => channel.name.trim()).filter(Boolean),
    [groupDraft.channels],
  );
  const selectedTagValues = useMemo(() => syncDraftTags(groupDraft.tags), [groupDraft.tags]);
  const resolvedDraftChannels = useMemo(
    () => resolveGroupChannels(groupDraft),
    [groupDraft, resolveGroupChannels],
  );
  const resolvedDraftChannelValues = useMemo(
    () => resolvedDraftChannels.map((channel) => channel.name.trim()).filter(Boolean),
    [resolvedDraftChannels],
  );
  const resolvedDraftChannelKey = useMemo(
    () => resolvedDraftChannelValues.join("\n"),
    [resolvedDraftChannelValues],
  );

  const editingSystemDefaultGroup =
    groupEditorId === SYSTEM_DEFAULT_GROUP_ID ||
    (groupEditorId !== null && groupDraft.name.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME);

  const primaryRoute = groupDraft.routes[0] ?? EMPTY_ROUTE_DRAFT();
  const normalizedPrimaryRoutePath = useMemo(
    () => normalizeRoutePathInput(primaryRoute.path),
    [primaryRoute.path],
  );

  const draftStaleChannels = useMemo(() => {
    if (groupDraft.matchMode === "tags") return [];
    return getStaleChannels(groupDraft.channels);
  }, [getStaleChannels, groupDraft.channels, groupDraft.matchMode]);

  const draftStaleChannelIds = useMemo(
    () => new Set(draftStaleChannels.map((channel) => channel.id)),
    [draftStaleChannels],
  );

  const notifyStaleChannels = useCallback(
    (groupName: string, staleChannels: RoutingChannelGroupMemberEntry[]) => {
      if (staleChannels.length === 0) return;
      const details = staleChannels
        .map((channel) => `• ${channel.name.trim()}`)
        .filter(Boolean)
        .join("\n");
      notify({
        type: "warning",
        title: t("channel_groups_page.stale_toast_title"),
        message: `${t("channel_groups_page.stale_toast_message", {
          count: staleChannels.length,
          group: groupName || t("channel_groups_page.unnamed_group"),
        })}\n${details}`,
        duration: 2800,
      });
    },
    [notify, t],
  );

  const groupDraftError = useMemo(() => {
    const modelGateError = modelSelectionSaveError(groupDraft.models);
    if (modelGateError) return t(modelGateError);
    const guardError = streamGuardsError(groupDraft.streamGuards, modelGateSupport);
    if (guardError) return t(guardError);
    if (editingSystemDefaultGroup) return "";
    if (!groupDraft.name.trim()) return t("channel_groups_page.group_name_required");
    if (!primaryRoute.path.trim()) return t("channel_groups_page.route_path_required");
    if (routePathInputIsRoot(primaryRoute.path)) {
      return t("channel_groups_page.route_path_root_reserved");
    }
    if (!normalizedPrimaryRoutePath) return t("channel_groups_page.route_path_invalid");
    if (routePathUsesReservedPrefix(normalizedPrimaryRoutePath)) {
      return t("channel_groups_page.route_path_reserved");
    }
    const previousGroup = groupEditorId
      ? values.routingChannelGroups.find((group) => group.id === groupEditorId)
      : null;
    const previousGroupName = previousGroup?.name.trim().toLowerCase() ?? "";
    const duplicateRoute = values.routingPathRoutes.some((route) => {
      if (
        normalizeRoutePathInput(route.path).toLowerCase() !==
        normalizedPrimaryRoutePath.toLowerCase()
      ) {
        return false;
      }
      return route.group.trim().toLowerCase() !== previousGroupName;
    });
    if (duplicateRoute) return t("channel_groups_page.route_path_duplicate");
    if (groupDraft.matchMode === "tags") {
      if (selectedTagValues.length === 0) return t("channel_groups_page.group_tags_required");
    } else if (groupDraft.channels.length === 0) {
      return t("channel_groups_page.group_channels_required");
    }
    if (draftStaleChannels.length > 0) {
      return t("channel_groups_page.stale_channels_required_cleanup", {
        count: draftStaleChannels.length,
      });
    }
    return "";
  }, [
    draftStaleChannels.length,
    editingSystemDefaultGroup,
    groupDraft.channels.length,
    groupDraft.matchMode,
    groupDraft.models,
    groupDraft.name,
    groupDraft.streamGuards,
    groupEditorId,
    modelGateSupport,
    normalizedPrimaryRoutePath,
    primaryRoute.path,
    selectedTagValues.length,
    t,
    values.routingChannelGroups,
    values.routingPathRoutes,
  ]);

  const openCreateGroup = useCallback(() => {
    void Promise.resolve(onRefreshAvailableChannels?.()).catch(() => undefined);
    setGroupEditorId(null);
    setGroupDraft(createEmptyGroupDraft(modelGateSupport));
    setGroupEditorTab("basic");
    setModelOptions([]);
    setModelsError("");
    setGroupEditorOpen(true);
  }, [modelGateSupport, onRefreshAvailableChannels]);

  const openEditGroup = useCallback(
    (group: RoutingChannelGroupEntry, options?: { notifyStale?: boolean }) => {
      void Promise.resolve(onRefreshAvailableChannels?.()).catch(() => undefined);
      const isSystemDefault =
        group.system || group.name.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME;
      const groupName = group.name.trim().toLowerCase();
      const existingRoutes = values.routingPathRoutes
        .filter((route) => route.group.trim().toLowerCase() === groupName)
        .map((route) => ({ ...route, id: route.id || makeClientId() }))
        .slice(0, 1);
      setGroupEditorId(
        isSystemDefault && group.id === SYSTEM_DEFAULT_GROUP_ID
          ? SYSTEM_DEFAULT_GROUP_ID
          : group.id,
      );
      setGroupDraft({
        name: group.name,
        description: group.description,
        scheduling: group.scheduling ?? schedulingFromStrategy(group.strategy),
        excludeFromDefault: isSystemDefault ? false : group.excludeFromDefault === true,
        matchMode: isSystemDefault ? "channels" : (group.matchMode ?? "channels"),
        channels: cloneMembers(group.channels),
        tags: isSystemDefault ? [] : syncDraftTags(group.tags ?? []),
        models: modelSelectionFromEntry(group, modelGateSupport),
        streamGuards: streamGuardsFromEntry(group),
        routes: isSystemDefault
          ? []
          : existingRoutes.length > 0
            ? existingRoutes
            : [{ ...EMPTY_ROUTE_DRAFT(), group: group.name.trim() }],
      });
      setGroupEditorTab("basic");
      setModelOptions([]);
      setModelsError("");
      if (!isSystemDefault && options?.notifyStale !== false) {
        notifyStaleChannels(group.name.trim(), staleChannelsByGroup.get(group.id) ?? []);
      }
      setGroupEditorOpen(true);
    },
    [
      modelGateSupport,
      notifyStaleChannels,
      onRefreshAvailableChannels,
      staleChannelsByGroup,
      values.routingPathRoutes,
    ],
  );

  const resetGroupEditor = useCallback(() => {
    setGroupEditorOpen(false);
    setGroupEditorId(null);
    setGroupDraft(createEmptyGroupDraft());
    setGroupEditorTab("basic");
    setGroupSaving(false);
    setModelOptions([]);
    setModelsError("");
  }, []);

  const closeGroupEditor = useCallback(() => {
    // Keep the modal open while the save request is in flight so the user can
    // see the button loading state and is not left unsure whether it wrote.
    if (groupSaving) return;
    resetGroupEditor();
  }, [groupSaving, resetGroupEditor]);

  const updateDraftChannels = useCallback((selectedValues: string[]) => {
    setGroupDraft((current) => ({
      ...current,
      channels: syncDraftChannels(current.channels, selectedValues),
    }));
  }, []);

  const updateDraftTags = useCallback((selectedValues: string[]) => {
    setGroupDraft((current) => ({
      ...current,
      tags: syncDraftTags(selectedValues),
    }));
  }, []);

  const updateDraftChannelPriority = useCallback(
    (target: RoutingChannelGroupMemberEntry, priority: string) => {
      setGroupDraft((current) => ({
        ...current,
        // Members are derived (not stored) for tag-matched groups and for the
        // root group, whose membership the backend resolves. Their rows carry
        // synthetic ids, so the weight has to be upserted by channel name.
        channels:
          current.matchMode === "tags" ||
          current.name.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME
            ? (() => {
                const targetName = target.name.trim();
                const normalizedTarget = normalizeChannelName(targetName);
                if (!normalizedTarget) return current.channels;
                const existingIndex = current.channels.findIndex(
                  (channel) => normalizeChannelName(channel.name) === normalizedTarget,
                );
                if (existingIndex >= 0) {
                  return current.channels.map((channel, index) =>
                    index === existingIndex ? { ...channel, name: targetName, priority } : channel,
                  );
                }
                return [
                  ...current.channels,
                  {
                    id: target.id || makeClientId(),
                    name: targetName,
                    priority,
                  },
                ];
              })()
            : current.channels.map((channel) =>
                channel.id === target.id ? { ...channel, priority } : channel,
              ),
      }));
    },
    [],
  );

  const removeDraftChannel = useCallback((channelId: string) => {
    setGroupDraft((current) => ({
      ...current,
      channels: current.channels.filter((channel) => channel.id !== channelId),
    }));
  }, []);

  const updateDraftModels = useCallback(
    (mutate: (models: ModelSelectionDraft) => ModelSelectionDraft) => {
      setGroupDraft((current) => {
        const models = mutate(current.models);
        return models === current.models ? current : { ...current, models };
      });
    },
    [],
  );

  const updatePrimaryRoute = useCallback((patch: Partial<RoutingPathRouteEntry>) => {
    setGroupDraft((current) => {
      const currentRoute = current.routes[0] ?? {
        ...EMPTY_ROUTE_DRAFT(),
        group: current.name.trim(),
      };
      return {
        ...current,
        routes: [{ ...currentRoute, ...patch }],
      };
    });
  }, []);

  const saveGroupDraft = useCallback(async () => {
    if (groupDraftError || groupSaving) return;

    const patch = buildGroupDraftSavePatch({
      values,
      groupDraft,
      groupEditorId,
      editingSystemDefaultGroup,
      primaryRoute,
      normalizedPrimaryRoutePath,
      resolvedDraftChannels,
    });

    setGroupSaving(true);
    try {
      // Await parent persistence when provided so the save button can show
      // loading until the API finishes. Sync onChange (void) still resolves;
      // async parents may return false to keep the modal open after a failed write.
      const result = await Promise.resolve(update(patch));
      if (result === false) {
        setGroupSaving(false);
        return;
      }
      resetGroupEditor();
    } catch {
      // Unexpected throw from onChange: keep modal open and clear loading.
      setGroupSaving(false);
    }
  }, [
    editingSystemDefaultGroup,
    groupDraft,
    groupDraftError,
    groupEditorId,
    groupSaving,
    normalizedPrimaryRoutePath,
    primaryRoute,
    resetGroupEditor,
    resolvedDraftChannels,
    update,
    values,
  ]);

  const removeRoutingGroup = useCallback(
    (groupId: string) => {
      const removed = values.routingChannelGroups.find((group) => group.id === groupId);
      const removedName = removed?.name.trim().toLowerCase() ?? "";
      update({
        routingChannelGroups: values.routingChannelGroups.filter((group) => group.id !== groupId),
        routingPathRoutes: values.routingPathRoutes.filter(
          (route) => route.group.trim().toLowerCase() !== removedName,
        ),
      });
    },
    [update, values.routingChannelGroups, values.routingPathRoutes],
  );

  useEffect(() => {
    if (!groupEditorOpen || groupEditorTab !== "models") return;
    if (
      (!editingSystemDefaultGroup && resolvedDraftChannelValues.length === 0) ||
      !loadModelsForChannels
    ) {
      setModelOptions([]);
      setModelsError("");
      return;
    }

    let cancelled = false;
    setModelsLoading(true);
    setModelsError("");
    const savedGroupName =
      !editingSystemDefaultGroup && groupEditorId
        ? values.routingChannelGroups.find((group) => group.id === groupEditorId)?.name.trim()
        : "";
    // Existing groups need their saved backend scope for model availability; new
    // drafts do not exist server-side yet, so they stay channel-scoped only.
    const modelGroupName = editingSystemDefaultGroup
      ? SYSTEM_DEFAULT_GROUP_NAME
      : savedGroupName || undefined;
    const modelLoader = modelGroupName
      ? loadModelsForChannels(resolvedDraftChannelValues, modelGroupName)
      : loadModelsForChannels(resolvedDraftChannelValues);
    modelLoader
      .then((models) => {
        if (cancelled) return;
        const optionMap = new Map<string, RoutingModelOption>();
        for (const model of models) {
          const option = normalizeRoutingModelOption(model);
          if (!option) continue;
          const key = option.id.toLowerCase();
          if (!optionMap.has(key)) optionMap.set(key, option);
        }
        // Loading the list only changes what can be shown; the stored lists stay
        // as they are until the operator edits them (see modelSelectionDraft.ts).
        setModelOptions(Array.from(optionMap.values()).sort((a, b) => a.id.localeCompare(b.id)));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : t("channel_groups_page.models_load_failed");
        setModelsError(message);
      })
      .finally(() => {
        if (!cancelled) setModelsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    groupEditorOpen,
    groupEditorTab,
    editingSystemDefaultGroup,
    loadModelsForChannels,
    groupEditorId,
    resolvedDraftChannelKey,
    t,
    values.routingChannelGroups,
  ]);

  return {
    groupEditorOpen,
    groupEditorId,
    groupDraft,
    setGroupDraft,
    groupEditorTab,
    setGroupEditorTab,
    groupSaving,
    modelOptions,
    modelsLoading,
    modelsError,
    routesByGroup,
    displayGroups,
    tagOptions,
    getChannelDetail,
    resolveGroupChannels,
    staleChannelsByGroup,
    selectedChannelValues,
    selectedTagValues,
    resolvedDraftChannels,
    resolvedDraftChannelValues,
    editingSystemDefaultGroup,
    primaryRoute,
    draftStaleChannels,
    draftStaleChannelIds,
    groupDraftError,
    openCreateGroup,
    openEditGroup,
    closeGroupEditor,
    updateDraftChannels,
    updateDraftTags,
    updateDraftChannelPriority,
    removeDraftChannel,
    updateDraftModels,
    updatePrimaryRoute,
    saveGroupDraft,
    removeRoutingGroup,
  };
}
