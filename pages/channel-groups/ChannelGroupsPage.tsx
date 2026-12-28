import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "@code-proxy/ui/icons";
import {
  channelGroupsApi,
  type ChannelGroupChannelDetail,
} from "@code-proxy/api-client/endpoints/channel-groups";
import {
  NO_ROUTING_CONFIG_SUPPORT,
  readRoutingConfigSupport,
  routingConfigApi,
  type RoutingConfigGroupItem,
  type RoutingConfigItem,
  type RoutingConfigPathRouteItem,
  type RoutingConfigSupport,
} from "@code-proxy/api-client/endpoints/routing-config";
import { apiClient, modelsApi } from "@code-proxy/api-client";
import { RoutingConfigEditor, type RoutingModelOption } from "@features/routing-config-editor";
import { normalizeProviderKey, normalizeTagValue } from "@code-proxy/domain";
import {
  DEFAULT_VISUAL_VALUES,
  makeClientId,
  parseModelList,
  parseScheduling,
  parseStreamGuards,
  serializeScheduling,
  serializeStreamGuards,
  strategyFromScheduling,
  type RoutingStrategy,
  type VisualConfigValues,
} from "@features/visual-config-editor";
import {
  filterByConfiguredModelAvailability,
  invalidateConfiguredModelAvailability,
  loadConfiguredModelAvailability,
} from "@features/model-availability";
import { Button, Callout, Card, EmptyState, PageHeader, useToast } from "@code-proxy/ui";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { PoolCapacitySection } from "./PoolCapacitySection";
import { RoutingSimulatorButton } from "./routing-simulator/RoutingSimulatorButton";

function createEmptyRoutingValues(): VisualConfigValues {
  return {
    ...DEFAULT_VISUAL_VALUES,
    routingChannelGroups: [],
    routingPathRoutes: [],
  };
}

function parsePriorityText(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const priority = Number(trimmed);
  return Number.isSafeInteger(priority) ? priority : null;
}

const normalizeOwnerValue = (value: string): string =>
  value.trim().replace(/\s+/g, "-").toLowerCase();

const isRequestCancelled = (err: unknown, signal?: AbortSignal) =>
  signal?.aborted || (err instanceof Error && err.message === "Request was cancelled");

function normalizeRoutingStrategy(value: unknown): RoutingStrategy {
  return value === "fill-first" || value === "session-sticky" ? value : "round-robin";
}

const normalizeRoutingTags = (values: unknown): string[] => {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  values.forEach((value) => {
    const tag = normalizeTagValue(value);
    if (!tag || seen.has(tag)) return;
    seen.add(tag);
    tags.push(tag);
  });
  return tags;
};

type MappedOwnerSelection = {
  owners: string[];
  hasUnmappedChannels: boolean;
};

type ChannelDetailsByName = Record<string, ChannelGroupChannelDetail>;
type ChannelDetailsByGroup = Record<string, ChannelDetailsByName>;
/** Lower-cased group name → `discovered-models` from GET /channel-groups. */
type DiscoveredModelsByGroup = Record<string, string[]>;

/**
 * Attaches what following upstream admits per group, for the editor to show
 * next to the switch. Read-only: serializeRoutingValues never writes it.
 */
function withDiscoveredModels(
  values: VisualConfigValues,
  byGroup: DiscoveredModelsByGroup,
): VisualConfigValues {
  return {
    ...values,
    routingChannelGroups: values.routingChannelGroups.map((group) => ({
      ...group,
      discoveredModels: byGroup[group.name.trim().toLowerCase()] ?? [],
    })),
  };
}

