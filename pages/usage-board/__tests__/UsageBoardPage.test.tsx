import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  ApiError,
  type DailyConsumersResponse,
  type UsageBoardResponse,
} from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ThemeProvider } from "@code-proxy/ui";
import { UsageBoardPage } from "../UsageBoardPage";
import { account, board, consumers, DAYS, period, quota, SECOND, totals } from "./fixtures";

const mocks = vi.hoisted(() => ({
  accounts: vi.fn<(days: number) => Promise<UsageBoardResponse>>(),
  consumers: vi.fn<(days: number) => Promise<DailyConsumersResponse>>(),
  account: vi.fn<(subject: string, days: number) => Promise<UsageBoardResponse>>(),
  auth: { current: null as { can: (permission: string) => boolean } | null },
}));

vi.mock("@app/providers/AuthProvider", () => ({ useOptionalAuth: () => mocks.auth.current }));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  usageBoardApi: {
    accounts: mocks.accounts,
    consumers: mocks.consumers,
    account: mocks.account,
  },
}));

const open = (url = "/runtime/usage-board") =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[url]}>
        <UsageBoardPage />
      </MemoryRouter>
    </ThemeProvider>,
  );

const PERIODS = "/runtime/usage-board?tab=periods";

/** 每天那一屏：等矩阵画出来，返回它所在的卡片。 */
const daily = async () =>
  (await screen.findByRole("radiogroup", { name: "Metric shown in the chart" })).closest(
    "section",
  ) as HTMLElement;

/** jsdom 不排版，方块图量不到自己多大：给它一个真实的尺寸。 */
const giveRoom = () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(330);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
};

/** 第 n 个账号：名字和服务商都有规律，好按它们筛。 */
const many = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    account({
      subject: `codex:${index}`,
      name: `pool-${String(index + 1).padStart(3, "0")}@example.com`,
      plan: index % 2 === 0 ? "pro" : "plus",
      windows: [quota({ periods: [period({ used_percent: index % 100 })] })],
    }),
  );

const crowd = (count: number): DailyConsumersResponse => ({
  ...consumers(),
  consumers: Array.from({ length: count }, (_, index) => ({
    key: `eu:${index}`,
    label: `user-${index}`,
    kind: "user" as const,
    hint: "",
  })),
  rows: Array.from({ length: count }, (_, index) => ({
    day: DAYS[0],
    consumer: `eu:${index}`,
    account: "codex:a",
    ...totals(count - index, count - index),
  })),
});

