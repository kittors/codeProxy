import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { UsageLogsResponse } from "@code-proxy/api-client/endpoints/usage";
import { logsAnswer, openFacet, openFilters, renderRequestLogsPage } from "./requestLogsTestKit";

const mocks = vi.hoisted(() => ({ getUsageLogs: vi.fn() }));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...mod,
    usageApi: { ...mod.usageApi, getUsageLogs: mocks.getUsageLogs },
    configApi: { ...mod.configApi, getRequestLogBodyStorage: async () => false },
  };
});

const filters: Partial<UsageLogsResponse["filters"]> = {
  api_key_ids: ["key-many", "key-dear"],
  api_key_id_names: { "key-many": "Many", "key-dear": "Dear" },
  api_key_id_counts: { "key-many": 1200, "key-dear": 7 },
  models: ["a-cheap", "b-dear"],
};
const totals: UsageLogsResponse["filters"]["totals"] = {
  api_key_ids: {
    "key-many": { requests: 1200, cost: 3.5 },
    "key-dear": { requests: 7, cost: 1840.25 },
  },
  models: { "a-cheap": { requests: 9, cost: 0.02 }, "b-dear": { requests: 1198, cost: 1843.73 } },
  channels: {},
  client_names: {},
};

const rowsOf = (list: HTMLElement) =>
  within(list)
    .getAllByRole("option")
    .map((option) => option.textContent);

describe("请求日志筛选：按请求数或费用排名", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });
  afterEach(async () => {
    await i18n.changeLanguage("zh-CN");
    window.localStorage.clear();
    mocks.getUsageLogs.mockReset();
  });

  test("默认按请求数排，换成费用后每一项写金额并重新排序，换维度、下次打开都记得", async () => {
    const user = userEvent.setup();
    mocks.getUsageLogs.mockResolvedValue(
      logsAnswer([], { capabilities: { apiKeyIdFilters: true }, filters: { ...filters, totals } }),
    );
    const page = renderRequestLogsPage();
    await waitFor(() => expect(mocks.getUsageLogs).toHaveBeenCalledTimes(1));

    let list = await openFacet(user, "User / key");
    expect(rowsOf(list)).toEqual(["Many1,200", "Dear7"]);
    const rank = screen.getByRole("group", { name: "Rank by" });
    expect(within(rank).getByRole("button", { name: "Requests" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(within(rank).getByRole("button", { name: "Cost" }));
    expect(rowsOf(screen.getByRole("listbox"))).toEqual(["Dear$1,840.25", "Many$3.50"]);
    list = await openFacet(user, "Model");
    expect(rowsOf(list)).toEqual(["b-dear$1,843.73", "a-cheap$0.02"]);
    // 换个数字看不用重新查库。
    expect(mocks.getUsageLogs).toHaveBeenCalledTimes(1);

    page.unmount();
    renderRequestLogsPage();
    await waitFor(() => expect(mocks.getUsageLogs).toHaveBeenCalledTimes(2));
    expect(rowsOf(await openFacet(user, "User / key"))).toEqual(["Dear$1,840.25", "Many$3.50"]);
  });

  test("后端没给每一项的费用（旧版本）就没有切换，也不受上次的选择影响", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("request-logs.facet-rank.v1", JSON.stringify("cost"));
    mocks.getUsageLogs.mockResolvedValue(
      logsAnswer([], { capabilities: { apiKeyIdFilters: true }, filters }),
    );
    renderRequestLogsPage();
    await waitFor(() => expect(mocks.getUsageLogs).toHaveBeenCalledTimes(1));
    await openFilters(user);
    expect(rowsOf(await openFacet(user, "User / key"))).toEqual(["Many1,200", "Dear7"]);
    expect(screen.queryByRole("group", { name: "Rank by" })).toBeNull();
  });
});
