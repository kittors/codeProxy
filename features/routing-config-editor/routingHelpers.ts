import type { useTranslation } from "react-i18next";
import type { ChannelGroupChannelDetail } from "@code-proxy/api-client/endpoints/channel-groups";
import {
  NO_ROUTING_CONFIG_SUPPORT,
  type RoutingConfigSupport,
} from "@code-proxy/api-client/endpoints/routing-config";
import type {
  RoutingChannelGroupEntry,
  RoutingChannelGroupMatchMode,
  RoutingChannelGroupMemberEntry,
  RoutingDistribution,
  RoutingPathRouteEntry,
  RoutingScheduling,
  RoutingStrategy,
  VisualConfigValues,
} from "@features/visual-config-editor";
import {
  defaultScheduling,
  makeClientId,
  strategyFromScheduling,
} from "@features/visual-config-editor";
import {
  createModelSelectionDraft,
  serializeModelSelection,
  type ModelSelectionDraft,
} from "./modelSelectionDraft";
import {
  emptyStreamGuardsDraft,
  streamGuardsToEntry,
  type StreamGuardsDraft,
} from "./streamGuards";
import type { RoutingModelOption, RoutingModelLoadResult } from "./types";

const RESERVED_ROUTE_PREFIXES = new Set([
  "manage",
  "management.html",
  "v0",
  "v1",
  "v1beta",
  "api",
  "anthropic",
  "codex",
]);

export function normalizeRoutingStrategy(value: unknown): RoutingStrategy {
  return value === "fill-first" || value === "session-sticky" ? value : "round-robin";
}

export function distributionLabel(
  t: ReturnType<typeof useTranslation>["t"],
  distribution: RoutingDistribution,
) {
  if (distribution === "least-load") {
    return t("channel_groups_page.distribution_least_load");
  }
  if (distribution === "fill-first") {
    return t("channel_groups_page.distribution_fill_first");
  }
  if (distribution === "reset-aware") {
    return t("channel_groups_page.distribution_reset_aware");
  }
  return t("channel_groups_page.distribution_weighted");
}

/**
 * Summarises a group's scheduling for the table. Stickiness is an additional
 * constraint on top of the distribution, so it is appended rather than shown
 * instead of it.
 */
export function schedulingLabel(
  t: ReturnType<typeof useTranslation>["t"],
  scheduling: RoutingScheduling,
) {
  const base = distributionLabel(t, scheduling.distribution);
  if (!scheduling.sticky.enabled) return base;
  return `${base} · ${t("channel_groups_page.sticky_badge")}`;
}

export function cloneMembers(members: RoutingChannelGroupMemberEntry[]): RoutingChannelGroupMemberEntry[] {
  return members.map((member) => ({
    id: member.id || makeClientId(),
    name: member.name,
    priority: member.priority,
  }));
}

export function syncDraftChannels(
  currentChannels: RoutingChannelGroupMemberEntry[],
  selectedChannels: string[],
): RoutingChannelGroupMemberEntry[] {
  const existing = new Map(
    currentChannels
      .map((channel) => [channel.name.trim().toLowerCase(), channel] as const)
      .filter(([name]) => name),
  );

  return selectedChannels
    .map((channelName) => channelName.trim())
    .filter((channelName, index, list) => channelName && list.indexOf(channelName) === index)
    .map((channelName) => {
      const matched = existing.get(channelName.toLowerCase());
      return matched
        ? { ...matched, name: channelName }
        : { id: makeClientId(), name: channelName, priority: "" };
    });
}

