import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { ServiceStatus } from "../../data/serviceStatusApi";
import { ServiceNotice } from "../ServiceNotice";

const at = "2026-12-27T13:00:00Z";
const status = (notice: string | undefined, notice_at: string | undefined = at): ServiceStatus => ({
  enabled: false,
  pools: false,
  notice,
  notice_at,
});
const letter = () => screen.queryByTestId("portal-service-notice");
const gotIt = () => screen.queryByRole("button", { name: "Got it" });

/** jsdom 不排版：让文字「显示不全」。 */
const clipText = () =>
  vi
    .spyOn(HTMLElement.prototype, "scrollHeight", "get")
    .mockImplementation(function (this: HTMLElement) {
      return this.tagName === "P" ? 200 : 0;
    });

describe("ServiceNotice", () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage("en");
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("nothing to say leaves nothing on the page", () => {
    const { rerender } = render(<ServiceNotice status={null} />);
    rerender(<ServiceNotice status={status(undefined)} />);
    rerender(<ServiceNotice status={status("   ")} />);
    expect(letter()).not.toBeInTheDocument();
  });

  test("once put away it stays folded: after a reload, on a refresh, and on the other pages", async () => {
    const first = render(<ServiceNotice status={status("Maintenance at 23:00")} />);
    expect(letter()).not.toHaveAttribute("data-read");
    await userEvent.click(gotIt()!);
    expect(letter()).toHaveAttribute("data-read");
    expect(letter()).toHaveTextContent("Maintenance at 23:00");
    expect(letter()).toHaveFocus();
    // 每分钟重读一次，拿到的是同一条
    first.rerender(<ServiceNotice status={status("Maintenance at 23:00")} />);
    expect(gotIt()).not.toBeInTheDocument();
    first.unmount();

    render(<ServiceNotice status={status("Maintenance at 23:00")} />);
    expect(letter()).toHaveAttribute("data-read");
  });

  test("a secondary page only shows what has not been read", async () => {
    render(<ServiceNotice status={status("Maintenance at 23:00")} unreadOnly />);
    await userEvent.click(gotIt()!);
    expect(letter()).not.toBeInTheDocument();
  });

  test("two of them on screen, and another browser tab, follow at once", async () => {
    render(
      <>
        <ServiceNotice status={status("Maintenance at 23:00")} />
        <ServiceNotice status={status("Maintenance at 23:00")} unreadOnly />
      </>,
    );
    await userEvent.click(screen.getAllByRole("button", { name: "Got it" })[0]);
    expect(screen.getAllByTestId("portal-service-notice")).toHaveLength(1);

    // 另一个标签页清掉了记录
    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(screen.getAllByRole("button", { name: "Got it" })).toHaveLength(2);
  });

  test("a corrected typo is not news, a new notice is", async () => {
    const { rerender } = render(<ServiceNotice status={status("Maintenence at 23:00")} />);
    await userEvent.click(gotIt()!);
    // 小改：发布时间没变
    rerender(<ServiceNotice status={status("Maintenance at 23:00")} />);
    expect(letter()).toHaveAttribute("data-read");
    expect(letter()).toHaveTextContent("Maintenance at 23:00");
    rerender(<ServiceNotice status={status("Back to normal", "2026-12-27T15:30:00Z")} />);
    expect(letter()).not.toHaveAttribute("data-read");
    // 同样的话隔天再发一次，也是新公告
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice status={status("Back to normal", "2026-12-28T15:30:00Z")} />);
    expect(gotIt()).toBeInTheDocument();
  });

  test("switching between tenants does not bring back what was put away in either", async () => {
    const other = status("Hello from another tenant", "2026-12-20T08:00:00Z");
    const { rerender } = render(<ServiceNotice status={status("Maintenance at 23:00")} />);
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice status={other} />);
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice status={status("Maintenance at 23:00")} />);
    expect(gotIt()).not.toBeInTheDocument();
    rerender(<ServiceNotice status={other} />);
    expect(gotIt()).not.toBeInTheDocument();
  });

  test("a backend that gives no time is told apart by the words", async () => {
    const { rerender } = render(<ServiceNotice status={status("Maintenance", undefined)} />);
    rerender(<ServiceNotice status={{ enabled: false, pools: false, notice: "Maintenance" }} />);
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice status={{ enabled: false, pools: false, notice: "Something else" }} />);
    expect(gotIt()).toBeInTheDocument();
    expect(screen.queryByRole("time")).not.toBeInTheDocument();
  });

  test("a long one can be opened in full, before and after it is put away", async () => {
    clipText();
    render(<ServiceNotice status={status("line\n".repeat(20))} />);
    const more = screen.getByRole("button", { name: "Show all" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(more);
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.click(gotIt()!);
    expect(letter()).not.toHaveAttribute("data-open");
    await userEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(letter()).toHaveAttribute("data-open");
  });

  test("a short one offers nothing to open", () => {
    render(<ServiceNotice status={status("Short")} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  test("a browser that refuses to store still remembers it until the page is closed", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const { unmount } = render(
      <ServiceNotice status={status("Storage is full", "2026-12-26T01:00:00Z")} />,
    );
    await userEvent.click(gotIt()!);
    expect(letter()).toHaveAttribute("data-read");
    unmount();
    render(<ServiceNotice status={status("Storage is full", "2026-12-26T01:00:00Z")} />);
    expect(gotIt()).not.toBeInTheDocument();
    // 存得下之后恢复正常记录
    vi.restoreAllMocks();
    render(<ServiceNotice status={status("Another", "2026-12-26T02:00:00Z")} />);
    await userEvent.click(gotIt()!);
    expect(localStorage.getItem("code-proxy-portal-notice-read")).toContain("2026-12-26T01:00:00Z");
  });
});