const collectMappedOwnersForChannels = (
  channels: string[],
  detailsByName: ChannelDetailsByName,
  ownerByAuthGroup: Record<string, string>,
): MappedOwnerSelection => {
  const owners = new Set<string>();
  let hasUnmappedChannels = false;
  for (const channel of channels) {
    const detail = detailsByName[channel.trim().toLowerCase()];
    const candidates = [detail?.source, detail?.name, channel];
    let matched = false;
    for (const candidate of candidates) {
      const key = normalizeProviderKey(String(candidate ?? ""));
      const owner = normalizeOwnerValue(ownerByAuthGroup[key] ?? "");
      if (!owner) continue;
      owners.add(owner);
      matched = true;
    }
    if (!matched) hasUnmappedChannels = true;
  }
  return { owners: Array.from(owners), hasUnmappedChannels };
};

function hydrateRoutingValues(payload: RoutingConfigItem | undefined): VisualConfigValues {
  const next = createEmptyRoutingValues();
  next.routingStrategy = normalizeRoutingStrategy(payload?.strategy);
  next.routingIncludeDefaultGroup = payload?.["include-default-group"] !== false;
  next.routingChannelGroups = Array.isArray(payload?.["channel-groups"])
    ? payload["channel-groups"].map((group, index) => {
        const priorityMap =
          group?.scheduling?.["channel-weights"] ?? group?.["channel-priorities"] ?? {};
        const channelNames = Array.isArray(group?.match?.channels) ? group.match.channels : [];
        const tags = normalizeRoutingTags(group?.match?.tags);
        const mergedNames = Array.from(
          new Set(
            [
              ...channelNames.map((name) => String(name ?? "").trim()),
              ...Object.keys(priorityMap).map((name) => String(name ?? "").trim()),
            ].filter(Boolean),
          ),
        );
        const strategy = normalizeRoutingStrategy(group?.strategy);
        return {
          id: `routing-group-${index}-${makeClientId()}`,
          name: String(group?.name ?? ""),
          description: String(group?.description ?? ""),
          strategy,
          scheduling: parseScheduling(
            group?.scheduling as Record<string, unknown> | undefined,
            strategy,
          ),
          excludeFromDefault:
            group?.["exclude-from-default"] === true &&
            String(group?.name ?? "")
              .trim()
              .toLowerCase() !== "default",
          matchMode: tags.length > 0 ? "tags" : "channels",
          tags,
          allowedModels: parseModelList(group?.["allowed-models"]),
          excludedModels: parseModelList(group?.["excluded-models"]),
          followUpstreamModels:
            typeof group?.["follow-upstream-models"] === "boolean"
              ? group["follow-upstream-models"]
              : undefined,
          ...parseStreamGuards(group),
          channels: mergedNames.map((name, channelIndex) => ({
            id: `routing-group-${index}-channel-${channelIndex}-${makeClientId()}`,
            name,
            priority:
              typeof priorityMap[name] === "number" && Number.isFinite(priorityMap[name])
                ? String(priorityMap[name])
                : "",
          })),
        };
      })
    : [];
  next.routingPathRoutes = Array.isArray(payload?.["path-routes"])
    ? payload["path-routes"].map((route, index) => ({
        id: `routing-path-${index}-${makeClientId()}`,
        path: String(route?.path ?? ""),
        group: String(route?.group ?? ""),
        stripPrefix: route?.["strip-prefix"] !== false,
        fallback: route?.fallback === "default" ? "default" : "none",
      }))
    : [];
  return next;
}

