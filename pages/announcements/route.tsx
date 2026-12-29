import { preloadablePage } from "../preloadablePage";

const { Page, preload } = preloadablePage(() =>
  import("./AnnouncementsPage").then((m) => ({ default: m.AnnouncementsPage })),
);

export const announcementsRoute = {
  path: "/access/announcements",
  component: "announcements",
  element: <Page />,
  auth: true,
  layout: "dashboard",
  nav: { labelKey: "shell.nav_announcements" },
  requiredPermission: "tenant_settings.read",
  preload,
};
