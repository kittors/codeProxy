import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { RichMarkdown } from "../log-content/rendering-markdown";

describe("RichMarkdown security boundaries", () => {
  test("disables html preview/live sandboxed iframes for untrusted log content", () => {
    const source = [
      "```html preview",
      "<script>window.parent.postMessage({ mdLive: 'mdlive1', h: 99999999 }, '*')</script>",
      "<div>hello</div>",
      "```",
    ].join("\n");

    const { container } = render(<RichMarkdown proseClasses="prose" text={source} />);

    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector(".sn-md-live")).toBeNull();
    expect(container.querySelector(".sn-md-code")).not.toBeNull();
  });

  test("strips comment-obfuscated and backslash-obfuscated position/z-index styles", () => {
    const source =
      '<div style="/*x*/position:fixed;\\70osition:fixed;z-index:9999;color:green">safe</div>';

    const { container } = render(<RichMarkdown proseClasses="prose" text={source} />);
    const div = container.querySelector(".sn-md > div");
    const style = div?.getAttribute("style") ?? "";

    expect(style).not.toMatch(/position\s*:/i);
    expect(style).not.toMatch(/z-index\s*:/i);
    expect(style).toContain("color:green");
  });

  test("blocks backslash-reconstructed CSS comments (/\\* */) before position/z-index", () => {
    const source =
      '<div style="color:red; /\\* */ position:fixed; /\\* */ z-index:99999; inset:0">safe</div>';

    const { container } = render(<RichMarkdown proseClasses="prose" text={source} />);
    const div = container.querySelector(".sn-md > div");
    const style = div?.getAttribute("style") ?? "";

    expect(style).not.toMatch(/position\s*:/i);
    expect(style).not.toMatch(/z-index\s*:/i);
    expect(style).toContain("color:red");
  });
});
