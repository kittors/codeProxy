import { describe, expect, test } from "vitest";
import { safeExternalHref } from "../urlValidation";

describe("safeExternalHref", () => {
  test("allows standard http and https URLs", () => {
    expect(safeExternalHref("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(safeExternalHref("  http://example.com/video.mp4  ")).toBe("http://example.com/video.mp4");
  });

  test("blocks javascript, vbscript, control-char obfuscation, and html data URLs", () => {
    expect(safeExternalHref("javascript:alert(1)")).toBeNull();
    expect(safeExternalHref("java\tscript:alert(1)")).toBeNull();
    expect(safeExternalHref("\u0001javascript:alert(1)")).toBeNull();
    expect(safeExternalHref("vbscript:msgbox(1)")).toBeNull();
    expect(safeExternalHref("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeExternalHref("data:image/svg+xml;base64,PHN2Zz4=", { allowDataImage: true })).toBeNull();
  });

  test("allows raster base64 data images only when explicitly opted in", () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    expect(safeExternalHref(png)).toBeNull();
    expect(safeExternalHref(png, { allowDataImage: true })).toBe(png);
  });
});
