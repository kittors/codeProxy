import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { ServiceStatus } from "../../data/serviceStatusApi";
import type { PublicAnnouncement } from "../../data/announcementsApi";
import { noticesOf } from "../notices";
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
    const { rerender } = render(<ServiceNotice notices={noticesOf(null, null)} />);
    rerender(<ServiceNotice notices={noticesOf(null, status(undefined))} />);
    rerender(<ServiceNotice notices={noticesOf(null, status("   "))} />);
    expect(letter()).not.toBeInTheDocument();
  });

  test("once put away it stays folded: after a reload, on a refresh, and on the other pages", async () => {
    const first = render(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />);
    expect(letter()).not.toHaveAttribute("data-read");
    await userEvent.click(gotIt()!);
    expect(letter()).toHaveAttribute("data-read");
    expect(letter()).toHaveTextContent("Maintenance at 23:00");
    expect(letter()).toHaveFocus();
    // 每分钟重读一次，拿到的是同一条
    first.rerender(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />);
    expect(gotIt()).not.toBeInTheDocument();
    first.unmount();

    render(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />);
    expect(letter()).toHaveAttribute("data-read");
  });

  test("a secondary page only shows what has not been read", async () => {
    render(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} unreadOnly />);
    await userEvent.click(gotIt()!);
    expect(letter()).not.toBeInTheDocument();
  });

  test("two of them on screen, and another browser tab, follow at once", async () => {
    render(
      <>
        <ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />
        <ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} unreadOnly />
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
    const { rerender } = render(<ServiceNotice notices={noticesOf(null, status("Maintenence at 23:00"))} />);
    await userEvent.click(gotIt()!);
    // 小改：发布时间没变
    rerender(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />);
    expect(letter()).toHaveAttribute("data-read");
    expect(letter()).toHaveTextContent("Maintenance at 23:00");
    rerender(<ServiceNotice notices={noticesOf(null, status("Back to normal", "2026-12-27T15:30:00Z"))} />);
    expect(letter()).not.toHaveAttribute("data-read");
    // 同样的话隔天再发一次，也是新公告
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice notices={noticesOf(null, status("Back to normal", "2026-12-28T15:30:00Z"))} />);
    expect(gotIt()).toBeInTheDocument();
  });

  test("switching between tenants does not bring back what was put away in either", async () => {
    const other = status("Hello from another tenant", "2026-12-20T08:00:00Z");
    const { rerender } = render(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />);
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice notices={noticesOf(null, other)} />);
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice notices={noticesOf(null, status("Maintenance at 23:00"))} />);
    expect(gotIt()).not.toBeInTheDocument();
    rerender(<ServiceNotice notices={noticesOf(null, other)} />);
    expect(gotIt()).not.toBeInTheDocument();
  });

  test("a backend that gives no time is told apart by the words", async () => {
    const { rerender } = render(<ServiceNotice notices={noticesOf(null, status("Maintenance", undefined))} />);
    rerender(<ServiceNotice notices={noticesOf(null, { enabled: false, pools: false, notice: "Maintenance" })} />);
    await userEvent.click(gotIt()!);
    rerender(<ServiceNotice notices={noticesOf(null, { enabled: false, pools: false, notice: "Something else" })} />);
    expect(gotIt()).toBeInTheDocument();
    expect(screen.queryByRole("time")).not.toBeInTheDocument();
  });

  test("a long one can be opened in full, before and after it is put away", async () => {
    clipText();
    render(<ServiceNotice notices={noticesOf(null, status("line\n".repeat(20)))} />);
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
    render(<ServiceNotice notices={noticesOf(null, status("Short"))} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  test("a browser that refuses to store still remembers it until the page is closed", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const { unmount } = render(
      <ServiceNotice notices={noticesOf(null, status("Storage is full", "2026-12-26T01:00:00Z"))} />,
    );
    await userEvent.click(gotIt()!);
    expect(letter()).toHaveAttribute("data-read");
    unmount();
    render(<ServiceNotice notices={noticesOf(null, status("Storage is full", "2026-12-26T01:00:00Z"))} />);
    expect(gotIt()).not.toBeInTheDocument();
    // 存得下之后恢复正常记录
    vi.restoreAllMocks();
    render(<ServiceNotice notices={noticesOf(null, status("Another", "2026-12-26T02:00:00Z"))} />);
    await userEvent.click(gotIt()!);
    expect(localStorage.getItem("code-proxy-portal-notice-read")).toContain("2026-12-26T01:00:00Z");
  });

  describe("several at once", () => {
    const announcement = (n: number, more: Partial<PublicAnnouncement> = {}): PublicAnnouncement => ({
      id: `a-${n}`,
      body: `Notice ${n}`,
      level: "normal",
      published_at: at,
      revision: at,
      ...more,
    });
    const letters = () => screen.queryAllByTestId("portal-service-notice");
    const said = () => letters().map((node) => node.querySelector("p")!.textContent);

    test("the first three are spread out, the rest is one tap away", async () => {
      render(<ServiceNotice notices={noticesOf([1, 2, 3, 4, 5].map((n) => announcement(n)), null)} />);
      expect(said()).toEqual(["Notice 1", "Notice 2", "Notice 3"]);
      await userEvent.click(screen.getByRole("button", { name: "2 more notices" }));
      expect(letters()).toHaveLength(5);
      await userEvent.click(screen.getByRole("button", { name: "Fold up" }));
      expect(letters()).toHaveLength(3);
    });

    test("putting one away brings up the next, and leaves a single line once all are read", async () => {
      render(<ServiceNotice notices={noticesOf([1, 2].map((n) => announcement(n)), null)} />);
      await userEvent.click(screen.getAllByRole("button", { name: "Got it" })[0]);
      expect(said()).toEqual(["Notice 2"]);
      // 收进「还有几条」里的那封不在了，焦点留在这一摞上，没有掉回页面开头
      expect(document.activeElement).toHaveClass("dk-letters");
      await userEvent.click(gotIt()!);
      expect(said()).toEqual(["Notice 1"]);
      expect(letter()).toHaveAttribute("data-read");
      await userEvent.click(screen.getByRole("button", { name: "1 more notice" }));
      expect(said()).toEqual(["Notice 1", "Notice 2"]);
      expect(gotIt()).not.toBeInTheDocument();
    });

    test("an important one says so and shows its title", () => {
      render(
        <ServiceNotice
          notices={noticesOf(
            [announcement(1, { level: "important", title: "Maintenance tonight" }), announcement(2)],
            null,
          )}
        />,
      );
      expect(screen.getByRole("complementary", { name: "Important notice" })).toHaveTextContent(
        "Maintenance tonight Notice 1",
      );
      expect(letters()[1]).not.toHaveAttribute("data-important");
    });

    test("a revised announcement comes back, a quiet correction does not", async () => {
      const show = (more: Partial<PublicAnnouncement>) => (
        <ServiceNotice notices={noticesOf([announcement(1, more)], null)} />
      );
      const { rerender } = render(show({}));
      await userEvent.click(gotIt()!);
      rerender(show({ body: "Notice one" }));
      expect(letter()).toHaveAttribute("data-read");
      expect(letter()).toHaveTextContent("Notice one");
      rerender(show({ body: "Moved to 01:00", revision: "2026-12-28T10:00:00Z" }));
      expect(gotIt()).toBeInTheDocument();
    });

    test("until the announcements are read nothing shows, and the old single notice only without them", () => {
      expect(noticesOf(undefined, status("Old notice"))).toEqual([]);
      expect(noticesOf([], status("Old notice"))).toEqual([]);
      expect(noticesOf(null, status("Old notice"))).toHaveLength(1);
    });
  });
});
