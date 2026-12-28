import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  preload: vi.fn((_to: string) => Promise.resolve()),
  snapshot: null as { managementKey: string } | null,
}));

vi.mock("@code-proxy/api-client", () => ({ peekPersistedAuthSnapshot: () => mocks.snapshot }));
vi.mock("@pages/registry", () => ({
  pageRoutes: [
    { path: "/login", auth: false },
    {
      path: "/key-lookup",
      auth: false,
      redirects: [{ from: "/old-key-lookup", to: "/key-lookup", keepSearch: true }],
    },
    { path: "/dashboard", auth: true, redirects: [{ from: "/", to: "/dashboard" }] },
    { path: "/runtime/request-logs", auth: true },
  ],
  preloadPageRoute: mocks.preload,
}));

import { preloadInitialPage } from "../preloadInitialPage";

beforeEach(() => {
  mocks.preload.mockImplementation(() => Promise.resolve());
});
afterEach(() => {
  mocks.snapshot = null;
});

test.each([
  ["有登录态，打开深层页面", true, "/runtime/request-logs", "/runtime/request-logs"],
  ["有登录态，打开根地址", true, "/", "/"],
  ["有登录态，打开登录页会被带去仪表盘", true, "/login", "/dashboard"],
  ["没有登录态，任何后台页都先到登录页", false, "/runtime/request-logs", "/login"],
  ["公开页不看登录态", false, "/key-lookup", "/key-lookup"],
  ["公开页的旧地址也不会去预载登录页", false, "/old-key-lookup", "/old-key-lookup"],
])("%s", (_name, signedIn, pathname, expected) => {
  mocks.snapshot = signedIn ? { managementKey: "cps_x" } : null;
  preloadInitialPage(pathname);
  expect(mocks.preload).toHaveBeenCalledExactlyOnceWith(expected);
});

test("下载失败不抛未处理的异常，留给页面渲染时处理", async () => {
  mocks.preload.mockImplementation(() => Promise.reject(new Error("offline")));
  expect(() => preloadInitialPage("/login")).not.toThrow();
  await Promise.resolve();
});
