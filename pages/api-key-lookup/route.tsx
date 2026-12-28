import { preloadablePage } from "../preloadablePage";

const { Page: ApiKeyLookupPage, preload: preloadApiKeyLookupPage } = preloadablePage(() =>
  import("./ApiKeyLookupPage").then((m) => ({ default: m.ApiKeyLookupPage })),
);

export const apiKeyLookupRoute = {
  path: "/portal",
  // 已经发给用户的旧地址，付款完成后跳回来的也是它：一直保留。
  redirects: [{ from: "/apikey-lookup", to: "/portal", keepSearch: true }],
  element: <ApiKeyLookupPage />,
  auth: false,
  layout: "none",
  nav: null,
  preload: preloadApiKeyLookupPage,
};
