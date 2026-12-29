import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ApiError, type Announcement } from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { AnnouncementsPage } from "../AnnouncementsPage";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  recipients: vi.fn(),
  publish: vi.fn(),
  change: vi.fn(),
  withdraw: vi.fn(),
  remove: vi.fn(),
  auth: { current: { can: (_permission: string): boolean => true } },
}));

vi.mock("@app/providers/AuthProvider", () => ({ useOptionalAuth: () => mocks.auth.current }));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  announcementsApi: {
    list: mocks.list,
    recipients: mocks.recipients,
    publish: mocks.publish,
    change: mocks.change,
    withdraw: mocks.withdraw,
    remove: mocks.remove,
  },
}));

const announcement = (id: string, more: Partial<Announcement> = {}): Announcement => ({
  id,
  title: "",
  body: `Body of ${id}`,
  level: "normal",
  audience: "everyone",
  account_ids: [],
  key_ids: [],
  starts_at: "2026-12-29T01:00:00Z",
  revised_at: "2026-12-29T01:00:00Z",
  created_by: "root",
  created_at: "2026-12-29T01:00:00Z",
  updated_by: "root",
  updated_at: "2026-12-29T01:00:00Z",
  version: 4,
  status: "live",
  ...more,
});
let items: Announcement[] = [];

const renderPage = () =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <ToastProvider>
          <AnnouncementsPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
const rowOf = async (text: string) => (await screen.findByText(text)).closest<HTMLElement>("tr")!;
const dialog = () => screen.findByRole("dialog");
const body = async () => within(await dialog()).getByRole("textbox", { name: /Message/ });

