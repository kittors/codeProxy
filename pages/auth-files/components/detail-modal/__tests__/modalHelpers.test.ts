import { describe, expect, test } from "vitest";
import {
  formatIdentityProfileDisplay,
  formatOptionalDateText,
  formatOptionalPercent,
  formatOptionalValue,
  groupModelsByProvider,
  shouldShowModelDisplayName,
} from "../modalHelpers";

describe("detail-modal helpers", () => {
  test("deduplicates model display names that only differ by case, hyphen, underscore, or spaces", () => {
    expect(shouldShowModelDisplayName("gpt-6.2-sol", "GPT-6.2-Sol")).toBe(false);
    expect(shouldShowModelDisplayName("gpt-6.1-terra", "GPT-6.1 Terra")).toBe(false);
    expect(shouldShowModelDisplayName("gpt-reserve", "GPT-Reserve")).toBe(false);
    expect(shouldShowModelDisplayName("gpt_5_mini", "GPT 5 Mini")).toBe(false);
    expect(shouldShowModelDisplayName("gpt-5.1", "")).toBe(false);
    expect(shouldShowModelDisplayName("claude-sonnet-4-5-20250929", "Claude Sonnet 4.5")).toBe(true);
    expect(shouldShowModelDisplayName("gemini-2.5-pro", "Gemini 2.5 Pro (Preview)")).toBe(true);
  });

  test("groups models once per provider in first-seen order", () => {
    const groups = groupModelsByProvider(
      [
        { id: "gpt-6.2-sol", owned_by: "openai" },
        { id: "claude-sonnet-4-5", owned_by: "anthropic" },
        { id: "gpt-6.1-terra", owned_by: "openai" },
        { id: "custom-model" },
      ],
      "Other",
    );
    expect(groups.map((group) => [group.provider, group.models.map((m) => m.id)])).toEqual([
      ["openai", ["gpt-6.2-sol", "gpt-6.1-terra"]],
      ["anthropic", ["claude-sonnet-4-5"]],
      ["Other", ["custom-model"]],
    ]);
  });

  test("deduplicates redundant identity profile product/variant/key lines", () => {
    expect(formatIdentityProfileDisplay("codex", "Codex Desktop", "codex_desktop")).toEqual({
      primary: "codex / Codex Desktop",
      secondary: "codex_desktop",
    });
    expect(formatIdentityProfileDisplay("codex-tui", "codex-tui", "codex-tui")).toEqual({
      primary: "codex-tui",
      secondary: null,
    });
    expect(formatIdentityProfileDisplay("codex_vscode", "codex_vscode", "codex_vscode")).toEqual({
      primary: "codex_vscode",
      secondary: null,
    });
    expect(formatIdentityProfileDisplay("codex_exec", "codex_exec", "codex_exec")).toEqual({
      primary: "codex_exec",
      secondary: null,
    });
  });

  test("never emits placeholder dashes for missing optional values", () => {
    expect(formatOptionalValue("", "Yes", "No")).toBeNull();
    expect(formatOptionalValue("   ", "Yes", "No")).toBeNull();
    expect(formatOptionalValue(null, "Yes", "No")).toBeNull();
    expect(formatOptionalValue(true, "Yes", "No")).toBe("Yes");
    expect(formatOptionalValue(false, "Yes", "No")).toBe("No");
    expect(formatOptionalDateText("")).toBeNull();
    expect(formatOptionalDateText(undefined)).toBeNull();
    expect(formatOptionalPercent(undefined)).toBeNull();
    expect(formatOptionalPercent(0.54)).toBe("54%");
  });
});
