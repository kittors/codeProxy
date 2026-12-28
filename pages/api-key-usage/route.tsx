import { preloadablePage } from "../preloadablePage";

const { Page: ApiKeyUsagePage, preload: preloadApiKeyUsagePage } = preloadablePage(() =>
  import("./ApiKeyUsagePage").then((m) => ({ default: m.ApiKeyUsagePage })),
);

export const apiKeyUsageRoute = {
  path: "/key",
  // 已经发给用户的旧地址，付款完成后跳回来的也是它：一直保留。
  redirects: [{ from: "/apikey-usage", to: "/key", keepSearch: true }],
  element: <ApiKeyUsagePage />,
  auth: false,
  layout: "none",
  nav: null,
  preload: preloadApiKeyUsagePage,
};
