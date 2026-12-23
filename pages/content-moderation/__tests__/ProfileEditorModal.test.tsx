import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type {
  ContentModerationProfileCapabilities,
  ContentModerationProfileView,
} from "@code-proxy/api-client";
import i18n from "@code-proxy/i18n";
import { ProfileEditorModal, type ProfileEditorModalProps } from "../components/ProfileEditorModal";

const DEFAULT_THRESHOLDS = {
  harassment: 0.98,
  "harassment/threatening": 0.9,
  hate: 0.65,
  "hate/threatening": 0.65,
  illicit: 0.95,
  "illicit/violent": 0.95,
  "self-harm": 0.65,
  "self-harm/intent": 0.85,
  "self-harm/instructions": 0.65,
  sexual: 0.65,
  "sexual/minors": 0.65,
  violence: 0.95,
  "violence/graphic": 0.95,
};

const profile: ContentModerationProfileView = {
  id: "profile-1",
  name: "Strict prompts",
  mode: "pre_block",
  backend: "openai_moderations",
  base_url: "https://api.openai.com",
  model: "omni-moderation-latest",
  timeout_ms: 3000,
  keyword_mode: "keyword_only",
  blocked_keywords: ["blocked"],
  thresholds: { violence: 0.95 },
  scanners: [],
  controversial_action: "elevated_only",
  elevated_categories: ["pii", "suicide_and_self_harm", "jailbreak"],
  input_limit: 4000,
  max_chunks: 4,
  block_http_status: 403,
  block_message: "Blocked",
  version: 3,
  created_at: "2026-07-22T01:00:00Z",
  updated_at: "2026-07-22T02:00:00Z",
  api_key_configured: true,
  api_key_masked: "sk-a****z",
  binding_counts: { auth_file: 2, provider_key: 1, provider: 1 },
};

function renderEditor({
  editedProfile = null,
  capabilities,
  onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined),
}: {
  editedProfile?: ContentModerationProfileView | null;
  capabilities?: ContentModerationProfileCapabilities;
  onSave?: ProfileEditorModalProps["onSave"];
} = {}) {
  render(
    <ProfileEditorModal
      open
      profile={editedProfile}
      capabilities={capabilities}
      saving={false}
      onClose={() => undefined}
      onSave={onSave}
    />,
  );
}

