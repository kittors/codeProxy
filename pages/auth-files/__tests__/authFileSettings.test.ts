import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PrefixProxyEditorState } from "@code-proxy/domain";
import {
  applyAuthFileSettings,
  authFileSettingsChanges,
  readAuthFileSettingsText,
  saveAuthFileSettings,
} from "../hooks/authFileSettings";
import { parsePrefixProxyEditorText } from "../hooks/prefixProxyParser";

const mocks = vi.hoisted(() => ({
  downloadText: vi.fn(),
  getSettings: vi.fn(),
  patchFields: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("@code-proxy/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@code-proxy/api-client")>()),
  authFilesApi: mocks,
}));

const editorOf = (json: Record<string, unknown>, changes: Partial<PrefixProxyEditorState> = {}) => {
  const parsed = parsePrefixProxyEditorText(JSON.stringify(json));
  if (!parsed.ok) throw new Error("fixture does not parse");
  return { ...parsed.fields, fileName: "codex.json", json, ...changes } as PrefixProxyEditorState;
};

describe("account settings", () => {
  beforeEach(() => vi.clearAllMocks());

  test("opening and saving without a change sends nothing", () => {
    const editor = editorOf({
      prefix: "team",
      concurrency_limit: 3,
      disable_cooling: true,
      codex_service_tier: "priority",
    });
    expect(authFileSettingsChanges(editor)).toEqual({});
  });

  test("sends only what changed, and empty values to clear", () => {
    const editor = editorOf(
      { prefix: "team", concurrency_limit: 3, codex_service_tier: "priority" },
      { prefix: " ", concurrencyLimit: "", codexServiceTier: "flex" },
    );
    expect(authFileSettingsChanges(editor)).toEqual({
      prefix: "",
      concurrency_limit: 0,
      codex_service_tier: "flex",
    });
  });

  test("on an older backend the whole file goes back, without the spellings a value used to have", () => {
    const text = applyAuthFileSettings(
      editorOf(
        { access_token: "kept", service_tier: "priority", concurrency: 4 },
        { codexServiceTier: "", concurrencyLimit: "" },
      ),
    );
    expect(JSON.parse(text)).toEqual({ access_token: "kept" });
  });

  test("a backend with split permissions is never asked for the credentials", async () => {
    mocks.getSettings.mockResolvedValue({ settings: { prefix: "team" } });
    expect(await readAuthFileSettingsText("codex.json", true)).toBe('{"prefix":"team"}');
    expect(mocks.downloadText).not.toHaveBeenCalled();

    await saveAuthFileSettings(editorOf({ prefix: "team" }, { prefix: "new" }), "ignored", true);
    expect(mocks.patchFields).toHaveBeenCalledWith({ name: "codex.json", prefix: "new" });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  test("an older backend still gets the file downloaded and uploaded", async () => {
    mocks.downloadText.mockResolvedValue("{}");
    await readAuthFileSettingsText("codex.json", false);
    expect(mocks.getSettings).not.toHaveBeenCalled();
    await saveAuthFileSettings(editorOf({}), '{"prefix":"a"}', false);
    const file = mocks.upload.mock.calls[0]?.[0] as File;
    expect(file.name).toBe("codex.json");
    expect(mocks.patchFields).not.toHaveBeenCalled();
  });
});
