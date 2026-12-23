import { expect, test, type Page } from "@playwright/test";

// Opening the panel at http://<IP>:8317 is a common self-hosted setup, and browsers only expose
// navigator.clipboard on HTTPS or localhost, so every copy button has to fall back to selecting a
// hidden field. That fallback runs inside native <dialog> elements, where the browser refuses to
// focus anything outside the dialog — jsdom does not reproduce this, hence a real-browser test.
const AUTH_URL = "https://auth.example.com/oauth/authorize?state=clipboard-check";
const API_KEY = "sk-fake-clipboard-check";

async function openWithoutClipboardApi(page: Page, path: string) {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined });
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
    localStorage.setItem("providers-page:tab", "openai");
  });
  await page
    .context()
    .route("https://auth.example.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "" }),
    );
  await page.route("**/v0/management/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (pathname.endsWith("/openai-compatibility")) {
      return json({
        "openai-compatibility": [
          {
            name: "OpenAI Compatible",
            "base-url": "https://example.com/v1",
            models: [{ name: "gpt-4.1" }],
            "api-key-entries": [{ "api-key": API_KEY }],
          },
        ],
      });
    }
    if (pathname.endsWith("-auth-url")) {
      return json({ status: "ok", url: AUTH_URL, state: "clipboard-check" });
    }
    if (pathname.endsWith("/get-auth-status")) return json({ status: "wait" });
    if (pathname.endsWith("/auth-files")) return json({ files: [] });
    if (pathname.endsWith("/update/check")) return json({ has_update: false });
    return json({});
  });
  await page.goto(path);
}

/** Pastes into a scratch field, the way the operator would check what was copied. */
async function pastedText(page: Page) {
  const scratch = await page.context().newPage();
  await scratch.setContent("<textarea autofocus></textarea>");
  const field = scratch.locator("textarea");
  await field.focus();
  await scratch.keyboard.press("ControlOrMeta+V");
  const text = await field.inputValue();
  await scratch.close();
  return text;
}

test("copies an API key from the provider dialog without the Clipboard API", async ({ page }) => {
  await openWithoutClipboardApi(page, "/#/access/ai-providers");
  await page.getByRole("button", { name: "更多操作" }).first().click();
  await page.getByRole("menuitem", { name: "编辑" }).click();

  const copy = page.getByRole("dialog").getByRole("button", { name: "复制", exact: true });
  await copy.scrollIntoViewIfNeeded();
  await copy.click();

  await expect(page.getByText("已复制")).toBeVisible();
  await expect(page.getByText("复制失败")).toHaveCount(0);
  // The dialog must not jump back to the top, and the keyboard position must not get lost.
  await expect(copy).toBeInViewport();
  await expect(copy).toBeFocused();
  expect(await pastedText(page)).toBe(API_KEY);
});

test("copies the sign-in link from the add-account dialog without the Clipboard API", async ({
  page,
}) => {
  await openWithoutClipboardApi(page, "/#/access/ai-accounts");
  await page.getByRole("button", { name: "添加 AI 账号" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "前往 Codex 登录" }).click();
  await page.bringToFront();

  // This one used to claim success while the clipboard stayed untouched.
  await dialog.getByRole("button", { name: "复制链接" }).click();
  await expect(dialog.getByRole("button", { name: "已复制" })).toBeVisible();
  expect(await pastedText(page)).toBe(AUTH_URL);
});