function serializeRoutingValues(values: VisualConfigValues): RoutingConfigItem {
  const groups: RoutingConfigGroupItem[] = values.routingChannelGroups.reduce<
    RoutingConfigGroupItem[]
  >((acc, group) => {
    const name = group.name.trim();
    if (!name) return acc;

    const item: RoutingConfigGroupItem = { name };
    if (group.description.trim()) {
      item.description = group.description.trim();
    }
    const isDefaultGroup = name.toLowerCase() === "default";
    // `scheduling` is authoritative; `strategy` is written alongside it so a
    // backend that predates the block still reads a coherent value.
    item.strategy = strategyFromScheduling(group.scheduling);
    item.scheduling = serializeScheduling(group.scheduling) as RoutingConfigGroupItem["scheduling"];
    if (group.excludeFromDefault && !isDefaultGroup) {
      item["exclude-from-default"] = true;
    }
    if (group.matchMode === "tags") {
      const tags = normalizeRoutingTags(group.tags);
      if (tags.length > 0) {
        item.match = { tags };
      }
    } else if (!isDefaultGroup) {
      const channels = group.channels.map((channel) => channel.name.trim()).filter(Boolean);

      if (channels.length > 0) {
        item.match = { channels: Array.from(new Set(channels)) };
      }
    }
    const channelPriorities = group.channels.reduce<Record<string, number>>((map, channel) => {
      const channelName = channel.name.trim();
      const priority = parsePriorityText(channel.priority);
      if (channelName && priority !== null) {
        map[channelName] = priority;
      }
      return map;
    }, {});
    if (Object.keys(channelPriorities).length > 0) {
      item["channel-priorities"] = channelPriorities;
      item.scheduling = { ...item.scheduling, "channel-weights": channelPriorities };
    }
    // Both lists are written as the editor left them: an allow list freezes the
    // group to today's models, exclusions let new upstream models through, and
    // a group may carry both (the allow list minus the exclusions).
    const allowedModels = parseModelList(group.allowedModels);
    const excludedModels = parseModelList(group.excludedModels);
    if (allowedModels.length > 0) {
      item["allowed-models"] = allowedModels;
    }
    if (excludedModels.length > 0) {
      item["excluded-models"] = excludedModels;
    }
    // Written back as read or as the operator set it: this page saves the whole
    // routing config, so leaving it out would reset every following group.
    if (typeof group.followUpstreamModels === "boolean") {
      item["follow-upstream-models"] = group.followUpstreamModels;
    }
    // Same for the stream guards; an older backend never returns them, so
    // nothing new is written to it.
    Object.assign(item, serializeStreamGuards(group));
    acc.push(item);
    return acc;
  }, []);

  const routes: RoutingConfigPathRouteItem[] = values.routingPathRoutes.reduce<
    RoutingConfigPathRouteItem[]
  >((acc, route) => {
    const path = route.path.trim();
    const group = route.group.trim();
    if (!path || !group) return acc;
    acc.push({
      path,
      group,
      "strip-prefix": route.stripPrefix,
      fallback: route.fallback,
    });
    return acc;
  }, []);

  return {
    strategy: values.routingStrategy,
    "include-default-group": values.routingIncludeDefaultGroup,
    "channel-groups": groups,
    "path-routes": routes,
  };
}