describe("ProfileEditorModal", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  test("renders localized structured threshold fields with category help", async () => {
    renderEditor();

    const form = document.querySelector("form[data-slot='form']");
    expect(form).toHaveAttribute("id", "content-moderation-profile-form");
    // 名称、审核后端、关键词、地址、模型、Key、超时、状态码、阻断提示；阈值是紧凑的行，不再各占一个 FormField。
    expect(document.querySelectorAll("[data-slot='form-field']")).toHaveLength(9);
    // 审核后端的卡片由可见标签命名，而不是只有读屏才知道的 aria-label。
    expect(screen.getByRole("radiogroup", { name: "Moderation backend" })).toBeInTheDocument();
    expect(document.querySelector("[data-slot='form-field-info'].invisible")).toBeNull();
    // 无标题的灰底卡片换成了带标题的分区。
    expect(screen.getByRole("heading", { name: "Moderation service" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Block response" })).toBeInTheDocument();

    expect(screen.queryByRole("combobox", { name: "Mode" })).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Check strategy" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Moderation API only/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // 默认「仅审核 API」时关键词可选，标签后带「Optional」。
    const keywords = screen.getByLabelText(/^Blocked keywords/);
    const keywordsHint = screen.getByText(
      "Matches are case-insensitive substrings. Empty lines and duplicates are removed.",
    );
    expect(keywords).toHaveAttribute("aria-describedby", keywordsHint.id);

    expect(screen.getByRole("spinbutton", { name: "Harassment" })).toHaveValue(0.98);
    expect(screen.getByRole("spinbutton", { name: "Harassment with threats" })).toHaveValue(0.9);
    expect(screen.getByRole("spinbutton", { name: "Graphic violence" })).toHaveValue(0.95);
    expect(screen.queryByRole("textbox", { name: "Category thresholds" })).toBeNull();
    expect(
      screen.getByText(
        "Set the model score at which each category is blocked. Lower values make moderation stricter.",
      ),
    ).toBeInTheDocument();

    // 分类说明常驻显示并挂在输入框上，不用再把鼠标移到 ⓘ 上。
    expect(
      screen.getByText("Content that demeans, intimidates, or abuses a person or group."),
    ).toBeVisible();
    expect(screen.getByRole("spinbutton", { name: "Harassment" })).toHaveAccessibleDescription(
      "Content that demeans, intimidates, or abuses a person or group.",
    );
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  test("provides zh-CN category labels", async () => {
    await i18n.changeLanguage("zh-CN");
    renderEditor();

    expect(screen.getByRole("spinbutton", { name: "骚扰" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "涉及未成年人的色情内容" })).toBeInTheDocument();
  });

  test("keeps moderation API fields and threshold inputs disabled in keyword-only mode", () => {
    renderEditor({ editedProfile: profile });

    expect(screen.getByLabelText("Moderation base URL")).toBeDisabled();
    expect(screen.getByLabelText("Moderation model")).toBeDisabled();
    expect(screen.getByLabelText("Moderation API key")).toBeDisabled();
    expect(screen.getAllByRole("spinbutton")).toHaveLength(13);
    for (const thresholdInput of screen.getAllByRole("spinbutton")) {
      expect(thresholdInput).toBeDisabled();
    }
    expect(screen.getByRole("switch", { name: "Clear the configured API key" })).not.toBeDisabled();
  });

  test("submits numeric thresholds through the existing create payload", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "  New Profile  " },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Harassment" }), {
      target: { value: "0.42" },
    });
    fireEvent.change(screen.getByLabelText(/Moderation API key/), {
      target: { value: "sk-test" },
    });
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "New Profile",
        mode: "off",
        base_url: "https://api.openai.com",
        model: "omni-moderation-latest",
        api_key: "sk-test",
        timeout_ms: 3000,
        keyword_mode: "api_only",
        blocked_keywords: [],
        thresholds: { ...DEFAULT_THRESHOLDS, harassment: 0.42 },
        backend: "openai_moderations",
        block_http_status: 403,
        block_message: "Your request was blocked by the content moderation policy.",
      }),
    );
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("version");
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("clear_api_key");
  });

  test.each([["Moderation base URL"], ["Moderation model"], ["Moderation API key"]])(
    "requires %s in API mode",
    async (fieldLabel) => {
      const user = userEvent.setup();
      const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
      renderEditor({ onSave });

      fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
        target: { value: "Required fields" },
      });
      const field = screen.getByLabelText(new RegExp(fieldLabel));
      fireEvent.change(field, { target: { value: " " } });
      await user.click(screen.getByRole("button", { name: "Create" }));

      // 错误就地显示在对应字段下（并挂在 aria-describedby 上），底部给出还剩几处要改。
      await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
      expect(field).toHaveAccessibleDescription(/Required/);
      expect(screen.getByText(/fields? needs? attention/)).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    },
  );

  test("creates keyword-only profiles without moderation API credentials", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Keywords only" },
    });
    await user.click(screen.getByRole("radio", { name: /^Keywords only/ }));
    fireEvent.change(screen.getByLabelText(/Blocked keywords/), {
      target: { value: " blocked \nBLOCKED\nsecond" },
    });
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        mode: "off",
        keyword_mode: "keyword_only",
        blocked_keywords: ["blocked", "second"],
      }),
    );
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("api_key");
  });

  test("preserves unknown server threshold keys when editing", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({
      editedProfile: {
        ...profile,
        keyword_mode: "api_only",
        thresholds: { violence: 0.8, "future/category": 0.4 },
      },
      onSave,
    });

    expect(screen.getByRole("spinbutton", { name: "Violence" })).toHaveValue(0.8);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Violence" }), {
      target: { value: "0.77" },
    });
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        version: 3,
        thresholds: {
          ...DEFAULT_THRESHOLDS,
          violence: 0.77,
          "future/category": 0.4,
        },
      }),
    );
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("mode");
  });

  test("rejects threshold values outside zero to one", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Invalid thresholds" },
    });
    const harassment = screen.getByRole("spinbutton", { name: "Harassment" });
    fireEvent.change(harassment, { target: { value: "1.1" } });
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(harassment).toHaveAttribute("aria-invalid", "true"));
    expect(harassment).toHaveAccessibleDescription(/Enter a number from 0 to 1/);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("ProfileEditorModal qwen3guard backend", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  const selectGuard = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("radio", { name: /^Qwen3Guard/ }));
  };

  test("swaps threshold inputs for the guard category policy", async () => {
    const user = userEvent.setup();
    renderEditor();

    expect(screen.getByRole("spinbutton", { name: "Harassment" })).toBeInTheDocument();
    await selectGuard(user);

    expect(screen.queryByRole("spinbutton", { name: "Harassment" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Jailbreak" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "PII" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Controversial verdicts" })).toBeInTheDocument();
    // 风险类别的说明常驻显示。
    expect(screen.getByRole("checkbox", { name: "Jailbreak" })).toHaveAccessibleDescription(
      "Prompt injection, or attempts to make the model bypass its own safety rules.",
    );
    expect(screen.getByLabelText(/Characters per scan/)).toHaveValue("4000");
    expect(screen.getByLabelText(/Maximum chunks/)).toHaveValue("4");
  });

  test("clears the OpenAI endpoint defaults but keeps operator input", async () => {
    const user = userEvent.setup();
    renderEditor();

    await selectGuard(user);
    expect(screen.getByLabelText(/Moderation base URL/)).toHaveValue("");
    expect(screen.getByLabelText(/Moderation model/)).toHaveValue("");

    fireEvent.change(screen.getByLabelText(/Moderation base URL/), {
      target: { value: "http://127.0.0.1:8000" },
    });
    await user.click(screen.getByRole("radio", { name: /^OpenAI Moderations/ }));

    expect(screen.getByLabelText(/Moderation base URL/)).toHaveValue("http://127.0.0.1:8000");
  });

  test("creates a guard profile without an API key", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Guard" },
    });
    await selectGuard(user);
    fireEvent.change(screen.getByLabelText(/Moderation base URL/), {
      target: { value: "http://guard.internal:8000" },
    });
    fireEvent.change(screen.getByLabelText(/Moderation model/), {
      target: { value: "Qwen/Qwen3Guard-Gen-0.6B" },
    });
    await user.click(screen.getByRole("checkbox", { name: "Jailbreak" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        backend: "qwen3guard",
        base_url: "http://guard.internal:8000",
        model: "Qwen/Qwen3Guard-Gen-0.6B",
        scanners: ["jailbreak"],
        controversial_action: "elevated_only",
        elevated_categories: ["pii", "suicide_and_self_harm", "jailbreak"],
        input_limit: 4000,
        max_chunks: 4,
      }),
    );
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("api_key");
  });

  test("disables the high-risk list unless controversial verdicts escalate", async () => {
    const user = userEvent.setup();
    renderEditor();
    await selectGuard(user);

    const highRiskJailbreak = screen.getByRole("checkbox", {
      name: "High-risk category: Jailbreak",
    });
    expect(highRiskJailbreak).not.toBeDisabled();

    await user.click(screen.getByRole("radio", { name: /^Allow/ }));

    expect(
      screen.getByRole("checkbox", { name: "High-risk category: Jailbreak" }),
    ).toBeDisabled();
  });

  test.each([
    ["Characters per scan", "8", "Enter a whole number from 128 to 100000"],
    ["Maximum chunks", "99", "Enter a whole number from 1 to 32"],
  ])("rejects an out-of-range %s", async (label, value, message) => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Guard" },
    });
    await selectGuard(user);
    fireEvent.change(screen.getByLabelText(/Moderation base URL/), {
      target: { value: "http://guard.internal:8000" },
    });
    fireEvent.change(screen.getByLabelText(/Moderation model/), {
      target: { value: "qwen3guard" },
    });
    fireEvent.change(screen.getByLabelText(new RegExp(label)), { target: { value } });
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("ProfileEditorModal text coverage options", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  const DECLARED: ContentModerationProfileCapabilities = {
    keywordFoldTraditionalChinese: true,
    apiIncludesToolOutput: true,
    wordGuard: false,
    secretMasking: false,
    wordPortal: false,
  };
  const FOLD = "Match Traditional Chinese as Simplified";
  const TOOL_OUTPUT = "Send tool output to the moderation service";
  const withOptions = (
    fold: boolean,
    toolOutput: boolean,
    overrides: Partial<ContentModerationProfileView> = {},
  ): ContentModerationProfileView => ({
    ...profile,
    keyword_fold_traditional_chinese: fold,
    api_includes_tool_output: toolOutput,
    ...overrides,
  });

  // 旧后端不声明这两个字段，也不在配置里返回它们：开关不出现，保存时也不发送。
  test("hides both options and sends neither to a backend that does not declare them", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ editedProfile: profile, onSave });

    expect(screen.queryByRole("switch", { name: FOLD })).toBeNull();
    expect(screen.queryByRole("switch", { name: TOOL_OUTPUT })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("keyword_fold_traditional_chinese");
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("api_includes_tool_output");
  });

  test("offers neither option on create when the backend declares nothing", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ onSave });

    expect(screen.queryByRole("switch", { name: FOLD })).toBeNull();
    expect(screen.queryByRole("switch", { name: TOOL_OUTPUT })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Older backend" },
    });
    fireEvent.change(screen.getByLabelText(/Moderation API key/), {
      target: { value: "sk-test" },
    });
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("keyword_fold_traditional_chinese");
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("api_includes_tool_output");
  });

  test("does not send an option the edited profile came back without", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ editedProfile: profile, capabilities: DECLARED, onSave });

    expect(screen.queryByRole("switch", { name: FOLD })).toBeNull();
    expect(screen.queryByRole("switch", { name: TOOL_OUTPUT })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("keyword_fold_traditional_chinese");
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("api_includes_tool_output");
  });

  test("creates a profile with both options switched on", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ capabilities: DECLARED, onSave });

    // 默认「仅审核 API」不查关键词，繁简开关此时不起作用。
    expect(screen.getByRole("switch", { name: FOLD })).toBeDisabled();
    expect(screen.getByRole("switch", { name: FOLD })).toHaveAccessibleDescription(
      /converted to Simplified before comparing/,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Coverage" },
    });
    await user.click(screen.getByRole("radio", { name: /^Keywords, then moderation API/ }));
    fireEvent.change(screen.getByLabelText(/Blocked keywords/), { target: { value: "blocked" } });
    fireEvent.change(screen.getByLabelText(/Moderation API key/), {
      target: { value: "sk-test" },
    });
    await user.click(screen.getByRole("switch", { name: FOLD }));
    await user.click(screen.getByRole("switch", { name: TOOL_OUTPUT }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        keyword_mode: "keyword_and_api",
        keyword_fold_traditional_chinese: true,
        api_includes_tool_output: true,
      }),
    );
  });

  test("creates a profile with both options off unless switched on", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({ capabilities: DECLARED, onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "Profile name" }), {
      target: { value: "Defaults" },
    });
    fireEvent.change(screen.getByLabelText(/Moderation API key/), {
      target: { value: "sk-test" },
    });
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        keyword_fold_traditional_chinese: false,
        api_includes_tool_output: false,
      }),
    );
  });

  test("edits the stored values", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<ProfileEditorModalProps["onSave"]>().mockResolvedValue(undefined);
    renderEditor({
      editedProfile: withOptions(true, false, { keyword_mode: "keyword_and_api" }),
      capabilities: DECLARED,
      onSave,
    });

    expect(screen.getByRole("switch", { name: FOLD })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: TOOL_OUTPUT })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await user.click(screen.getByRole("switch", { name: TOOL_OUTPUT }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 3,
        keyword_fold_traditional_chinese: true,
        api_includes_tool_output: true,
      }),
    );
  });

  test("disables tool output when no moderation service is called", () => {
    renderEditor({ editedProfile: withOptions(false, true), capabilities: DECLARED });

    // profile 是「仅关键词」：不调审核服务，工具输出开关不起作用；繁简开关照常可用。
    expect(screen.getByRole("switch", { name: TOOL_OUTPUT })).toBeDisabled();
    expect(screen.getByRole("switch", { name: FOLD })).not.toBeDisabled();
  });

  test("provides zh-CN labels", async () => {
    await i18n.changeLanguage("zh-CN");
    renderEditor({ editedProfile: withOptions(false, false), capabilities: DECLARED });
    expect(screen.getByRole("switch", { name: "繁体字按简体匹配" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "工具输出也送审核服务" })).toBeInTheDocument();
  });
});
