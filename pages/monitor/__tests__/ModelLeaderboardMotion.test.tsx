import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { normalizeMonitorOverview } from "@code-proxy/api-client";
import { ModelLeaderboardCard } from "../components/RankingCards";

function renderAsWideDesktop() {
  window.matchMedia = ((query: string) =>
    ({
      matches: /min-width/.test(query),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
}

function makeOverview(
  rows: Record<string, unknown>[],
  totalRequests = 1000,
) {
  return normalizeMonitorOverview({
    range: { key: "24h", start: "2026-11-30T00:00:00+08:00", end: "2026-12-01T00:00:00+08:00" },
    summary: { current: { requests: totalRequests } },
    models: { rows, total: rows.length },
  });
}

describe("ModelLeaderboardCard flicker-free refresh and 3-way micro-motion", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
    renderAsWideDesktop();
  });

  test("preserves row, ShareBar, and Sparkline DOM nodes across polls, rank swaps, and new model insertion", () => {
    const initial = makeOverview([
      {
        key: "gpt-5.4-codex",
        label: "gpt-5.4-codex",
        requests: 600,
        success: 594,
        failed: 6,
        success_rate: 99.0,
        latency_avg_ms: 8400,
        total_tokens: 120_000_000,
        cost: 245.5,
        first_token_avg_ms: 1900,
        generation_samples: 500,
        generation_tokens_per_second: 128,
        performance: {
          first_token_ms: { samples: 500, p50: 1800, p90: 4200 },
          generation_speed: { samples: 500, p50: 125, p90: 170 },
          first_token_ms_per_1k_input: 95,
        },
        trend: [200, 180, 220],
        trend_failed: [2, 1, 3],
      },
      {
        key: "claude-opus-4-6",
        label: "claude-opus-4-6",
        requests: 400,
        success: 396,
        failed: 4,
        success_rate: 99.0,
        latency_avg_ms: 6100,
        total_tokens: 80_000_000,
        cost: 310.2,
        first_token_avg_ms: 2100,
        generation_samples: 0,
        generation_tokens_per_second: null,
        performance: {
          first_token_ms: { samples: 300, p50: 2000, p90: 5100 },
          generation_speed: { samples: 0, p50: 0, p90: 0 },
          first_token_ms_per_1k_input: null,
        },
        trend: [120, 150, 130],
        trend_failed: [1, 2, 1],
      },
    ]);

    const onSelect = vi.fn();
    const { rerender, container } = render(
      <ModelLeaderboardCard
        overview={initial}
        legacy={false}
        loading={false}
        isDark={false}
        selected={[]}
        onSelect={onSelect}
      />,
    );

    const gptRowBefore = screen.getByText("gpt-5.4-codex").closest("tr")!;
    const claudeRowBefore = screen.getByText("claude-opus-4-6").closest("tr")!;
    const gptBarBefore = gptRowBefore.querySelector("[data-share-bar-fill='true']") as HTMLElement;
    const gptSvgBefore = gptRowBefore.querySelector("svg[data-sparkline-morph='true']")!;
    const claudeSvgBefore = claudeRowBefore.querySelector("svg[data-sparkline-morph='true']")!;

    // 1. ShareBar 使用 GPU scaleX，不含重播闪烁类 quota-bar-grow
    expect(gptBarBefore.style.transform).toBe("scaleX(0.6)");
    expect(gptBarBefore.className).not.toContain("quota-bar-grow");
    expect(gptSvgBefore.getAttribute("class")).not.toContain("monitor-sparkline-reveal");

    // 2. 7+1 列指标全部挂载轻量 NumberFlow（无 blur 滤镜保 60fps），且整张表零 — / --
    const gptFlows = [...gptRowBefore.querySelectorAll(".sn-nf")];
    expect(gptFlows.length).toBeGreaterThanOrEqual(9);
    expect(gptRowBefore.querySelector(".sn-nf-blur")).toBeNull();
    expect(within(claudeRowBefore).queryByText("—")).toBeNull();
    expect(within(claudeRowBefore).queryByText("--")).toBeNull();
    expect(container.textContent).not.toContain("—");

    // 3. 模拟轮询刷新：新模型插队到第 1 名 + 原有两模型互换名次 + 指标数值与占比和趋势全部变化
    const updated = makeOverview(
      [
        {
          key: "gemini-3.8-pro",
          label: "gemini-3.8-pro",
          requests: 700,
          success: 699,
          failed: 1,
          success_rate: 99.86,
          latency_avg_ms: 4200,
          total_tokens: 90_000_000,
          cost: 120.0,
          performance: {
            first_token_ms: { samples: 650, p50: 1100, p90: 2500 },
            generation_speed: { samples: 650, p50: 160, p90: 210 },
            first_token_ms_per_1k_input: 45,
          },
          trend: [200, 240, 260],
          trend_failed: [0, 0, 1],
        },
        {
          key: "claude-opus-4-6",
          label: "claude-opus-4-6",
          requests: 500,
          success: 495,
          failed: 5,
          success_rate: 99.0,
          latency_avg_ms: 5900,
          total_tokens: 95_000_000,
          cost: 340.5,
          performance: {
            first_token_ms: { samples: 350, p50: 1900, p90: 4800 },
            generation_speed: { samples: 0, p50: 0, p90: 0 },
            first_token_ms_per_1k_input: null,
          },
          trend: [140, 190, 170],
          trend_failed: [1, 3, 1],
        },
        {
          key: "gpt-5.4-codex",
          label: "gpt-5.4-codex",
          requests: 800,
          success: 790,
          failed: 10,
          success_rate: 98.75,
          latency_avg_ms: 7800,
          total_tokens: 150_000_000,
          cost: 298.8,
          performance: {
            first_token_ms: { samples: 600, p50: 1650, p90: 3900 },
            generation_speed: { samples: 600, p50: 140, p90: 185 },
            first_token_ms_per_1k_input: 88,
          },
          trend: [240, 260, 300],
          trend_failed: [3, 3, 4],
        },
      ],
      2000,
    );

    rerender(
      <ModelLeaderboardCard
        overview={updated}
        legacy={false}
        loading={false}
        isDark={false}
        selected={[]}
        onSelect={onSelect}
      />,
    );

    // 关键断言：即使新模型插入第 1 名且旧两行名次变动，既有行 <tr>、ShareBar、Sparkline <svg> 100% 保持原实例未销毁重建！
    expect(screen.getByText("gpt-5.4-codex").closest("tr")).toBe(gptRowBefore);
    expect(screen.getByText("claude-opus-4-6").closest("tr")).toBe(claudeRowBefore);
    expect(gptRowBefore.querySelector("[data-share-bar-fill='true']")).toBe(gptBarBefore);
    expect(gptRowBefore.querySelector("svg[data-sparkline-morph='true']")).toBe(gptSvgBefore);
    expect(claudeRowBefore.querySelector("svg[data-sparkline-morph='true']")).toBe(claudeSvgBefore);

    // ShareBar 占比已更新为 800 / 2000 = 0.4
    expect(gptBarBefore.style.transform).toBe("scaleX(0.4)");
    // 无样本单元格依然自然留空，无 — / --
    expect(container.textContent).not.toContain("—");
    expect(container.textContent).not.toContain("--");
  });
});