export function ChannelGroupsPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const auth = useOptionalAuth();
  const [visualValues, setVisualValues] = useState<VisualConfigValues>(() =>
    createEmptyRoutingValues(),
  );
  const [loading, setLoading] = useState(true);
  // 保存会把整份路由配置写回去。没读到过现有配置时不能给编辑器：里面是空的，一保存就把原来的全清掉。
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [availableChannels, setAvailableChannels] = useState<string[]>([]);
  const [availableChannelDetails, setAvailableChannelDetails] = useState<ChannelDetailsByName>({});
  const [availableChannelDetailsByGroup, setAvailableChannelDetailsByGroup] =
    useState<ChannelDetailsByGroup>({});
  const [authGroupOwnerMap, setAuthGroupOwnerMap] = useState<Record<string, string>>({});
  // The panel can be newer than the backend (CliRelay pulls the latest release),
  // and an older backend drops `excluded-models` and `follow-upstream-models` on
  // save. Until the backend says otherwise, the editor writes fixed allow lists
  // and offers no follow-upstream switch.
  const [modelGateSupport, setModelGateSupport] =
    useState<RoutingConfigSupport>(NO_ROUTING_CONFIG_SUPPORT);
  const createGroupRef = useRef<(() => void) | null>(null);

  const loadAvailableChannels = useCallback(async (options?: { signal?: AbortSignal }) => {
    const items = await channelGroupsApi.list(
      options?.signal ? { signal: options.signal } : undefined,
    );
    const known = new Set<string>();
    const detailsByName: ChannelDetailsByName = {};
    const detailsByGroup: ChannelDetailsByGroup = {};
    const discoveredByGroup: DiscoveredModelsByGroup = {};
    for (const item of items) {
      const groupKey = item.name.trim().toLowerCase();
      if (groupKey) discoveredByGroup[groupKey] = item["discovered-models"] ?? [];
      for (const channel of item.channels ?? []) {
        const name = String(channel ?? "").trim();
        if (name) known.add(name);
      }
      for (const detail of item.channelDetails ?? []) {
        const name = String(detail.name ?? "").trim();
        if (!name) continue;
        known.add(name);
        const channelKey = name.toLowerCase();
        if (groupKey) {
          detailsByGroup[groupKey] = {
            ...detailsByGroup[groupKey],
            [channelKey]: detail,
          };
        }
        if (!detailsByName[channelKey] || detailsByName[channelKey].disabled === true) {
          detailsByName[channelKey] = detail;
        }
      }
    }
    return {
      names: Array.from(known).sort((a, b) => a.localeCompare(b)),
      detailsByName,
      detailsByGroup,
      discoveredByGroup,
    };
  }, []);

  const refreshAvailableChannels = useCallback(async () => {
    const channels = await loadAvailableChannels();
    setAvailableChannels(channels.names);
    setAvailableChannelDetails(channels.detailsByName);
    setAvailableChannelDetailsByGroup(channels.detailsByGroup);
    setVisualValues((current) => withDiscoveredModels(current, channels.discoveredByGroup));
  }, [loadAvailableChannels]);

  const loadModelsForChannels = useCallback(
    async (channels: string[], groupName?: string) => {
      const normalizedChannels = channels
        .map((channel) => String(channel ?? "").trim())
        .filter(Boolean);
      const normalizedGroup = String(groupName ?? "").trim();
      if (normalizedChannels.length === 0 && !normalizedGroup) return [];
      const params = new URLSearchParams();
      if (normalizedChannels.length > 0) {
        params.set("allowed_channels", normalizedChannels.join(","));
      }
      if (normalizedGroup) {
        params.set("allowed_channel_groups", normalizedGroup);
      }
      // Editor picker must show every model the group's channels can serve so
      // operators can (un)check AllowedModels. Plaza/catalog keep enforcement.
      params.set("ignore_group_allowed_models", "1");
      const data = await apiClient.get<{ data?: Array<{ id?: string }> }>(
        `/models?${params.toString()}`,
      );
      const ids = Array.isArray(data?.data)
        ? data.data.map((model) => String(model.id ?? "").trim()).filter(Boolean)
        : [];
      // Group editors must use the same scope as the channel group; default
      // availability can be narrower and would drop owner-mapped catalog models.
      // Always ignore AllowedModels here — that list is what this UI edits.
      const availability =
        normalizedGroup && normalizedGroup !== "default"
          ? await loadConfiguredModelAvailability({
              allowedChannelGroups: [normalizedGroup],
              ignoreGroupAllowedModels: true,
            })
          : await loadConfiguredModelAvailability({ ignoreGroupAllowedModels: true });
      const detailsForGroup =
        (normalizedGroup ? availableChannelDetailsByGroup[normalizedGroup.toLowerCase()] : undefined) ??
        availableChannelDetails;
      const ownerSelection = collectMappedOwnersForChannels(
        normalizedChannels,
        detailsForGroup,
        authGroupOwnerMap,
      );
      let visibleModels = filterByConfiguredModelAvailability(
        ids.map((id) => ({ id })),
        availability,
      );
      const metadataById = new Map(
        availability.items.map((model) => [model.id.toLowerCase(), model] as const),
      );
      if (ownerSelection.owners.length > 0 && !ownerSelection.hasUnmappedChannels) {
        const selectedOwnerSet = new Set(ownerSelection.owners);
        visibleModels = visibleModels.filter((model) => {
          const metadata = metadataById.get(model.id.toLowerCase());
          const owner = normalizeOwnerValue(metadata?.owned_by ?? "");
          const source = normalizeOwnerValue(metadata?.source ?? "");
          return selectedOwnerSet.has(owner) || selectedOwnerSet.has(source);
        });
      }
      const optionMap = new Map<string, RoutingModelOption>();
      const addModelOption = (id: string, metadata = metadataById.get(id.toLowerCase())) => {
        const normalized = id.trim();
        if (!normalized) return;
        const key = normalized.toLowerCase();
        if (optionMap.has(key)) return;
        optionMap.set(key, {
          id: normalized,
          owned_by: metadata?.owned_by,
          description: metadata?.description,
          pricing: metadata?.pricing,
        });
      };

      for (const model of visibleModels) addModelOption(model.id);

      if (ownerSelection.owners.length > 0) {
        const selectedOwnerSet = new Set(ownerSelection.owners);
        for (const model of availability.items) {
          const owner = normalizeOwnerValue(model.owned_by ?? "");
          const source = normalizeOwnerValue(model.source ?? "");
          if (!selectedOwnerSet.has(owner) && !selectedOwnerSet.has(source)) continue;
          addModelOption(model.id, model);
        }
      }

      return Array.from(optionMap.values()).sort((a, b) => a.id.localeCompare(b.id));
    },
    [authGroupOwnerMap, availableChannelDetails, availableChannelDetailsByGroup],
  );

  const loadPage = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const [routing, channels, ownerMappings] = await Promise.all([
        routingConfigApi.get(signal ? { signal } : undefined),
        loadAvailableChannels(signal ? { signal } : undefined).catch(() => ({
          names: [],
          detailsByName: {},
          detailsByGroup: {},
          discoveredByGroup: {},
        })),
        modelsApi
          .getAuthGroupModelOwnerMappingMap(signal ? { signal } : undefined)
          .catch(() => ({})),
      ]);
      if (signal?.aborted) return;
      const nextValues = hydrateRoutingValues(routing);
      setVisualValues(withDiscoveredModels(nextValues, channels.discoveredByGroup));
      setModelGateSupport(readRoutingConfigSupport(routing));
      setAvailableChannels(channels.names);
      setAvailableChannelDetails(channels.detailsByName);
      setAvailableChannelDetailsByGroup(channels.detailsByGroup);
      setAuthGroupOwnerMap(ownerMappings);
      setLoaded(true);
    } catch (err: unknown) {
      if (isRequestCancelled(err, signal)) return;
      const message = err instanceof Error ? err.message : t("channel_groups_page.load_failed");
      setError(message);
      notify({ type: "error", message });
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [loadAvailableChannels, notify, t]);

  useEffect(() => {
    const controller = new AbortController();
    void loadPage(controller.signal);
    return () => controller.abort();
  }, [loadPage]);

  const persistValues = useCallback(
    async (nextValues: VisualConfigValues): Promise<boolean> => {
      setSaving(true);
      setError("");
      try {
        await routingConfigApi.update(serializeRoutingValues(nextValues));
        // AllowedModels / path routes change plaza + catalog; drop TTL so the
        // next page load does not keep the previous channel-group allow-list.
        invalidateConfiguredModelAvailability();
        const [latest, channels] = await Promise.all([
          routingConfigApi.get(),
          loadAvailableChannels().catch(() => ({
            names: availableChannels,
            detailsByName: availableChannelDetails,
            detailsByGroup: availableChannelDetailsByGroup,
            // A failed reload shows no preview rather than one for the old lists.
            discoveredByGroup: {},
          })),
        ]);
        const hydrated = hydrateRoutingValues(latest);
        setVisualValues(withDiscoveredModels(hydrated, channels.discoveredByGroup));
        setModelGateSupport(readRoutingConfigSupport(latest));
        setAvailableChannels(channels.names);
        setAvailableChannelDetails(channels.detailsByName);
        setAvailableChannelDetailsByGroup(channels.detailsByGroup);
        notify({ type: "success", message: t("channel_groups_page.saved") });
        return true;
      } catch (err: unknown) {
        setVisualValues(visualValues);
        const message = err instanceof Error ? err.message : t("channel_groups_page.save_failed");
        setError(message);
        notify({
          type: "error",
          message,
        });
        // Return false so the group editor can keep the modal open without
        // turning fire-and-forget updates (delete, etc.) into unhandled rejections.
        return false;
      } finally {
        setSaving(false);
      }
    },
    [
      availableChannelDetails,
      availableChannelDetailsByGroup,
      availableChannels,
      loadAvailableChannels,
      notify,
      t,
      visualValues,
    ],
  );

  // The simulation shows the key's scope and the AI accounts with their cooldowns, so the
  // backend also asks for the permissions of those two pages.
  const canWrite = auth?.can("routing.write") ?? true;
  const canSimulate =
    modelGateSupport.routingSimulation &&
    (auth?.can("api_keys.read") ?? true) &&
    (auth?.can("auth_files.read") ?? true);
  const simulatorPathRoutes = useMemo(
    () => visualValues.routingPathRoutes.map(({ path, group }) => ({ path, group })),
    [visualValues.routingPathRoutes],
  );

  const handleEditorChange = useCallback(
    async (patch: Partial<VisualConfigValues>): Promise<boolean> => {
      const nextValues: VisualConfigValues = { ...visualValues, ...patch };
      setVisualValues(nextValues);
      return persistValues(nextValues);
    },
    [persistValues, visualValues],
  );

  return (
    <div data-page-fill="md" className="flex min-h-0 flex-1 flex-col overflow-x-hidden">
      <PageHeader
        title={t("shell.nav_channel_groups")}
        actions={
          <>
            {canSimulate ? (
              <RoutingSimulatorButton pathRoutes={simulatorPathRoutes} disabled={loading || !loaded} />
            ) : null}
            {canWrite ? (
              <Button
                variant="primary"
                onClick={() => createGroupRef.current?.()}
                disabled={loading || saving || !loaded}
              >
                <Plus size={16} />
                {t("channel_groups_page.add_group")}
              </Button>
            ) : null}
          </>
        }
      />

      {/* flat：外壳内容区就是这一页的面板，容量卡和表格直接落在上面，不再套一张大卡片。 */}
      <Card
        flat
        className="md:flex md:min-h-0 md:flex-1 md:flex-col md:overflow-hidden"
        bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
        loading={loading && loaded}
      >
        {error && loaded ? (
          <Callout tone="danger" role="alert" className="mb-4">
            {error}
          </Callout>
        ) : null}

        <div className="space-y-4 md:flex md:min-h-0 md:flex-1 md:flex-col">
          <PoolCapacitySection />
          {error && !loaded ? (
            <EmptyState
              fill
              scene="error"
              title={t("channel_groups_page.load_failed")}
              description={error}
              action={
                <Button variant="secondary" size="sm" onClick={() => void loadPage()}>
                  {t("common.retry")}
                </Button>
              }
            />
          ) : (
            <RoutingConfigEditor
              hideHeader
              loading={loading && !loaded}
              createActionRef={createGroupRef}
              values={visualValues}
              disabled={loading || saving || !loaded || !canWrite}
              modelGateSupport={modelGateSupport}
              availableChannels={availableChannels}
              availableChannelDetails={availableChannelDetails}
              availableChannelDetailsByGroup={availableChannelDetailsByGroup}
              onRefreshAvailableChannels={refreshAvailableChannels}
              loadModelsForChannels={loadModelsForChannels}
              onChange={handleEditorChange}
            />
          )}
        </div>
      </Card>
    </div>
  );
}
