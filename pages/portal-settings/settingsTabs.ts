import type { ConfigCapabilities } from "@code-proxy/api-client";

export const SETTINGS_TABS = ["features", "look", "notice", "address"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** 这个后端有哪几个标签：没声明的不出现。 */
export const settingsTabsOf = (capabilities: ConfigCapabilities): SettingsTab[] =>
  SETTINGS_TABS.filter((tab) =>
    tab === "look"
      ? capabilities.portalAppearance
      : tab === "notice"
        ? capabilities.announcements || capabilities.serviceStatus
        : true,
  );