export function parsePriority(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function normalizeRoutePathInput(value: string): string {
  let trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol && parsed.host) {
      trimmed = decodeURIComponent(parsed.pathname || "");
    }
  } catch {
    // Keep non-URL inputs as-is.
  }

  const queryIndex = trimmed.search(/[?#]/);
  if (queryIndex >= 0) {
    trimmed = trimmed.slice(0, queryIndex);
  }

  trimmed = trimmed.replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "";

  const segments = trimmed.split("/");
  for (const segment of segments) {
    if (!segment) return "";
    if (Array.from(segment).some((char) => !/[\p{L}\p{N}_-]/u.test(char))) {
      return "";
    }
  }

  return `/${trimmed}`;
}

export function routePathInputIsRoot(value: string): boolean {
  let trimmed = value.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol && parsed.host) {
      trimmed = decodeURIComponent(parsed.pathname || "");
    }
  } catch {
    // Keep non-URL inputs as-is.
  }

  const queryIndex = trimmed.search(/[?#]/);
  if (queryIndex >= 0) {
    trimmed = trimmed.slice(0, queryIndex);
  }
  return trimmed.replace(/^\/+|\/+$/g, "") === "";
}

export function routePathUsesReservedPrefix(path: string): boolean {
  const firstSegment = path.replace(/^\/+/, "").split("/")[0]?.toLowerCase() ?? "";
  return RESERVED_ROUTE_PREFIXES.has(firstSegment);
}

export function summarizeList(values: string[], moreLabel: string): string {
  if (values.length === 0) return "";
  if (values.length === 1) return values[0];
  return `${values[0]}${moreLabel.replace("{{count}}", String(values.length - 1))}`;
}

export function summarizePriorityMode(
  members: RoutingChannelGroupMemberEntry[],
  roundRobinLabel: string,
  priorityShortLabel: string,
): string {
  const prioritized = members
    .map((member) => ({
      name: member.name.trim(),
      priority: parsePriority(member.priority),
    }))
    .filter((member) => member.name && member.priority !== null);

  if (prioritized.length === 0) return roundRobinLabel;

  const distinct = new Set(prioritized.map((member) => member.priority));
  if (distinct.size <= 1) return roundRobinLabel;

  const top = prioritized.reduce((best, current) => {
    if (!best || (current.priority ?? 0) > (best.priority ?? 0)) return current;
    return best;
  }, prioritized[0]);
  if (!top.priority) return roundRobinLabel;
  return `${top.name} · ${priorityShortLabel.replace("{{value}}", String(top.priority))}`;
}

export function normalizeChannelName(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeTagName(value: string): string {
  return value.trim().replace(/\s+/g, "-").toLowerCase();
}

export function normalizeRoutingModelOption(model: RoutingModelLoadResult): RoutingModelOption | null {
  if (typeof model === "string") {
    const id = model.trim();
    return id ? { id } : null;
  }
  const id = String(model.id ?? "").trim();
  if (!id) return null;
  return {
    id,
    owned_by: model.owned_by,
    description: model.description,
    pricing: model.pricing,
  };
}

export function readChannelDisplayTags(detail?: ChannelGroupChannelDetail | null): string[] {
  if (!detail?.display_tags || !Array.isArray(detail.display_tags)) return [];
  return detail.display_tags
    .map((tag) => (typeof tag === "string" ? tag.trim() : ""))
    .filter((tag, index, list) => Boolean(tag) && list.indexOf(tag) === index);
}

export function syncDraftTags(selectedTags: string[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  selectedTags.forEach((tag) => {
    const normalized = normalizeTagName(tag);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    tags.push(normalized);
  });
  return tags;
}

export function channelMatchesTags(
  channelName: string,
  tags: string[],
  detailsByName: Record<string, ChannelGroupChannelDetail>,
): boolean {
  if (tags.length === 0) return false;
  const detail = detailsByName[normalizeChannelName(channelName)];
  const displayTags = readChannelDisplayTags(detail).map(normalizeTagName);
  if (displayTags.length === 0) return false;
  const selected = new Set(tags.map(normalizeTagName).filter(Boolean));
  return displayTags.some((tag) => selected.has(tag));
}

export function isDisabledChannel(detail?: ChannelGroupChannelDetail | null): boolean {
  return detail?.disabled === true;
}

export const SYSTEM_DEFAULT_GROUP_NAME = "default";
export const SYSTEM_DEFAULT_GROUP_ID = "system-default-root";

export type GroupDraft = {
  name: string;
  description: string;
  scheduling: RoutingScheduling;
  excludeFromDefault: boolean;
  matchMode: RoutingChannelGroupMatchMode;
  channels: RoutingChannelGroupMemberEntry[];
  tags: string[];
  models: ModelSelectionDraft;
  streamGuards: StreamGuardsDraft;
  routes: RoutingPathRouteEntry[];
};

export const EMPTY_ROUTE_DRAFT = (): RoutingPathRouteEntry => ({
  id: makeClientId(),
  path: "",
  group: "",
  stripPrefix: true,
  fallback: "none",
});

export const createEmptyGroupDraft = (
  support: RoutingConfigSupport = NO_ROUTING_CONFIG_SUPPORT,
): GroupDraft => ({
  name: "",
  description: "",
  scheduling: defaultScheduling(),
  excludeFromDefault: false,
  matchMode: "channels",
  channels: [],
  tags: [],
  models: createModelSelectionDraft(support),
  streamGuards: emptyStreamGuardsDraft(),
  routes: [{ ...EMPTY_ROUTE_DRAFT() }],
});

export function buildGroupDraftSavePatch(params: {
  values: VisualConfigValues;
  groupDraft: GroupDraft;
  groupEditorId: string | null;
  editingSystemDefaultGroup: boolean;
  primaryRoute: RoutingPathRouteEntry;
  normalizedPrimaryRoutePath: string;
  resolvedDraftChannels: RoutingChannelGroupMemberEntry[];
}): Partial<VisualConfigValues> {
  const {
    values,
    groupDraft,
    groupEditorId,
    editingSystemDefaultGroup,
    primaryRoute,
    normalizedPrimaryRoutePath,
    resolvedDraftChannels,
  } = params;
  const savedFields = {
    ...serializeModelSelection(groupDraft.models),
    ...streamGuardsToEntry(groupDraft.streamGuards),
  };

  if (editingSystemDefaultGroup) {
    const existingDefault = values.routingChannelGroups.find(
      (group) => group.name.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME,
    );
    const defaultGroup: RoutingChannelGroupEntry = {
      id: existingDefault?.id ?? makeClientId(),
      name: SYSTEM_DEFAULT_GROUP_NAME,
      description: existingDefault?.description ?? "",
      strategy: strategyFromScheduling(groupDraft.scheduling),
      scheduling: groupDraft.scheduling,
      excludeFromDefault: false,
      matchMode: "channels",
      // Membership of the root group is implicit (every channel without a
      // prefix), so the draft's channel rows exist only to carry weights.
      // Serialization keeps them out of `match.channels` to avoid freezing
      // today's channel list into an explicit match.
      channels: cloneMembers(groupDraft.channels),
      tags: [],
      ...savedFields,
    };
    const defaultRoutes = values.routingPathRoutes.filter(
      (route) => route.group.trim().toLowerCase() === SYSTEM_DEFAULT_GROUP_NAME,
    );
    return {
      routingChannelGroups: existingDefault
        ? values.routingChannelGroups.map((group) =>
            group.id === existingDefault.id ? defaultGroup : group,
          )
        : [defaultGroup, ...values.routingChannelGroups],
      routingPathRoutes: [
        ...values.routingPathRoutes.filter(
          (route) => route.group.trim().toLowerCase() !== SYSTEM_DEFAULT_GROUP_NAME,
        ),
        ...defaultRoutes,
      ],
    };
  }

  const groupName = groupDraft.name.trim();
  const normalizedDraft: RoutingChannelGroupEntry = {
    id: groupEditorId ?? makeClientId(),
    name: groupName,
    description: groupDraft.description.trim(),
    strategy: strategyFromScheduling(groupDraft.scheduling),
    scheduling: groupDraft.scheduling,
    excludeFromDefault:
      groupDraft.excludeFromDefault && groupName.toLowerCase() !== SYSTEM_DEFAULT_GROUP_NAME,
    matchMode: groupDraft.matchMode,
    tags: groupDraft.matchMode === "tags" ? syncDraftTags(groupDraft.tags) : [],
    ...savedFields,
    channels: (groupDraft.matchMode === "tags" ? resolvedDraftChannels : groupDraft.channels)
      .map((channel) => ({
        id: channel.id || makeClientId(),
        name: channel.name.trim(),
        priority: channel.priority.trim(),
      }))
      .filter((channel) => channel.name && (groupDraft.matchMode !== "tags" || channel.priority)),
  };
  const normalizedRoute = {
    ...primaryRoute,
    id: primaryRoute.id || makeClientId(),
    path: normalizedPrimaryRoutePath,
    group: groupName,
  };
  const normalizedRoutes = normalizedRoute.path
    ? [
        {
          ...normalizedRoute,
          group: groupName,
        },
      ]
    : [];

  if (groupEditorId) {
    const previousGroup = values.routingChannelGroups.find((group) => group.id === groupEditorId);
    const previousGroupName = previousGroup?.name.trim().toLowerCase() ?? "";
    const otherRoutes = values.routingPathRoutes.filter(
      (route) => route.group.trim().toLowerCase() !== previousGroupName,
    );
    return {
      routingChannelGroups: values.routingChannelGroups.map((group) =>
        group.id === groupEditorId ? normalizedDraft : group,
      ),
      routingPathRoutes: [...otherRoutes, ...normalizedRoutes],
    };
  }

  return {
    routingChannelGroups: [...values.routingChannelGroups, normalizedDraft],
    routingPathRoutes: [...values.routingPathRoutes, ...normalizedRoutes],
  };
}
