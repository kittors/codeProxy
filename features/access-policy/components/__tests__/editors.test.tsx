import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { emptyQuotaMatrix, type QuotaCellKey } from "@code-proxy/api-client";
import { emptyMatrixDraft, emptyRouteDraft, type ModelRouteDraft } from "../../model/policyDraft";
import { ModelPatternInput } from "../ModelPatternInput";
import { ModelRoutesEditor } from "../ModelRoutesEditor";
import { PolicyTester } from "../PolicyTester";
import { QuotaMatrixEditor } from "../QuotaMatrixEditor";
import { QuotaUsageCell } from "../QuotaUsageCell";
import { KeyPolicyModal } from "../KeyPolicyModal";

const CATALOG = [{ value: "claude-opus-4-5" }, { value: "claude-opus-4-1" }, { value: "claude-sonnet-4-5" }, { value: "gpt-5" }];

describe("access policy editors", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  test("the matrix shows usage, ceilings and unavailable cells, and edits one cell at a time", async () => {
    const onChange = vi.fn();
    const usage = emptyQuotaMatrix();
    usage.cost.day = 45;
    const ceiling = emptyQuotaMatrix();
    ceiling.requests.week = 900;
    const draft = emptyMatrixDraft();
    draft.cost.day = "50";
    render(
      <QuotaMatrixEditor
        value={draft}
        onChange={onChange}
        usage={usage}
        ceiling={ceiling}
        unavailableCells={new Map<QuotaCellKey, string>([["cost.lifetime", "Not part of a template"]])}
        idPrefix="m"
        label="Quota"
      />,
    );
    const group = screen.getByRole("group", { name: "Quota" });
    // 45 / 50 已超过 80%：提示变成警告色。
    expect(within(group).getByText("$45 used")).toHaveClass("text-amber-700");
    expect(within(group).getByText("≤ 900")).toBeInTheDocument();
    expect(within(group).getByLabelText("Spend · Total: Not part of a template")).toBeInTheDocument();

    await userEvent.type(within(group).getByRole("textbox", { name: "Tokens · Weekly" }), "5");
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ tokens: expect.objectContaining({ week: "5" }), cost: expect.objectContaining({ day: "50" }) }),
    );
  });

  function TopUpHarness({ lifetime, granted = 0, ceiling = 0 }: { lifetime: string; granted?: number; ceiling?: number }) {
    const [draft, setDraft] = useState(() => {
      const initial = emptyMatrixDraft();
      initial.cost.lifetime = lifetime;
      return initial;
    });
    const usage = emptyQuotaMatrix();
    usage.cost.lifetime = 120.55;
    const limits = emptyQuotaMatrix();
    limits.cost.lifetime = ceiling;
    return (
      <QuotaMatrixEditor
        value={draft}
        onChange={setDraft}
        usage={usage}
        ceiling={limits}
        granted={new Map<QuotaCellKey, number>([["cost.lifetime", granted]])}
        idPrefix="t"
        label="Quota"
      />
    );
  }
  const total = () => screen.getByRole("textbox", { name: "Spend · Total" });
  const openTopUp = () => userEvent.click(screen.getByRole("button", { name: "Add to Spend" }));

  test("adding quota works out the total, from what is used where there was no limit", async () => {
    const { unmount } = render(<TopUpHarness lifetime="" />);
    await openTopUp();
    await userEvent.type(screen.getByRole("textbox", { name: "Add to Spend" }), "50");
    // 只写 50 的话，用了 $120.55 的人保存后立刻被拒绝。
    expect(total()).toHaveValue("171");
    expect(screen.getByText("The limit becomes $171: $120.55 used, $50.45 left.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(total()).toHaveValue("");
    unmount();

    render(<TopUpHarness lifetime="200" />);
    await openTopUp();
    await userEvent.click(screen.getByRole("button", { name: "+$50" }));
    expect(total()).toHaveValue("250");
    // 改了主意换一个数：从原来的 200 起算，不是在 250 上再加。
    await userEvent.click(screen.getByRole("button", { name: "+$100" }));
    expect(total()).toHaveValue("300");
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(total()).toHaveValue("300");
    expect(screen.queryByRole("textbox", { name: "Add to Spend" })).toBeNull();
  });

  test("what a template gives counts, and the account's own cell is the ceiling of a key", async () => {
    const { unmount } = render(<TopUpHarness lifetime="" granted={125} />);
    await openTopUp();
    await userEvent.type(screen.getByRole("textbox", { name: "Add to Spend" }), "50");
    expect(total()).toHaveValue("50");
    expect(screen.getByText("The limit becomes $175: $120.55 used, $54.45 left.")).toBeInTheDocument();
    unmount();

    render(<TopUpHarness lifetime="150" ceiling={180} />);
    await openTopUp();
    await userEvent.type(screen.getByRole("textbox", { name: "Add to Spend" }), "50");
    expect(screen.getByText(/above the account's \$180/)).toBeInTheDocument();
  });

  test("a limit below what is already used is called out before it is saved", async () => {
    render(<TopUpHarness lifetime="" />);
    expect(screen.queryByText(/requests are refused/)).toBeNull();
    await userEvent.type(total(), "100");
    expect(screen.getByText(/requests are refused/)).toBeInTheDocument();
    expect(screen.getByText("Spend · Total: $120.55 used of $100")).toBeInTheDocument();
    await openTopUp();
    await userEvent.type(screen.getByRole("textbox", { name: "Add to Spend" }), "10");
    expect(screen.getByText(/still no more than the \$120.55 already used/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Add to Spend" }), "0");
    expect(total()).toHaveValue("200");
    expect(screen.queryByText(/requests are refused/)).toBeNull();
  });

  test("model patterns become chips; wildcards preview how many models they match", async () => {
    function Harness() {
      const [value, setValue] = useState<string[]>([]);
      return <ModelPatternInput value={value} onChange={setValue} catalog={CATALOG} ariaLabel="Models" />;
    }
    render(<Harness />);
    const input = screen.getByRole("combobox", { name: "Models" });

    await userEvent.type(input, "claude-opus-*");
    expect(screen.getByRole("option", { name: /Add "claude-opus-\*"/ })).toHaveTextContent("matches 2 models");
    await userEvent.keyboard("{Enter}");
    expect(screen.getByText("claude-opus-*")).toBeInTheDocument();

    // 粘贴一串名字一次加多个，重复的忽略。
    await userEvent.click(input);
    await userEvent.paste("gpt-5, claude-opus-*  claude-sonnet-4-5");
    expect(screen.getByText("gpt-5")).toBeInTheDocument();
    expect(screen.getByText("claude-sonnet-4-5")).toBeInTheDocument();
    expect(screen.getAllByText("claude-opus-*")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Remove gpt-5" }));
    expect(screen.queryByRole("button", { name: "Remove gpt-5" })).toBeNull();
    // 输入框为空时退格删掉最后一个标签。
    await userEvent.click(input);
    await userEvent.keyboard("{Backspace}");
    expect(screen.queryByRole("button", { name: "Remove claude-sonnet-4-5" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove claude-opus-*" })).toBeInTheDocument();
  });

  test("routes can be reordered because the first match wins", async () => {
    const first: ModelRouteDraft = { ...emptyRouteDraft(), from: ["claude-opus-*"], to: "claude-sonnet-4-5" };
    const second: ModelRouteDraft = { ...emptyRouteDraft(), from: ["gpt-5"], to: "gpt-4o" };
    const onChange = vi.fn();
    render(<ModelRoutesEditor value={[first, second]} onChange={onChange} catalog={CATALOG} idPrefix="r" />);

    expect(screen.getByRole("button", { name: "Move route 1 up" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Move route 2 up" }));
    expect(onChange).toHaveBeenCalledWith([second, first]);
  });

  test("the tester explains routing, the rules in force and the fallback", async () => {
    render(
      <PolicyTester
        routes={[{ from: ["gpt-5"], to: "claude-opus-4-5" }]}
        rules={[{ name: "Opus weekly", models: ["claude-opus-*"], fallback: "claude-sonnet-4-5" }]}
        catalog={CATALOG}
      />,
    );
    await userEvent.type(screen.getByRole("combobox", { name: "Model to try" }), "gpt-5");
    expect(screen.getByText("Rewritten to claude-opus-4-5 (route 1)")).toBeInTheDocument();
    expect(screen.getByText("Bound by these rules: Opus weekly")).toBeInTheDocument();
    expect(screen.getByText('Switches to claude-sonnet-4-5 once "Opus weekly" runs out')).toBeInTheDocument();
  });

  test("the list cell orders cells by how full they are and folds the rest", () => {
    const limits = emptyQuotaMatrix();
    limits.cost.day = 100;
    limits.requests.week = 1000;
    limits.tokens.month = 10_000_000;
    limits.cost.month = 1000;
    const usage = emptyQuotaMatrix();
    usage.cost.day = 10;
    usage.requests.week = 990;
    usage.tokens.month = 5_000_000;
    usage.cost.month = 100;
    // 四格放三格，最后一格让给「+N」。
    render(<QuotaUsageCell limits={limits} usage={usage} max={3} />);
    const cells = screen.getAllByText(/\//).map((node) => node.textContent);
    expect(cells).toEqual(["990 / 1,000", "5M / 10M"]);
    expect(screen.getByRole("button", { name: "2 more limits" })).toHaveTextContent("+2");
  });

  test("the list cell counts what requests in flight hold, as the admission checks do", () => {
    const limits = emptyQuotaMatrix();
    limits.cost.day = 10;
    limits.requests.day = 100;
    const usage = emptyQuotaMatrix();
    usage.cost.day = 7.5;
    usage.requests.day = 50;
    const inFlight = { requests: 2, tokens: 3000, cost: 1 };
    render(<QuotaUsageCell limits={limits} usage={usage} inFlight={inFlight} />);

    // 7.5 + 1 已过 80%：按已用加在途的和变色、排到前面；格子里的数字仍是已用。
    const cost = screen.getByTitle("Spend · Daily: $7.5 used of $10, plus $1 reserved by requests in flight");
    expect(within(cost).getByText("$7.5 / $10")).toHaveClass("text-amber-700");
    expect(screen.getAllByText(/\//).map((node) => node.textContent)).toEqual(["$7.5 / $10", "50 / 100"]);
    // 进度条：浅色的在途段接在已用之后，总长是两者之和。
    expect(within(cost).getByTestId("quota-bar-in-flight")).toHaveStyle({ width: "85%" });
    expect(screen.getByTitle("Requests · Daily: 50 used of 100, plus 2 reserved by requests in flight")).toBeInTheDocument();
  });

  test("the list cell leaves out a reservation that shows as nothing", () => {
    const limits = emptyQuotaMatrix();
    limits.cost.day = 10;
    const usage = emptyQuotaMatrix();
    usage.cost.day = 2;
    // 还没有计费历史的 Key：在途请求只预留了请求数，花费格子没有可说的。
    render(<QuotaUsageCell limits={limits} usage={usage} inFlight={{ requests: 1, tokens: 0, cost: 0 }} />);
    expect(screen.getByTitle("Spend · Daily: $2 used of $10")).toBeInTheDocument();
    expect(screen.queryByTestId("quota-bar-in-flight")).not.toBeInTheDocument();
  });

  test("the list cell switches between two-column and single-column aligned bars based on container width", () => {
    const limits = emptyQuotaMatrix();
    limits.cost.day = 150;
    limits.requests.day = 2000;
    const usage = emptyQuotaMatrix();
    usage.cost.day = 29.04;
    usage.requests.day = 337;
    const clientWidthSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get");
    try {
      clientWidthSpy.mockReturnValue(360);
      const { container, rerender } = render(<QuotaUsageCell limits={limits} usage={usage} />);
      expect(container.firstElementChild).toHaveClass("grid-cols-2");

      // 宽列（两格放得下文字与至少 48px 进度条）保持两列并排，并预留右侧 +N 轨道让进度条跨行对齐。
      rerender(<QuotaUsageCell limits={limits} usage={usage} adaptiveColumns />);
      expect(container.firstElementChild).toHaveClass("grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem]");
      expect(container.firstElementChild).toHaveAttribute("data-quota-layout", "double");

      // 默认文字上限 144px 时双列门槛为 344px，300px 宽列也必须退为单列防止裁字。
      clientWidthSpy.mockReturnValue(300);
      rerender(<QuotaUsageCell limits={limits} usage={usage} adaptiveColumns={false} />);
      rerender(<QuotaUsageCell limits={limits} usage={usage} adaptiveColumns />);
      expect(container.firstElementChild).toHaveAttribute("data-quota-layout", "single");
      expect(container.firstElementChild).toHaveStyle({ gridTemplateColumns: "144px minmax(20px, 1fr)" });

      // 传入当前页测得文字宽度后，单列文字轨道收紧并把宽度让给进度条；282px 时 113px 文字仍可切双列。
      clientWidthSpy.mockReturnValue(200);
      rerender(
        <QuotaUsageCell
          limits={limits}
          usage={usage}
          adaptiveColumns={false}
        />,
      );
      rerender(
        <QuotaUsageCell
          limits={limits}
          usage={usage}
          adaptiveColumns
          columnSizing={{ textWidth: 113, twoColMinWidth: 282 }}
        />,
      );
      expect(container.firstElementChild).toHaveAttribute("data-quota-layout", "single");
      expect(container.firstElementChild).toHaveStyle({ gridTemplateColumns: "113px minmax(20px, 1fr)" });
      expect(screen.getByText("$29.04 / $150")).toBeInTheDocument();
      expect(screen.getByText("337 / 2,000")).toBeInTheDocument();

      clientWidthSpy.mockReturnValue(290);
      rerender(<QuotaUsageCell limits={limits} usage={usage} adaptiveColumns={false} />);
      rerender(
        <QuotaUsageCell
          limits={limits}
          usage={usage}
          adaptiveColumns
          columnSizing={{ textWidth: 113, twoColMinWidth: 282 }}
        />,
      );
      expect(container.firstElementChild).toHaveAttribute("data-quota-layout", "double");
    } finally {
      clientWidthSpy.mockRestore();
    }
  });

  test("measureQuotaColumnWidths scales font size, cap, and weight shift from appearance settings", async () => {
    vi.resetModules();
    const seenFonts: string[] = [];
    const ctx = {
      font: "",
      measureText: (text: string) => {
        seenFonts.push(ctx.font);
        const match = ctx.font.match(/^(\d+)\s+([\d.]+)px\s/);
        const weight = match ? Number(match[1]) : 400;
        const size = match ? Number(match[2]) : 12;
        const weightFactor = weight >= 700 ? 1.12 : weight >= 500 ? 1.05 : 1;
        return { width: text.length * size * 0.65 * weightFactor };
      },
    };
    const origUserAgent = navigator.userAgent;
    Object.defineProperty(navigator, "userAgent", { value: "vitest-canvas", configurable: true });
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    try {
      const { measureQuotaColumnWidths } = await import("../QuotaUsageCell");
      const hasFont = (weight: number, size: number) =>
        seenFonts.some((font) => {
          const match = font.match(/^(\d+)\s+([\d.]+)px\s/);
          return match !== null && Number(match[1]) === weight && Math.abs(Number(match[2]) - size) < 1e-4;
        });

      const limits = emptyQuotaMatrix();
      limits.cost.day = 200000;
      const usage = emptyQuotaMatrix();
      usage.cost.day = 123456.78;
      const row = [{ limits, usage }];
      const t = (key: string) => (key.endsWith(".day") ? "Day" : key);

      const base = measureQuotaColumnWidths(row, t, { uiScale: 1, textScale: 1, weightShift: 0 });
      expect(hasFont(600, 12)).toBe(true);
      expect(hasFont(400, 12)).toBe(true);
      expect(base.textWidth).toBe(144);

      seenFonts.length = 0;
      const enlarged = measureQuotaColumnWidths(row, t, { uiScale: 1, textScale: 1.2, weightShift: 0 });
      expect(hasFont(600, 14.4)).toBe(true);
      expect(hasFont(400, 14.4)).toBe(true);
      expect(enlarged.textWidth).toBe(Math.ceil(144 * 1.2));
      expect(enlarged.twoColMinWidth).toBe(2 * enlarged.textWidth + 56);

      // 字重偏移只作用于窗口标签（600 + shift），额度数值保持表格正文真实的 400。
      const shortLimits = emptyQuotaMatrix();
      shortLimits.cost.day = 150;
      const shortUsage = emptyQuotaMatrix();
      shortUsage.cost.day = 2;
      const shortRow = [{ limits: shortLimits, usage: shortUsage }];
      seenFonts.length = 0;
      const normalWeight = measureQuotaColumnWidths(shortRow, t, { uiScale: 1, textScale: 1, weightShift: 0 });
      seenFonts.length = 0;
      const heavierWeight = measureQuotaColumnWidths(shortRow, t, { uiScale: 1, textScale: 1, weightShift: 100 });
      expect(hasFont(700, 12)).toBe(true);
      expect(hasFont(400, 12)).toBe(true);
      expect(hasFont(500, 12)).toBe(false);
      expect(heavierWeight.textWidth).toBeGreaterThan(normalWeight.textWidth);

      seenFonts.length = 0;
      const lighterWeight = measureQuotaColumnWidths(shortRow, t, { uiScale: 1, textScale: 1.2, weightShift: -100 });
      expect(hasFont(500, 14.4)).toBe(true);
      expect(hasFont(400, 14.4)).toBe(true);
      expect(hasFont(300, 14.4)).toBe(false);
      expect(lighterWeight.textWidth).toBeGreaterThan(normalWeight.textWidth);
    } finally {
      getContextSpy.mockRestore();
      Object.defineProperty(navigator, "userAgent", { value: origUserAgent, configurable: true });
      vi.resetModules();
    }
  });

  test("the matrix tells what is used, what requests in flight hold and the limit apart", () => {
    const usage = emptyQuotaMatrix();
    usage.cost.day = 4;
    usage.requests.day = 9;
    usage.tokens.day = 1000;
    const draft = emptyMatrixDraft();
    draft.cost.day = "5";
    draft.requests.day = "100";
    draft.tokens.day = "5K";
    render(
      <QuotaMatrixEditor
        value={draft}
        usage={usage}
        inFlight={{ requests: 2, tokens: 300, cost: 1.5 }}
        idPrefix="m"
        label="Quota"
      />,
    );
    const group = screen.getByRole("group", { name: "Quota" });
    // 4 + 1.5 超过上限 5：下一次请求会被拒，提示是用尽的颜色。
    const cost = within(group).getByText("$4 used · $1.5 in flight");
    expect(cost).toHaveClass("text-rose-600");
    expect(cost).toHaveAttribute("title", "$4 used · $1.5 in flight");
    expect(within(group).getByText("9 used · 2 in flight")).toHaveClass("text-sn-label2");
    expect(within(group).getByText("1,000 used · 300 in flight")).toBeInTheDocument();
  });

  test("the key editor checks the account ceiling before submitting", async () => {
    const onSubmit = vi.fn();
    const ceiling = emptyQuotaMatrix();
    ceiling.cost.day = 50;
    render(
      <KeyPolicyModal
        open
        mode="create"
        ceiling={ceiling}
        capabilities={{ accessPolicy: true, modelFallback: true }}
        catalog={CATALOG}
        existingNames={["Taken"]}
        saving={false}
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "New key" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Name" }), "taken");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(within(dialog).getByText("That name is already taken")).toBeInTheDocument();

    const name = within(dialog).getByRole("textbox", { name: "Name" });
    await userEvent.clear(name);
    await userEvent.type(name, "worker");
    await userEvent.click(within(dialog).getByRole("tab", { name: /Quota/ }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Spend · Daily" }), "80");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(within(dialog).getByText("Can't exceed the account limit of $50")).toBeInTheDocument();

    const day = within(dialog).getByRole("textbox", { name: "Spend · Daily" });
    await userEvent.clear(day);
    await userEvent.type(day, "40");
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Tokens · Daily" }), "2M");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "worker",
        rules: [],
        limits: expect.objectContaining({
          cost: expect.objectContaining({ day: 40 }),
          tokens: expect.objectContaining({ day: 2_000_000 }),
        }),
      }),
    );
  });
});
