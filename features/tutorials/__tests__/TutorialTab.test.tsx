import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";

const mocks = vi.hoisted(() => ({
  fetchPublicTutorials: vi.fn(),
  copy: vi.fn(async (_text: string) => true),
}));
vi.mock("@features/portal-desk/data/publicUsageApi", () => ({
  fetchPublicTutorials: mocks.fetchPublicTutorials,
  publicTutorialImageUrl: (id: string) => `https://relay.test/images/${id}`,
}));
vi.mock("@code-proxy/ui", async (load) => ({
  ...(await load<typeof import("@code-proxy/ui")>()),
  copyTextToClipboard: mocks.copy,
}));

import { guideModel, TutorialTab } from "../components/TutorialTab";

const KEYS = [
  { id: "a", name: "MacBook" },
  { id: "b", name: "Server" },
];
const MINE = { id: "a", key: "sk-macbook-0123456789-aaaa" };
const subject = { apiKey: "", portal: true };
const show = (props: Partial<Parameters<typeof TutorialTab>[0]> = {}) =>
  render(
    <TutorialTab
      subject={subject}
      baseUrl="https://relay.test/v1"
      keys={KEYS}
      current={MINE}
      models={["gpt-6-astra"]}
      {...props}
    />,
  );

beforeEach(async () => {
  await i18n.changeLanguage("en");
  mocks.copy.mockClear();
  mocks.fetchPublicTutorials.mockReset().mockResolvedValue({
    enabled: true,
    items: [
      { id: "own", title: "Our way", summary: "For the team", body: "## Do it\n```bash\nrun {{key}} at {{base_url}}\n```\n![Look](image:42)\n{{import:magpie}}" },
      { id: "builtin:codex" },
      { id: "builtin:from-the-future" },
    ],
  });
});

describe("TutorialTab", () => {
  test("fills in the reader's key: masked on the screen, whole in the clipboard", async () => {
    const user = userEvent.setup();
    show();
    const article = await screen.findByTestId("tutorial-article", {}, { timeout: 5000 });
    expect(article).toHaveTextContent("run sk-macb…aaaa at https://relay.test/v1");
    await user.click(within(article).getByRole("button", { name: "Copy" }));
    expect(mocks.copy).toHaveBeenCalledWith("run sk-macbook-0123456789-aaaa at https://relay.test/v1");
    expect(within(article).getByRole("img", { name: "Look" })).toHaveAttribute("src", "https://relay.test/images/42");
    expect(within(article).getByRole("link", { name: /Add to magpie/ }).getAttribute("href")).toContain(
      "key=sk-macbook-0123456789-aaaa",
    );
  });

  test("offers the chosen tutorials, bringing the built-in one's text and leaving out one it does not know", async () => {
    const user = userEvent.setup();
    show();
    const picks = await screen.findByRole("group", { name: "Choose a way to connect" }, { timeout: 5000 });
    expect(within(picks).getAllByRole("button")).toHaveLength(2);
    await user.click(within(picks).getByRole("button", { name: /Codex on its own/ }));
    expect(screen.getByTestId("tutorial-article")).toHaveTextContent('model = "gpt-6-astra"');
  });

  test("without a key it asks for one instead of offering a link that cannot work", async () => {
    const user = userEvent.setup();
    const onOpenKeys = vi.fn();
    show({ keys: [], current: null, onOpenKeys });
    await screen.findByTestId("tutorial-article", {}, { timeout: 5000 });
    expect(screen.queryByRole("link", { name: /Add to magpie/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create a key" }));
    expect(onOpenKeys).toHaveBeenCalled();
  });

  test("another key is asked for by its id; while its secret is on the way nothing claims there is no key", async () => {
    const user = userEvent.setup();
    const onPickKey = vi.fn();
    const { rerender } = show({ onPickKey });
    await screen.findByTestId("tutorial-article", {}, { timeout: 5000 });
    await user.click(screen.getByRole("combobox", { name: "Which key to use" }));
    await user.click(await screen.findByRole("option", { name: "Server" }));
    expect(onPickKey).toHaveBeenCalledWith("b");
    rerender(
      <TutorialTab subject={subject} baseUrl="https://relay.test/v1" keys={KEYS} current={null} models={[]} onOpenKeys={vi.fn()} />,
    );
    expect(screen.queryByRole("button", { name: "Create a key" })).not.toBeInTheDocument();
    expect(screen.getByTestId("tutorial-article")).toHaveTextContent("run your key at");
  });

  test("says so when nothing was chosen, and can read again after a failure", async () => {
    const user = userEvent.setup();
    mocks.fetchPublicTutorials.mockRejectedValueOnce(new Error("offline"));
    mocks.fetchPublicTutorials.mockResolvedValue({ enabled: true, items: [] });
    show();
    await user.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No guides yet")).toBeInTheDocument();
    await waitFor(() => expect(mocks.fetchPublicTutorials).toHaveBeenCalledTimes(2));
  });
});

test("guideModel takes the newest GPT that can chat", () => {
  expect(guideModel(["claude-opus-5-6", "gpt-5.10", "gpt-5.9", "gpt-image-2"])).toBe("gpt-5.10");
  expect(guideModel(["gpt-5.6-sol", "gpt-6-astra", "gpt-6.5-realtime"])).toBe("gpt-6-astra");
  expect(guideModel(["claude-opus-5-6"])).toBe("claude-opus-5-6");
  expect(guideModel([])).toBeUndefined();
});
