import { render, screen, within } from "@testing-library/react";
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
import { account, board, consumers, period, quota, SECOND } from "./fixtures";

const mocks = vi.hoisted(() => ({
  accounts: vi.fn<(days: number) => Promise<UsageBoardResponse>>(),
  consumers: vi.fn<(days: number) => Promise<DailyConsumersResponse>>(),
  auth: { current: null as { can: (permission: string) => boolean } | null },
}));

vi.mock("@app/providers/AuthProvider", () => ({ useOptionalAuth: () => mocks.auth.current }));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  usageBoardApi: { accounts: mocks.accounts, consumers: mocks.consumers },
}));

const open = (url = "/runtime/usage-board") =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[url]}>
        <UsageBoardPage />
      </MemoryRouter>
    </ThemeProvider>,
  );

const card = async (title: string) =>
  (await screen.findByRole("heading", { name: title })).closest("section") as HTMLElement;

describe("额度用量页", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    // 夹具里的日期是写死的；只钉时钟，不接管定时器，动画和请求照常走。
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T12:00:00") });
    mocks.accounts.mockReset().mockResolvedValue(board());
    mocks.consumers.mockReset().mockResolvedValue(consumers());
    mocks.auth.current = { can: () => true };
  });
  afterEach(() => vi.useRealTimers());

  test("默认 14 天：每个账号一行周期，进行中的写明已用、花费和何时重置", async () => {
    open();
    const periods = await screen.findByRole("region", { name: "ops@example.com" });
    expect(mocks.accounts.mock.calls[0][0]).toBe(14);
    expect(within(periods).getByText("Resets in 4 days")).toBeInTheDocument();
    expect(within(periods).getByText("$60.00, 300 requests")).toBeInTheDocument();
    // 30% 花了 60 美元，整份约 200。
    expect(within(periods).getByText("Full ≈ $200.00")).toBeInTheDocument();
    expect(
      within(periods).getByRole("button", { name: /ops@example.com, .*Used 30%, Cost \$60\.00/ }),
    ).toBeInTheDocument();
  });

  test("展开账号能看到每个周期的明细表", async () => {
    const user = userEvent.setup();
    mocks.accounts.mockResolvedValue(
      board([
        account({
          windows: [
            quota({
              periods: [
                period({
                  started_at: "2026-12-17T00:00:00Z",
                  ended_at: "2026-12-22T00:00:00Z",
                  due_at: "2026-12-24T00:00:00Z",
                  early: true,
                }),
                period(),
              ],
            }),
          ],
        }),
      ]),
    );
    open();
    const toggle = await screen.findByRole("button", { name: "ops@example.com", expanded: false });
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const table = screen.getByRole("table", { name: "" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    // 最近的在最上面。
    expect(rows[1]).toHaveTextContent("Running");
    expect(rows[2]).toHaveTextContent("Early reset");
  });

  test("点账号看是谁用的，再点一次回到全部", async () => {
    const user = userEvent.setup();
    open();
    const daily = await card("Daily usage");
    await user.click(within(daily).getByRole("radio", { name: /Cost/ }));
    const list = within(daily).getByRole("complementary");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);

    const name = within(daily).getByRole("button", { name: "lab@example.com" });
    await user.click(name);
    expect(name).toHaveAttribute("aria-pressed", "true");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Ben");

    await user.click(name);
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  test("按用户看：每人一行，点开是用了哪些账号", async () => {
    const user = userEvent.setup();
    open();
    const daily = await card("Daily usage");
    await user.click(within(daily).getByRole("radio", { name: "By user" }));
    await user.click(within(daily).getByRole("button", { name: "Ben" }));
    const list = within(daily).getByRole("complementary");
    expect(list).toHaveTextContent("Accounts used");
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("lab@example.com");
  });

  test("没有监控中心权限时不请求用户数据，也不出现按用户看", async () => {
    mocks.auth.current = { can: (permission) => permission === "auth_files.read" };
    open();
    const daily = await card("Daily usage");
    expect(mocks.consumers).not.toHaveBeenCalled();
    expect(within(daily).queryByRole("radio", { name: "By user" })).toBeNull();
    expect(within(daily).queryByRole("complementary")).toBeNull();
  });

  test("用户数据没取到时，账号那一半照常显示", async () => {
    mocks.consumers.mockRejectedValue(new Error("boom"));
    open();
    const daily = await card("Daily usage");
    expect(within(daily).queryByRole("radio", { name: "By user" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("地址栏里的天数和服务商生效", async () => {
    open("/runtime/usage-board?days=30&provider=claude");
    expect(await screen.findByRole("region", { name: "lab@example.com" })).toBeInTheDocument();
    expect(mocks.accounts.mock.calls[0][0]).toBe(30);
    expect(screen.queryByRole("region", { name: "ops@example.com" })).toBeNull();
  });

  test("从没读到过额度时默认看费用，占额度那格写明没有读数", async () => {
    mocks.accounts.mockResolvedValue(board([account({ windows: [] }), { ...SECOND, windows: [] }]));
    open();
    const daily = await card("Daily usage");
    expect(within(daily).getByRole("radio", { name: /Cost/ })).toBeChecked();
    expect(within(daily).getByRole("radio", { name: /Quota used per day/ })).toHaveTextContent(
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
    expect(await screen.findByRole("region", { name: "ops@example.com" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
