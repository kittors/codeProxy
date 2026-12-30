import { preloadablePage } from "../preloadablePage";

const { Page, preload } = preloadablePage(() =>
  import("./TutorialsPage").then((m) => ({ default: m.TutorialsPage })),
);

export const tutorialsRoute = {
  path: "/access/tutorials",
  component: "tutorials",
  element: <Page />,
  auth: true,
  layout: "dashboard",
  nav: { labelKey: "shell.nav_tutorials" },
  requiredPermission: "tenant_settings.read",
  preload,
};
