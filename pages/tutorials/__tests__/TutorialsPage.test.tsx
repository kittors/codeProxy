import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ApiError, type Tutorial, type TutorialSelection } from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { TutorialsPage } from "../TutorialsPage";

const mocks = vi.hoisted(() => ({
  library: vi.fn(),
  create: vi.fn(),
  change: vi.fn(),
  remove: vi.fn(),
  select: vi.fn(),
  addImage: vi.fn(),
  shrink: vi.fn(async (file: File) => file),
  can: { current: true },
  tutorials: { current: true },
}));

vi.mock("@app/providers/AuthProvider", () => ({ useOptionalAuth: () => ({ can: () => mocks.can.current }) }));
vi.mock("@features/backend-capabilities", () => ({
  useConfigCapabilities: () => ({ status: "ready", capabilities: { tutorials: mocks.tutorials.current } }),
}));
vi.mock("../writing", async (load) => ({
  ...(await load<typeof import("../writing")>()),
  shrinkImage: mocks.shrink,
}));
vi.mock("@code-proxy/api-client", async (load) => ({
  ...(await load<typeof import("@code-proxy/api-client")>()),
  tutorialsApi: {
    library: mocks.library,
    create: mocks.create,
    change: mocks.change,
    remove: mocks.remove,
    select: mocks.select,
    addImage: mocks.addImage,
  },
}));

const tutorial = (id: string, more: Partial<Tutorial> = {}): Tutorial => ({
  id,
  title: "Our way",
  summary: "For the team",
  body: "## Start here\n\nHello",
  created_by: "root",
  created_at: "2026-12-29T01:00:00Z",
  updated_by: "root",
  updated_at: "2026-12-29T01:00:00Z",
  version: 4,
  ...more,
});
let items: Tutorial[];
let selection: TutorialSelection;
const limits = { title: 60, summary: 200, body: 60000, tutorials: 50, selected: 10, image_bytes: 3 << 20 };

const open = (at = "/access/tutorials") =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <ThemeProvider>
        <ToastProvider>
          <TutorialsPage />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
const toggle = (title: string, page: string) =>
  screen.findByRole("switch", { name: `Show "${title}" on ${page}` }, { timeout: 5000 });
const text = () => screen.findByRole("textbox", { name: "Text" }, { timeout: 5000 });

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
  mocks.can.current = true;
  mocks.tutorials.current = true;
  items = [tutorial("own")];
  selection = { account: ["builtin:magpie", "builtin:codex"], key: ["builtin:magpie"] };
  mocks.library.mockImplementation(async () => ({ items, selection, limits }));
  mocks.select.mockImplementation(async (change: Partial<TutorialSelection>) => {
    selection = { ...selection, ...change };
    return selection;
  });
});

describe("TutorialsPage", () => {
  test("a switch decides which page shows a guide, in the order of the list", async () => {
    const user = userEvent.setup();
    open();
    const own = await toggle("Our way", "Key lookup");
    expect(own).not.toBeChecked();
    expect(await toggle("Codex on its own", "Portal")).toBeChecked();
    await user.click(own);
    expect(mocks.select).toHaveBeenCalledWith({ key: ["builtin:magpie", "own"] });
    await waitFor(() => expect(own).toBeChecked());
  });

  test("a choice that could not be saved goes back", async () => {
    const user = userEvent.setup();
    mocks.select.mockRejectedValueOnce(new Error("offline"));
    open();
    const own = await toggle("Our way", "Portal");
    await user.click(own);
    expect(await screen.findByText("offline")).toBeInTheDocument();
    expect(own).not.toBeChecked();
  });

  test("moving a guide changes its place on both pages", async () => {
    const user = userEvent.setup();
    selection = { account: ["builtin:magpie", "builtin:codex"], key: ["builtin:magpie", "builtin:codex"] };
    open("/access/tutorials?id=builtin:codex");
    await toggle("Our way", "Portal");
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Move up" }));
    const order = ["builtin:codex", "builtin:magpie"];
    expect(mocks.select).toHaveBeenCalledWith({ account: order, key: order });
  });

  test("a built-in guide is copied, never changed", async () => {
    const user = userEvent.setup();
    mocks.create.mockImplementation(async (draft) => {
      items = [...items, tutorial("copy", draft)];
      return items.at(-1);
    });
    open();
    await user.click(await screen.findByRole("button", { name: "Copy to edit" }, { timeout: 5000 }));
    const field = (await text()) as HTMLTextAreaElement;
    expect(field.value).toContain("{{import:magpie}}");
    fireEvent.change(field, { target: { value: "## Mine\n\nNew words" } });
    expect(screen.getByTestId("tutorial-preview")).toHaveTextContent("New words");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Codex through magpie", body: "## Mine\n\nNew words", based_on: "builtin:magpie" }),
    );
    expect(await screen.findByRole("heading", { name: "Guides" })).toBeInTheDocument();
  });

  test("somebody else's change is not overwritten without saying so", async () => {
    const user = userEvent.setup();
    mocks.change
      .mockRejectedValueOnce(new ApiError({ message: "changed", status: 409, payload: { error: { code: "tutorial_changed" } } }))
      .mockImplementationOnce(async (_id, draft) => tutorial("own", draft));
    open("/access/tutorials?edit=own");
    const field = await text();
    fireEvent.change(field, { target: { value: "## Mine" } });
    items = [tutorial("own", { version: 9, updated_by: "Sam", body: "## Theirs" })];
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Sam has just changed this guide/)).toBeInTheDocument();
    expect(field).toHaveValue("## Mine");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.change).toHaveBeenLastCalledWith("own", expect.objectContaining({ version: 9, body: "## Mine" }));
  });

  test("a pasted picture is sent and lands in the text", async () => {
    mocks.addImage.mockResolvedValue({ id: "pic-1" });
    open("/access/tutorials?edit=own");
    const field = (await text()) as HTMLTextAreaElement;
    field.setSelectionRange(field.value.length, field.value.length);
    const file = new File(["x"], "Settings.png", { type: "image/png" });
    fireEvent.paste(field, { clipboardData: { files: [file] } });
    await waitFor(() => expect(field.value).toContain("![Settings](image:pic-1)"));
    expect(mocks.addImage).toHaveBeenCalledWith(file);
  });

  test("leaving with unsaved words asks first", async () => {
    const user = userEvent.setup();
    open("/access/tutorials?edit=own");
    fireEvent.change(await text(), { target: { value: "## Changed" } });
    await user.click(screen.getByRole("button", { name: "Back" }));
    const question = await screen.findByRole("dialog", { name: "Leave without saving?" });
    await user.click(within(question).getByRole("button", { name: "Leave without saving" }));
    expect(await screen.findByRole("heading", { name: "Guides" })).toBeInTheDocument();
  });

  test("somebody who may only look gets no way to change anything", async () => {
    mocks.can.current = false;
    open("/access/tutorials?edit=own");
    expect(await toggle("Our way", "Portal")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "New guide" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  test("an older backend is not asked for guides", async () => {
    mocks.tutorials.current = false;
    open();
    expect(await screen.findByText("This backend has no guides yet")).toBeInTheDocument();
    expect(mocks.library).not.toHaveBeenCalled();
  });
});
