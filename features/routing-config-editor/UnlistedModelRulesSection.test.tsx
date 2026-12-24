import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { UnlistedModelRulesSection } from "./UnlistedModelRulesSection";

describe("UnlistedModelRulesSection hints", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  test("omits the Remove all note when only active wildcard exclusions exist", async () => {
    const user = userEvent.setup();
    render(
      <UnlistedModelRulesSection
        allowedEntries={[]}
        activeWildcardExclusions={[{ entry: "gpt-*", matchedCount: 2 }]}
        unlistedWildcardExclusions={[]}
        unlistedExclusions={[]}
        onRemove={vi.fn()}
        onRemoveGroup={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("unlisted-rules-toggle"));
    const wildcardGroup = screen.getByTestId("unlisted-rules-group-wildcard");
    expect(wildcardGroup).toHaveTextContent("正拦住匹配的现有与新增模型");
    expect(wildcardGroup).not.toHaveTextContent("全部移除");
  });

  test("explains unlisted entries and keeps the Remove all note when both sections appear", async () => {
    const user = userEvent.setup();
    render(
      <UnlistedModelRulesSection
        allowedEntries={["legacy-model"]}
        activeWildcardExclusions={[{ entry: "gpt-*", matchedCount: 2 }]}
        unlistedWildcardExclusions={[]}
        unlistedExclusions={[]}
        onRemove={vi.fn()}
        onRemoveGroup={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("unlisted-rules-toggle"));
    const panel = screen.getByTestId("unlisted-rules-panel");
    expect(screen.getByTestId("unlisted-rules-group-wildcard")).toHaveTextContent("全部移除");
    expect(panel).toHaveTextContent("以下条目当前没有渠道提供，保存时会原样保留，不需要的请移除");
  });

  test("updates both hints in English and Russian without leaking Remove all", async () => {
    const user = userEvent.setup();
    await i18n.changeLanguage("en");
    const { unmount } = render(
      <UnlistedModelRulesSection
        allowedEntries={[]}
        activeWildcardExclusions={[{ entry: "gpt-*", matchedCount: 1 }]}
        unlistedWildcardExclusions={[]}
        unlistedExclusions={[]}
        onRemove={vi.fn()}
        onRemoveGroup={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId("unlisted-rules-toggle"));
    expect(screen.getByTestId("unlisted-rules-group-wildcard")).not.toHaveTextContent("Remove all");
    unmount();

    await i18n.changeLanguage("ru");
    render(
      <UnlistedModelRulesSection
        allowedEntries={["legacy-model"]}
        activeWildcardExclusions={[{ entry: "gpt-*", matchedCount: 1 }]}
        unlistedWildcardExclusions={[]}
        unlistedExclusions={[]}
        onRemove={vi.fn()}
        onRemoveGroup={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId("unlisted-rules-toggle"));
    expect(screen.getByTestId("unlisted-rules-panel")).toHaveTextContent(
      "Записей ниже сейчас нет ни в одном канале",
    );
  });
});
