import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { copyTextToClipboard } from "../utils/clipboard";

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value });
}

/** jsdom 没有 execCommand；这里记下执行 copy 那一刻真正被选中的文字和它所在的容器。 */
function stubExecCommand() {
  const calls: { text: string; host: string | undefined }[] = [];
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: vi.fn(() => {
      const active = document.activeElement;
      if (active instanceof HTMLTextAreaElement) {
        calls.push({
          text: active.value.slice(active.selectionStart, active.selectionEnd),
          host: active.parentElement?.tagName,
        });
      }
      // 真实浏览器里没选中任何东西也返回 true，不能拿它当成功的依据。
      return true;
    }),
  });
  return calls;
}

describe("copyTextToClipboard", () => {
  const originalClipboard = navigator.clipboard;
  const originalExecCommand = document.execCommand;
  let copied: ReturnType<typeof stubExecCommand>;

  beforeEach(() => {
    copied = stubExecCommand();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
    setClipboard(originalClipboard);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: originalExecCommand,
    });
  });

  test("uses the async Clipboard API when the browser offers it", async () => {
    const writeText = vi.fn(async () => undefined);
    setClipboard({ writeText });

    await expect(copyTextToClipboard("sk-1")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("sk-1");
    expect(copied).toEqual([]);
  });

  test("still copies over plain HTTP, where navigator.clipboard does not exist", async () => {
    setClipboard(undefined);
    document.body.innerHTML = "<button>copy</button>";
    const button = document.querySelector("button")!;
    button.focus();

    await expect(copyTextToClipboard("sk-2")).resolves.toBe(true);
    expect(copied).toEqual([{ text: "sk-2", host: "BODY" }]);
    // 不留下临时输入框，焦点也还在刚才点的按钮上。
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  test("falls back when the browser refuses the write", async () => {
    setClipboard({ writeText: vi.fn(async () => Promise.reject(new Error("denied"))) });

    await expect(copyTextToClipboard("sk-3")).resolves.toBe(true);
    expect(copied).toEqual([{ text: "sk-3", host: "BODY" }]);
  });

  test("copies from inside the open dialog, whichever one the browser left focusable", async () => {
    setClipboard(undefined);
    document.body.innerHTML = '<dialog open id="top"></dialog><dialog open id="locked"></dialog>';
    // 模拟 showModal()：只有最上层弹窗里的元素能拿到焦点，它在 DOM 里不一定排最后。
    const focus = HTMLTextAreaElement.prototype.focus;
    vi.spyOn(HTMLTextAreaElement.prototype, "focus").mockImplementation(function (
      this: HTMLTextAreaElement,
      options?: FocusOptions,
    ) {
      if (this.closest("#top")) focus.call(this, options);
    });

    await expect(copyTextToClipboard("sk-4")).resolves.toBe(true);
    expect(copied).toEqual([{ text: "sk-4", host: "DIALOG" }]);
  });

  test("reports failure instead of pretending when nothing could be selected", async () => {
    setClipboard(undefined);
    vi.spyOn(HTMLTextAreaElement.prototype, "focus").mockImplementation(() => undefined);

    await expect(copyTextToClipboard("sk-5")).resolves.toBe(false);
    expect(document.querySelector("textarea")).toBeNull();
  });
});

describe("copy buttons", () => {
  // 直接调 navigator.clipboard 的按钮在 HTTPS 上一切正常，到了 http://<IP>:8317 就报错或没反应，
  // 开发时看不出来，所以在这里拦。
  test("never call navigator.clipboard.writeText directly", () => {
    const root = resolve(__dirname, "../../../..");
    const offenders: string[] = [];
    const visit = (directory: string) => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (["node_modules", "__tests__", "dist"].includes(entry.name)) continue;
        const path = join(directory, entry.name);
        if (entry.isDirectory()) visit(path);
        else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)) {
          if (/clipboard\??\.writeText|execCommand\(/.test(readFileSync(path, "utf8"))) {
            offenders.push(relative(root, path));
          }
        }
      }
    };
    for (const directory of ["apps", "features", "pages", "packages"]) visit(join(root, directory));

    expect(offenders).toEqual(["packages/ui/src/utils/clipboard.ts"]);
  });
});
