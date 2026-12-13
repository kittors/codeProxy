import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const adminPanelRoot = path.resolve(__dirname, "../../..");

describe("Satin CSS cascade layer production guard", () => {
  const LAYER_ORDER_DECL = "@layer properties, theme, base, satin, components, utilities;";

  test.each(["index.html", "manage.html"])(
    "%s locks CSS cascade layer order in <head> before stylesheets and sets light/dark data-theme",
    (file) => {
      const html = fs.readFileSync(path.join(adminPanelRoot, file), "utf8");
      const layerIdx = html.indexOf(LAYER_ORDER_DECL);
      const headEndIdx = html.indexOf("</head>");
      expect(layerIdx).toBeGreaterThan(-1);
      expect(layerIdx).toBeLessThan(headEndIdx);
      expect(html).toContain('root.setAttribute("data-theme"');
      // 无 localStorage 偏好时也要显式调用 apply(...) 写入 data-theme="light" | "dark"
      expect(html).toMatch(/apply\(Boolean\(window\.matchMedia/);
    },
  );

  test("vite.config.ts never bundles Satin CSS into the eager vendor-satin chunk", () => {
    const config = fs.readFileSync(path.join(adminPanelRoot, "vite.config.ts"), "utf8");
    expect(config).toContain('id.includes("/css/md.css")');
    expect(config).toContain('if (id.endsWith(".css")) return undefined;');
  });

  test("satin-bridge.css imports full Satin visual modules and uses Satin native pill default radius", () => {
    const bridge = fs.readFileSync(
      path.join(adminPanelRoot, "src/styles/satin-bridge.css"),
      "utf8",
    );
    expect(bridge).toContain('@import "satin-ui/css/shell.css";');
    expect(bridge).toContain('@import "satin-ui/css/picker.css";');
    expect(bridge).not.toContain('@import "satin-ui/css/charts.css";');
    expect(bridge).toContain("--sn-btn-r: var(--sn-r-full);");
  });

  test("satin-bridge.css neutralizes Satin .sn-menu .sn-item generic span flex-grow inside @layer components", () => {
    const bridge = fs.readFileSync(
      path.join(adminPanelRoot, "src/styles/satin-bridge.css"),
      "utf8",
    );
    expect(bridge).toContain("@layer components {");
    expect(bridge).toContain("justify-content: flex-start;");
    expect(bridge).toContain("text-align: left;");
    expect(bridge).toContain(".sn-menu .sn-item.sn-sel");
    expect(bridge).toContain("background-color: var(--sn-fill-subtle);");
    expect(bridge).toContain(
      ".sn-menu .sn-item > span:is(.shrink-0, .flex-shrink-0, .flex-none, .grow-0, .sn-ld, .sn-spinner)",
    );
    expect(bridge).toContain("flex: 0 0 auto;");
    expect(bridge).toContain("max-width: min(420px, calc(100vw - 16px));");
    expect(bridge).not.toContain("min-width: max-content;");
  });

  test("satin-bridge.css lets .sn-menu .sn-item grow for multiline rich options while keeping single-line rows at 32px", () => {
    const bridge = fs.readFileSync(
      path.join(adminPanelRoot, "src/styles/satin-bridge.css"),
      "utf8",
    );
    expect(bridge).toContain("height: auto;");
    expect(bridge).toContain("min-height: 32px;");
    expect(bridge).toContain("padding-block: 4px;");
    expect(bridge).toContain("overflow-y: visible;");
    expect(bridge).toContain(".sn-menu .sn-item:has([data-option-multiline])");
    expect(bridge).toContain("align-items: flex-start;");
    expect(bridge).toContain("padding-block: 8px;");
    expect(bridge).toContain("white-space: normal;");
  });
});
