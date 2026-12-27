import { preloadablePage } from "../preloadablePage";

const { Page, preload } = preloadablePage(() =>
  import("./UsageBoardPage").then((m) => ({ default: m.UsageBoardPage })),
);

export const usageBoardRoute = {
  path: "/runtime/usage-board",
  component: "usage-board",
  element: <Page />,
  auth: true,
  layout: "dashboard",
  nav: { labelKey: "nav.usage_board" },
  // 和 AI 账号列表同一批人看；谁用了这些账号另要监控中心的权限，页面里再判断。
  requiredPermission: "auth_files.read",
  preload,
};