describe("AnnouncementsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    await i18n.changeLanguage("en");
    mocks.auth.current = { can: () => true };
    items = [
      announcement("a-live", { title: "Maintenance tonight", level: "important" }),
      announcement("a-later", {
        status: "scheduled",
        starts_at: "2099-01-01T01:00:00Z",
        audience: "selected",
        account_ids: ["u1"],
        key_ids: ["k1", "k2"],
      }),
      announcement("a-over", { status: "over", ends_at: "2026-12-29T03:00:00Z", audience: "keys" }),
    ];
    mocks.list.mockImplementation(async () => ({ items, title_max: 60, body_max: 2000, selected_max: 500 }));
    mocks.recipients.mockResolvedValue({
      accounts: [
        { id: "u1", username: "alice", display_name: "Alice" },
        { id: "u2", username: "bob" },
      ],
      keys: [
        { id: "k1", name: "ci", account_id: "u1" },
        { id: "k2", name: "laptop" },
      ],
    });
    mocks.publish.mockImplementation(async (draft: Partial<Announcement>) =>
      announcement("a-new", { ...draft, status: draft.starts_at ? "scheduled" : "live" }),
    );
    mocks.change.mockImplementation(async (id: string, draft: Partial<Announcement>) => announcement(id, draft));
    mocks.withdraw.mockImplementation(async (id: string) => announcement(id, { status: "over" }));
    mocks.remove.mockResolvedValue(undefined);
  });

  test("tells for each one what it says, to whom, and where it stands", async () => {
    renderPage();
    const live = await rowOf("Maintenance tonight");
    expect(live).toHaveTextContent("Body of a-live");
    expect(live).toHaveTextContent("Important");
    expect(live).toHaveTextContent("Everyone");
    expect(live).toHaveTextContent("Showing");
    expect(live).toHaveTextContent("Until taken down");
    const later = await rowOf("Body of a-later");
    expect(later).toHaveTextContent("1 portal user, 2 keys");
    await waitFor(() => expect(later).toHaveTextContent("alice (Alice), ci, laptop"));
    expect(later).toHaveTextContent("Scheduled");
    expect(await rowOf("Body of a-over")).toHaveTextContent("Over");
  });

  test("what people still get to see comes first, what is over goes last", async () => {
    items = [items[2]!, items[1]!, items[0]!];
    renderPage();
    await rowOf("Maintenance tonight");
    const bodies = screen.getAllByText(/^Body of a-/).map((node) => node.textContent);
    expect(bodies).toEqual(["Body of a-live", "Body of a-later", "Body of a-over"]);
  });

  test("publishes at once to everyone unless told otherwise", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Write announcement" }));
    await userEvent.type(await body(), "Back in ten minutes");
    // 旁边就是用户会收到的那封信
    expect(screen.getByTestId("announcement-preview")).toHaveTextContent("Back in ten minutes");
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(mocks.publish).toHaveBeenCalledWith({
        title: "",
        body: "Back in ten minutes",
        level: "normal",
        audience: "everyone",
        account_ids: [],
        key_ids: [],
        starts_at: null,
        ends_at: null,
      }),
    );
    expect(await screen.findByText(/Published\. People see it/)).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });

  test("an empty one is not sent, and says what is missing", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Write announcement" }));
    await userEvent.click(within(await dialog()).getByRole("radio", { name: /Chosen ones/ }));
    const start = within(await dialog()).getByRole("radiogroup", { name: "When to publish" });
    await userEvent.click(within(start).getByRole("radio", { name: "At a set time" }));
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Schedule" }));
    // 内容和发布时间都没填
    expect(await screen.findAllByText("Required")).toHaveLength(2);
    expect(screen.getByText("Pick at least one portal user or key")).toBeInTheDocument();
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  test("goes to chosen people at a set time and ends by itself", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Write announcement" }));
    const window = within(await dialog());
    await userEvent.type(await body(), "New prices");
    await userEvent.click(window.getByRole("checkbox", { name: "Important" }));
    await userEvent.click(window.getByRole("radio", { name: /Chosen ones/ }));
    await userEvent.click(window.getByRole("combobox", { name: /Portal users/ }));
    await userEvent.click(await screen.findByRole("option", { name: /bob/ }));
    for (const [group, field, value] of [
      ["When to publish", "Publish at", "2099-01-01T09:00"],
      ["When to take it down", "Take down at", "2099-01-02T09:00"],
    ]) {
      const choice = window.getByRole("radiogroup", { name: group });
      await userEvent.click(within(choice).getByRole("radio", { name: "At a set time" }));
      const input = window.getByRole("textbox", { name: field });
      await userEvent.clear(input);
      await userEvent.type(input, value.replace("T", " "));
      await userEvent.tab();
    }
    await userEvent.click(window.getByRole("button", { name: "Schedule" }));
    await waitFor(() => expect(mocks.publish).toHaveBeenCalled());
    expect(mocks.publish.mock.calls[0][0]).toMatchObject({
      level: "important",
      audience: "selected",
      account_ids: ["u2"],
      starts_at: new Date("2099-01-01T09:00").toISOString(),
      ends_at: new Date("2099-01-02T09:00").toISOString(),
    });
    expect(await screen.findByText(/Scheduled for/)).toBeInTheDocument();
  });

  test("a small fix to one that is out can go unnoticed", async () => {
    renderPage();
    await userEvent.click(within(await rowOf("Maintenance tonight")).getByRole("button", { name: "Edit" }));
    // 已经发布了：发布时间改不了
    expect(screen.queryByRole("radiogroup", { name: "When to publish" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /A small fix/ })).not.toBeInTheDocument();
    await userEvent.type(await body(), "!");
    await userEvent.click(screen.getByRole("checkbox", { name: /A small fix/ }));
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mocks.change).toHaveBeenCalledWith(
        "a-live",
        expect.objectContaining({
          title: "Maintenance tonight",
          body: "Body of a-live!",
          starts_at: "2026-12-29T01:00:00Z",
          version: 4,
          quiet: true,
        }),
      ),
    );
  });

  test("somebody else changed it first: what was typed stays, and saving again replaces theirs", async () => {
    renderPage();
    await userEvent.click(within(await rowOf("Maintenance tonight")).getByRole("button", { name: "Edit" }));
    await userEvent.type(await body(), " and mine");
    mocks.change.mockRejectedValueOnce(
      new ApiError({
        message: "changed",
        status: 409,
        payload: { error: { code: "announcement_changed" } },
      }),
    );
    items = [{ ...items[0], body: "Theirs", updated_by: "carol", version: 5 }, ...items.slice(1)];
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("carol has just changed this announcement. It now says: Theirs");
    expect(await body()).toHaveValue("Body of a-live and mine");
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.change).toHaveBeenCalledTimes(2));
    expect(mocks.change.mock.calls[1][1]).toMatchObject({ body: "Body of a-live and mine", version: 5 });
  });

  test("one that is over can only be written again or removed", async () => {
    renderPage();
    const over = await rowOf("Body of a-over");
    expect(within(over).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(over).queryByRole("button", { name: "Take down" })).not.toBeInTheDocument();
    await userEvent.click(within(over).getByRole("button", { name: "Publish again" }));
    expect(await body()).toHaveValue("Body of a-over");
    expect(within(await dialog()).getByRole("radio", { name: /All keys/ })).toBeChecked();
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(mocks.publish).toHaveBeenCalledWith(
        expect.objectContaining({ audience: "keys", starts_at: null, ends_at: null }),
      ),
    );
  });

  test("taking down and deleting ask first and say what each does", async () => {
    renderPage();
    await userEvent.click(within(await rowOf("Maintenance tonight")).getByRole("button", { name: "Take down" }));
    let ask = within(await dialog());
    expect(ask.getByText(/It stays on record as over/)).toBeInTheDocument();
    await userEvent.click(ask.getByRole("button", { name: "Take down" }));
    await waitFor(() => expect(mocks.withdraw).toHaveBeenCalledWith("a-live"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(within(await rowOf("Body of a-later")).getByRole("button", { name: "Delete" }));
    ask = within(await dialog());
    expect(ask.getByText(/no record is kept/)).toBeInTheDocument();
    await userEvent.click(ask.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("a-later"));
  });

  test("finds one by its words or by who it is for", async () => {
    renderPage();
    await rowOf("Maintenance tonight");
    await userEvent.type(screen.getByRole("searchbox"), "laptop");
    await waitFor(() => expect(screen.queryByText("Maintenance tonight")).not.toBeInTheDocument());
    expect(screen.getByText("Body of a-later")).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "nothing like it");
    expect(await screen.findByText("No announcement matches")).toBeInTheDocument();
  });

  test("somebody who may only read gets no way to change anything", async () => {
    mocks.auth.current = { can: (permission) => permission === "tenant_settings.read" };
    renderPage();
    const live = await rowOf("Maintenance tonight");
    expect(within(live).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Write announcement" })).not.toBeInTheDocument();
  });

  test("not being able to read them is an error to retry, not an empty list", async () => {
    mocks.list.mockRejectedValueOnce(new Error("no database"));
    renderPage();
    expect(await screen.findByText("no database")).toBeInTheDocument();
    expect(screen.queryByText("No announcements yet")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Maintenance tonight")).toBeInTheDocument();
  });
});
