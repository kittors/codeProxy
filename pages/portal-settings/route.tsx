import { preloadablePage } from "../preloadablePage";

const { Page, preload } = preloadablePage(() =>
  import("./PortalSettingsPage").then((m) => ({ default: m.PortalSettingsPage })),
);

export const portalSettingsRoute = {
  path: "/access/portal-settings",
  component: "portal-settings",
  element: <Page />,
  auth: true,
  layout: "dashboard",
  nav: { labelKey: "shell.nav_portal_settings" },
  requiredPermission: "tenant_settings.read",
  preload,
};
