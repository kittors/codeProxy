import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import * as SatinIcons from "../icons";

describe("Satin Solar icons registry", () => {
  test("所有导出的 Satin 图标组件均映射到真实存在的 Satin Solar SVG 路径且不为空", () => {
    const entries = Object.entries(SatinIcons).filter(
      ([, value]) => typeof value === "function",
    ) as Array<[string, SatinIcons.SatinIconComponent]>;

    expect(entries.length).toBeGreaterThan(200);

    const missing: string[] = [];
    for (const [exportName, IconComp] of entries) {
      const { container, unmount } = render(<IconComp size={16} />);
      const svg = container.querySelector("svg.sn-ic");
      if (!svg || !svg.innerHTML.trim()) {
        missing.push(`${exportName} -> ${IconComp.satinName ?? "unknown"}`);
      }
      unmount();
    }

    expect(missing).toEqual([]);
  });

  test("启用 / 停用和测延迟在同一张卡片上，图标不能一样", () => {
    expect(SatinIcons.Power.satinName).toBe("power");
    expect(SatinIcons.Zap.satinName).not.toBe(SatinIcons.Power.satinName);
  });

  test("没有图标映射到「旋转手机屏幕」：刷新、重试、重置一律是圆形箭头", () => {
    const screenRotation = Object.entries(SatinIcons)
      .filter(([, value]) => typeof value === "function")
      .filter(([, value]) =>
        ["rotate-ccw", "rotate-cw"].includes(
          (value as SatinIcons.SatinIconComponent).satinName ?? "",
        ),
      )
      .map(([name]) => name);

    expect(screenRotation).toEqual([]);
    for (const icon of [SatinIcons.RefreshCcw, SatinIcons.RotateCcw, SatinIcons.RotateCw]) {
      expect(icon.satinName).toBe("refresh-cw");
    }
  });
});
