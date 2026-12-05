import { buildCcSwitchImportUrlForConfig } from "@code-proxy/domain/ccswitch/ccswitchImportLinks";
import type { CcSwitchImportConfigListItem } from "@code-proxy/domain/ccswitch/ccswitchImportConfigList";

type ChannelGroupRoute = { name?: string; "path-routes"?: readonly string[] };

/** The CC Switch deep link for one key and one preset. */
export function buildCcSwitchKeyImportUrl(input: {
  apiKey: string;
  providerName?: string;
  allowedChannelGroups?: readonly string[];
  config: CcSwitchImportConfigListItem;
  channelGroups: readonly ChannelGroupRoute[];
  baseUrl: string;
  usageLanguage: string;
}): string {
  const entryGroups = (input.allowedChannelGroups ?? [])
    .map((group) => String(group ?? "").trim().toLowerCase())
    .filter(Boolean);
  const matchingGroup =
    input.config.allowedChannelGroups.find((group) => entryGroups.includes(group)) ??
    input.config.allowedChannelGroups[0] ??
    "";
  const groupItem = input.channelGroups.find(
    (group) => String(group.name ?? "").trim().toLowerCase() === matchingGroup,
  );
  const groupRoutePath = Array.isArray(groupItem?.["path-routes"]) ? groupItem["path-routes"][0] : "";
  return buildCcSwitchImportUrlForConfig({
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    config: input.config,
    routePath: input.config.routePath || groupRoutePath || "",
    providerName: input.providerName,
    usageLanguage: input.usageLanguage,
  });
}
