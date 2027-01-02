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

  test("menus and floating panels take their corners from the --sn-menu tokens", () => {
    const read = (file: string) => fs.readFileSync(path.join(adminPanelRoot, file), "utf8");
    const bridge = read("src/styles/satin-bridge.css");
    // 外框 = 条目圆角 + 留白左右，看着才是一套；数值只在这里定一次。
    expect(bridge).toContain("--sn-menu-r: 1.125rem;");
    expect(bridge).toContain("--sn-menu-pad: 0.375rem;");
    expect(bridge).toContain("--sn-item-r: 0.5rem;");
    expect(read("src/styles/index.css")).toContain("--radius-menu: var(--sn-menu-r);");
    const surface = read("../../packages/ui/src/utils/selectStyles.ts");
    expect(surface).toContain("rounded-menu ");
    expect(surface).toContain("p-[var(--sn-menu-pad)]");
  });

  test("tooltips follow the interface theme while the bulk bar stays dark", () => {
    const bridge = fs.readFileSync(
      path.join(adminPanelRoot, "src/styles/satin-bridge.css"),
      "utf8",
    );
    const block = (selector: string) => {
      const start = bridge.indexOf(`${selector} {`);
      expect(start).toBeGreaterThan(-1);
      return bridge.slice(start, bridge.indexOf("}", start));
    };
    const light = block('[data-theme="light"]');
    expect(light).toContain("--sn-tip-bg: var(--sn-overlay);");
    expect(light).toContain("--sn-tip-fg: var(--sn-label);");
    // 浅色那块写在 :root 上，深色这块必须把三个值都写回去，不然深色界面会拿到浅色投影。
    const dark = block('[data-theme="dark"],\n.dark');
    expect(dark).toContain("--sn-tip-bg: #3a3a3c;");
    expect(dark).toContain("--sn-tip-fg: #f5f5f7;");
    expect(dark).toContain("--sn-tip-shadow:");
    expect(block("  .sn-bulk")).toContain("--sn-tip-bg: #1d1d1f;");
  });

  test("portal styles take their corners from the --dk-r scale", () => {
    const root = path.join(adminPanelRoot, "../..");
    const dirs = ["features/portal-desk/styles", "pages/api-key-lookup/styles"];
    const stray = dirs.flatMap((dir) =>
      fs
        .readdirSync(path.join(root, dir))
        .filter((file) => file.endsWith(".css"))
        .flatMap((file) =>
          [...fs.readFileSync(path.join(root, dir, file), "utf8").matchAll(/border-radius:\s*([^;]+);/g)]
            // 小于 0.5rem 的是柱子、格子这类图形；带斜杠或多个值的是试管、标签这类特殊形状。
            .filter(([, value]) => /^[\d.]+rem$/.test(value) && Number.parseFloat(value) >= 0.5)
            .map(([line]) => `${file}: ${line}`),
        ),
    );
    expect(stray).toEqual([]);
  });

  // 居中的实际效果由 e2e/tooltip-vertical-centering.spec.ts 在真浏览器里量；那条不在每次 CI 里跑，这里先拦住写法。
  test("tooltip content stays vertically centred when the wrap style is on", () => {
    const css = fs.readFileSync(
      path.resolve(adminPanelRoot, "../../vendor/satin-ui/css/action/buttons.css"),
      "utf8",
    );
    const rule = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      expect(start).toBeGreaterThan(-1);
      return css.slice(start, css.indexOf("}", start));
    };
    expect(rule(".sn-tip:not(.sn-md-callout)")).toContain("align-items: center;");
    expect(rule(".sn-tip:not(.sn-md-callout).sn-wrap")).not.toMatch(/align-items|align-content|align-self/);
  });
});