describe("额度用量页", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    // 夹具里的日期是写死的；只钉时钟，不接管定时器，动画和请求照常走。
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T12:00:00") });
    mocks.accounts.mockReset().mockResolvedValue(board());
    mocks.consumers.mockReset().mockResolvedValue(consumers());
    mocks.account.mockReset().mockResolvedValue(board());
    mocks.auth.current = { can: () => true };
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("默认先看每天用了多少，14 天；重置周期在另一个标签", async () => {
    const user = userEvent.setup();
    open();
    await daily();
    expect(mocks.accounts.mock.calls[0][0]).toBe(14);
    expect(screen.queryByRole("region", { name: "ops@example.com" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Reset periods" }));
    expect(await screen.findByRole("region", { name: "ops@example.com" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("重置周期：每个账号一行，进行中的写明已用、花费和何时重置", async () => {
    open(PERIODS);
    const periods = await screen.findByRole("region", { name: "ops@example.com" });
    expect(within(periods).getByText("Resets in 4 days")).toBeInTheDocument();
    expect(within(periods).getByText("$60.00, 300 requests")).toBeInTheDocument();
    // 30% 花了 60 美元，整份约 200。
    expect(within(periods).getByText("Full ≈ $200.00")).toBeInTheDocument();
    expect(
      within(periods).getByRole("button", { name: /ops@example.com, .*Used 30%, Cost \$60\.00/ }),
    ).toBeInTheDocument();
  });

  test("点账号打开它自己的全部周期，另外取 90 天历史；点一行换成那个周期", async () => {
    const user = userEvent.setup();
    const early = period({
      started_at: "2026-12-17T00:00:00Z",
      ended_at: "2026-12-22T00:00:00Z",
      due_at: "2026-12-24T00:00:00Z",
      early: true,
      used_percent: 72,
    });
    // 列表里只有眼下这个周期，更早的那个来自单账号的历史。
    mocks.account.mockResolvedValue({
      ...board([account({ windows: [quota({ periods: [early, period()] })] })]),
      days: Array.from({ length: 14 }, (_, index) => `2026-12-${14 + index}`),
    });
    open(PERIODS);
    await user.click(await screen.findByRole("button", { name: "ops@example.com" }));
    const dialog = await screen.findByRole("dialog", { name: /ops@example.com/ });
    expect(mocks.account.mock.calls[0].slice(0, 2)).toEqual(["codex:a", 90]);
    await waitFor(() => expect(within(dialog).getAllByRole("row")).toHaveLength(3));
    const rows = within(dialog).getAllByRole("row");
    // 最近的在最上面，打开时选中它。
    expect(rows[1]).toHaveTextContent("Running");
    expect(within(rows[1]).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    expect(rows[2]).toHaveTextContent("Early reset");
    await user.click(rows[2]);
    expect(within(rows[2]).getByRole("button")).toHaveAttribute("aria-pressed", "true");
    // 时间轴上那一格也跟着选中。
    expect(
      within(dialog).getByRole("button", { name: /ops@example.com, .*Used 72%/ }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("历史没取到时，照常看列表里已有的周期", async () => {
    mocks.account.mockRejectedValue(new Error("boom"));
    open(`${PERIODS}&account=codex:a`);
    const dialog = await screen.findByRole("dialog", { name: /ops@example.com/ });
    expect(within(dialog).getAllByRole("row")).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("账号多时分页，一页放得下就没有分页条", async () => {
    const user = userEvent.setup();
    mocks.accounts.mockResolvedValue(board(many(23)));
    open(PERIODS);
    const pager = await screen.findByRole("navigation", { name: /pagination/i });
    expect(screen.getAllByRole("region")).toHaveLength(10);
    // 默认用得最多的在前。
    expect(screen.getAllByRole("region")[0]).toHaveAccessibleName("pool-023@example.com");
    await user.click(within(pager).getByRole("button", { name: "Page 3" }));
    expect(screen.getAllByRole("region")).toHaveLength(3);

    await user.type(screen.getByRole("searchbox"), "pool-004 pool-005");
    await waitFor(() => expect(screen.getAllByRole("region")).toHaveLength(2));
    expect(screen.queryByRole("navigation", { name: /pagination/i })).toBeNull();
  });

  test("筛不到账号时说明原因，清除筛选就回来", async () => {
    const user = userEvent.setup();
    open(`${PERIODS}&q=nobody`);
    expect(await screen.findByText("No matching accounts")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("region", { name: "ops@example.com" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  test("点账号看是谁用的，再点一次回到全部", async () => {
    giveRoom();
    const user = userEvent.setup();
    open();
    const view = await daily();
    await user.click(within(view).getByRole("radio", { name: /Cost/ }));
    const list = within(view).getByRole("complementary");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);

    const name = within(view).getByRole("button", { name: "lab@example.com" });
    await user.click(name);
    expect(name).toHaveAttribute("aria-pressed", "true");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Ben");

    await user.click(name);
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  test("点方块换到那个人的另一头，看用了哪些账号", async () => {
    giveRoom();
    const user = userEvent.setup();
    open();
    const view = await daily();
    await user.click(within(view).getByRole("radio", { name: /Cost/ }));
    const list = within(view).getByRole("complementary");
    await user.click(within(list).getByRole("button", { name: /^Ben, / }));
    expect(within(view).getByRole("radio", { name: "By user" })).toBeChecked();
    expect(within(view).getByRole("button", { name: "Ben" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(list).toHaveTextContent("Accounts used");
    expect(within(list).getByRole("button", { name: /^lab@example\.com, / })).toBeInTheDocument();
  });

  test("几百个用户时图上只画大户，完整名单能搜、能分页", async () => {
    giveRoom();
    mocks.consumers.mockResolvedValue(crowd(120));
    const user = userEvent.setup();
    open();
    const view = await daily();
    await user.click(within(view).getByRole("radio", { name: /Cost/ }));
    const panel = within(view).getByRole("complementary");
    expect(within(panel).getAllByRole("listitem").length).toBeLessThanOrEqual(16);
    expect(panel).toHaveTextContent("120");

    await user.click(within(panel).getByRole("button", { name: "Full list" }));
    const dialog = await screen.findByRole("dialog", { name: "Who used it" });
    expect(within(dialog).getAllByRole("row")).toHaveLength(51);
    expect(within(dialog).getByRole("navigation", { name: /pagination/i })).toBeInTheDocument();
    await user.type(within(dialog).getByRole("searchbox"), "user-117");
    await waitFor(() => expect(within(dialog).getAllByRole("row")).toHaveLength(2));
    expect(within(dialog).queryByRole("navigation", { name: /pagination/i })).toBeNull();
  });

  test("按用户看：每人一行，点开是用了哪些账号", async () => {
    giveRoom();
    const user = userEvent.setup();
    open();
    const view = await daily();
    await user.click(within(view).getByRole("radio", { name: "By user" }));
    await user.click(within(view).getByRole("button", { name: "Ben" }));
    const list = within(view).getByRole("complementary");
    expect(list).toHaveTextContent("Accounts used");
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("lab@example.com");
  });

  test("没有监控中心权限时不请求用户数据，也不出现按用户看", async () => {
    mocks.auth.current = { can: (permission) => permission === "auth_files.read" };
    open();
    const view = await daily();
    expect(mocks.consumers).not.toHaveBeenCalled();
    expect(within(view).queryByRole("radio", { name: "By user" })).toBeNull();
    expect(within(view).queryByRole("complementary")).toBeNull();
  });

  test("用户数据没取到时，账号那一半照常显示", async () => {
    mocks.consumers.mockRejectedValue(new Error("boom"));
    open();
    const view = await daily();
    expect(within(view).queryByRole("radio", { name: "By user" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("地址栏里的天数和服务商生效", async () => {
    open(`${PERIODS}&days=30&provider=claude`);
    expect(await screen.findByRole("region", { name: "lab@example.com" })).toBeInTheDocument();
    expect(mocks.accounts.mock.calls[0][0]).toBe(30);
    expect(screen.queryByRole("region", { name: "ops@example.com" })).toBeNull();
  });

  test("从没读到过额度时默认看费用，占额度那格写明没有读数", async () => {
    mocks.accounts.mockResolvedValue(board([account({ windows: [] }), { ...SECOND, windows: [] }]));
    open();
    const view = await daily();
    expect(within(view).getByRole("radio", { name: /Cost/ })).toBeChecked();
    expect(within(view).getByRole("radio", { name: /Quota used per day/ })).toHaveTextContent(
      "No reading",
    );
  });

  test("旧后端没有接口时说明要升级，不显示成报错", async () => {
    mocks.accounts.mockRejectedValue(new ApiError({ message: "not found", status: 404 }));
    open();
    expect(await screen.findByText("Backend upgrade needed")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("取数失败可以重试", async () => {
    const user = userEvent.setup();
    mocks.accounts.mockRejectedValueOnce(new ApiError({ message: "db down", status: 500 }));
    open();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("db down");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    await daily();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
