import { render, screen } from "@testing-library/react";
import { KeyRound, Trash2 } from "@code-proxy/ui/icons";
import { Icon } from "satin-ui/react";
import { describe, expect, test } from "vitest";
import { PlanBadge, ProviderTag } from "../../brand/BrandBadges";
import { chartGradient, withAlpha } from "../../charts/chartTheme";
import { DialogIcon } from "../../overlays/DialogIcon";
import { hueForIcon, hueHex, isHue } from "../hues";

describe("icon tiles", () => {
  test("tiles are neutral at base and take the icon's hue only through the icon-hue variant", () => {
    const { container, rerender } = render(
      <DialogIcon>
        <KeyRound />
      </DialogIcon>,
    );
    const tile = () => container.firstElementChild as HTMLElement;
    // 单色图标（基础类）：一层中性淡底；多彩图标（icon-hue: 变体）：按图标取色相的渐变块，
    // 钥匙是琥珀。两套类名都在元素上，由 <html data-icons> 决定哪套生效。
    expect(tile()).toHaveClass("text-sn-label2", "icon-hue:bg-gradient-to-b", "icon-hue:text-amber-600");
    // 不描边：图标块为纯粹淡底。
    expect(tile().className).not.toMatch(/(^|\s)border(\s|$)|border-/);

    // Satin <Icon name="..." /> 也按语义名解析色相，纯操作图标保持中性。
    expect(hueForIcon(<Icon name="key-round" />)).toBe("amber");
    expect(hueForIcon(<Icon name="trash-2" />)).toBe("rose");
    expect(hueForIcon(<Icon name="chevron-down" />)).toBeNull();
    rerender(
      <DialogIcon>
        <Icon name="key-round" />
      </DialogIcon>,
    );
    expect(tile()).toHaveClass("text-sn-label2", "icon-hue:bg-gradient-to-b", "icon-hue:text-amber-600");

    rerender(
      <DialogIcon tone="danger">
        <Trash2 />
      </DialogIcon>,
    );
    // 语义色调两种风格都带颜色，多彩时再叠同色渐变。
    expect(tile()).toHaveClass("text-rose-600", "icon-hue:from-rose-500/[0.13]");

    rerender(
      <DialogIcon tone="violet">
        <KeyRound />
      </DialogIcon>,
    );
    expect(tile()).toHaveClass("text-sn-label2", "icon-hue:text-violet-600");

    // 明确要中性、或内容不是 lucide/Satin 图标（厂商 logo 自带品牌色）时，不叠任何色相。
    for (const node of [
      <DialogIcon key="neutral" tone="neutral">
        <KeyRound />
      </DialogIcon>,
      <DialogIcon key="logo">
        <img alt="" src="data:," />
      </DialogIcon>,
    ]) {
      rerender(node);
      expect(tile()).toHaveClass("text-sn-label2");
      expect(tile().className).not.toContain("icon-hue:");
    }
  });
});

describe("chart hues", () => {
  test("data series colours brighten one step on dark backgrounds", () => {
    expect(isHue("emerald")).toBe(true);
    expect(isHue("grey")).toBe(false);
    expect(hueHex("emerald", false)).toBe("#10b981");
    expect(hueHex("emerald", true)).toBe("#34d399");
  });
});

describe("brand badges", () => {
  test("plan badges carry the vendor colours with restrained Satin hairline styling and no neon gradient or shine", () => {
    render(
      <>
        <PlanBadge vendor="codex" tier="ultra">
          PRO 20X
        </PlanBadge>
        <PlanBadge vendor="claude" tier="entry">
          PLUS
        </PlanBadge>
        <PlanBadge vendor="some-unknown-vendor" tier="pro">
          PRO
        </PlanBadge>
      </>,
    );
    const codex = screen.getByText("PRO 20X").closest("[data-plan-tier]") as HTMLElement;
    expect(codex).toHaveAttribute("data-plan-tier", "ultra");
    expect(codex.style.getPropertyValue("--brand-l")).toBe("#3941ff");
    // 遵循 Satin 克制美学：柔和品牌微底 + 细腻 1px 描边 + 品牌深字色，彻底去除刺眼实心底、渐变和流光。
    expect(codex).toHaveClass("border", "text-[var(--brand-text)]");
    expect(codex.className).not.toContain("brand-badge-shine");
    expect(codex.className).not.toContain("bg-[var(--brand-fill)]");
    expect(codex.className).not.toContain("linear-gradient");
    expect(codex.querySelector('svg[data-icon="crown"]')).not.toBeNull();

    const claude = screen.getByText("PLUS").closest("[data-plan-tier]") as HTMLElement;
    expect(claude.style.getPropertyValue("--brand-l")).toBe("#d97757");

    // 没有登记品牌色的厂商不设变量，样式回落到墨色。
    const unknown = screen.getByText("PRO").closest("[data-plan-tier]") as HTMLElement;
    expect(unknown.style.getPropertyValue("--brand-l")).toBe("");
  });

  test("provider tags are neutral chips that take the brand tint in the colourful palette", () => {
    render(<ProviderTag vendor="claude">claude</ProviderTag>);
    const tag = screen.getByText("claude");
    expect(tag).toHaveClass("text-sn-label2", "colorful:text-[var(--brand-text)]");
    expect(tag.style.getPropertyValue("--brand-l")).toBe("#d97757");
    // logo 默认不画：只放图标的紧凑卡片会把 VendorIcon 当内容传进来，再画一个就成了两个。
    expect(tag.querySelector("img, svg")).toBeNull();
  });
});

describe("chart colour helpers", () => {
  test("withAlpha turns hex into rgba and leaves other formats alone", () => {
    expect(withAlpha("#6366f1", 0.5)).toBe("rgba(99, 102, 241, 0.5)");
    expect(withAlpha("#fff", 1)).toBe("rgba(255, 255, 255, 1)");
    expect(withAlpha("rgba(0,0,0,0.1)", 0.5)).toBe("rgba(0,0,0,0.1)");
  });

  test("chartGradient fades the same colour top to bottom", () => {
    const gradient = chartGradient("#10b981", 0.3, 0);
    expect(gradient).toMatchObject({ type: "linear", x2: 0, y2: 1 });
    expect(gradient.colorStops.map((stop) => stop.color)).toEqual([
      "rgba(16, 185, 129, 0.3)",
      "rgba(16, 185, 129, 0)",
    ]);
  });
});
