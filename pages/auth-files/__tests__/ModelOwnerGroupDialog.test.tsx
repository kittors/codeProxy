import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ModelOwnerGroupDialog } from "../components/AuthFilesFileDialogs";

describe("ModelOwnerGroupDialog Satin anti-AI layout", () => {
  test("renders models as a crisp multi-column grid without gray strips, duplicate casing, repeated owner pills, or count-pill clutter", async () => {
    await i18n.changeLanguage("zh-CN");
    const { container } = render(
      <ModelOwnerGroupDialog
        open
        filter="codex"
        enabled
        onEnabledChange={vi.fn()}
        owner="openai"
        onOwnerChange={vi.fn()}
        options={[{ value: "openai", label: "openai" }]}
        models={[
          { id: "gpt-6.2-sol", display_name: "GPT-6.2-Sol", owned_by: "openai" },
          { id: "gpt-6.2-astra", display_name: "GPT-6.2-Astra", owned_by: "openai" },
          { id: "gpt-6.1-terra", display_name: "Terra Reasoning", owned_by: "openai" },
        ]}
        loading={false}
        saving={false}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("gpt-6.2-sol")).toBeInTheDocument();
    // Case-only duplicates are suppressed while meaningful distinct display names are preserved.
    expect(screen.queryByText("GPT-6.2-Sol")).not.toBeInTheDocument();
    expect(screen.queryByText("GPT-6.2-Astra")).not.toBeInTheDocument();
    expect(screen.getByText("Terra Reasoning")).toBeInTheDocument();

    const list = document.body.querySelector("ul.grid") as HTMLElement | null;
    expect(list).not.toBeNull();
    // Shared owner is lifted to the section header rather than repeated inside every model tile.
    expect(list?.textContent).not.toContain("openai");
    expect(list?.innerHTML).not.toContain("bg-sn-subtle");
    // Decorative "共 3 条" pill is gone.
    expect(container.textContent).not.toContain("共 3 条");
  });
});
