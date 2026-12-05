import { render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { NumberFlow, NumberFlowText } from "../NumberFlow";

type RecordedAnim = {
  target: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  cancelled: boolean;
  finished: boolean;
  finish: () => void;
  cancel: () => void;
  onfinish: ((this: Animation, ev: AnimationPlaybackEvent) => unknown) | null;
};

function installAnimateSpy() {
  const original = Element.prototype.animate;
  const records: RecordedAnim[] = [];

  Element.prototype.animate = function (
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) {
    const rec: RecordedAnim = {
      target: this,
      keyframes: Array.isArray(keyframes) ? keyframes : [],
      options: typeof options === "number" ? { duration: options } : (options ?? {}),
      cancelled: false,
      finished: false,
      onfinish: null,
      finish() {
        if (rec.finished || rec.cancelled) return;
        rec.finished = true;
        rec.onfinish?.call(anim, {} as AnimationPlaybackEvent);
      },
      cancel() {
        rec.cancelled = true;
      },
    };
    const anim = {
      get onfinish() {
        return rec.onfinish;
      },
      set onfinish(fn) {
        rec.onfinish = fn;
      },
      cancel: () => rec.cancel(),
      finish: () => rec.finish(),
      play: () => undefined,
      pause: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      finished: Promise.resolve(),
      playState: "running",
    } as unknown as Animation;
    records.push(rec);
    return anim;
  } as typeof Element.prototype.animate;

  return {
    records,
    restore() {
      Element.prototype.animate = original;
    },
  };
}

function parseTranslateYPercent(frame: Keyframe | undefined): number {
  const raw = typeof frame?.transform === "string" ? frame.transform : "";
  const match = raw.match(/translateY\((-?\d+(?:\.\d+)?)%\)/);
  if (!match) throw new Error(`Expected translateY(...%), got "${raw}"`);
  return Number(match[1]);
}

describe("NumberFlow (Satin faithful implementation)", () => {
  afterEach(() => {
    document.documentElement.classList.remove("sn-reduce-motion");
    vi.useRealTimers();
  });

  test("mounts instantly without rolling animations and renders accessible text", () => {
    const spy = installAnimateSpy();
    try {
      const { container } = render(
        <NumberFlow value={50059} format={(v) => Math.round(v).toLocaleString("en-US")} />,
      );
      const root = container.querySelector(".sn-nf");
      expect(root).not.toBeNull();
      expect(root?.getAttribute("data-nf-style")).toBe("roll");
      expect(root?.getAttribute("aria-label")).toBe("50,059");
      expect(root?.querySelector(".sn-nf-sr")?.textContent).toBe("50,059");
      // 5 digits + 1 comma separator
      expect(root?.querySelectorAll(".sn-nf-d").length).toBe(5);
      expect(root?.querySelectorAll(".sn-nf-c").length).toBe(1);
      // 静止态通过 data-digit 伪元素渲染且清空 DOM 文本，既避免缩放下 50 行取整漂移，
      // 又防止单数字与 .sn-nf-sr 产生重复文本节点
      const cols = Array.from(root?.querySelectorAll<HTMLElement>(".sn-nf-col") ?? []);
      expect(cols.map((c) => c.dataset.digit)).toEqual(["5", "0", "0", "5", "9"]);
      expect(cols.every((c) => c.textContent === "" && c.style.transform === "" && !c.dataset.rolling)).toBe(true);
      expect(spy.records.length).toBe(0);
    } finally {
      spy.restore();
    }
  });

  test("rolls only changed digits in value-based direction with 30ms stagger from ones place", () => {
    const spy = installAnimateSpy();
    try {
      const formatCompact = (v: number) => `${(v / 1000).toFixed(1)}K`;
      // 注意："120.5K" 字符串字典序小于 "50.1K"，但底层数值 120500 > 50100，必须判定为增大（向上滚，translateY 更负）
      const { container, rerender } = render(
        <NumberFlow value={50100} format={formatCompact} />,
      );
      expect(spy.records.length).toBe(0);

      // 先测试同位数增大：50.1K -> 53.4K（仅个位小数 .1->.4 和 0->3 变化，5 不变）
      rerender(<NumberFlow value={53400} format={formatCompact} />);
      const colAnims = spy.records.filter((r) => r.target.classList.contains("sn-nf-col"));
      expect(colAnims.length).toBe(2);
      // 从右往左：第 1 个变化位延迟 0ms，第 2 个变化位延迟 30ms
      expect(colAnims[0].options.delay).toBe(0);
      expect(colAnims[1].options.delay).toBe(30);
      // 增大时向上滚（translateY 从较不负滚动到更负）
      expect(parseTranslateYPercent(colAnims[0].keyframes[1])).toBeLessThan(
        parseTranslateYPercent(colAnims[0].keyframes[0]),
      );
      expect(parseTranslateYPercent(colAnims[1].keyframes[1])).toBeLessThan(
        parseTranslateYPercent(colAnims[1].keyframes[0]),
      );

      // 数值减小：53.4K -> 51.2K（向下滚，translateY 从更负滚动到较不负）
      spy.records.length = 0;
      rerender(<NumberFlow value={51200} format={formatCompact} />);
      const downAnims = spy.records.filter((r) => r.target.classList.contains("sn-nf-col"));
      expect(downAnims.length).toBe(2);
      expect(downAnims[0].options.delay).toBe(0);
      expect(downAnims[1].options.delay).toBe(30);
      expect(parseTranslateYPercent(downAnims[0].keyframes[1])).toBeGreaterThan(
        parseTranslateYPercent(downAnims[0].keyframes[0]),
      );

      // 验证字典序反向的真实数值增长：51.2K (51200) -> 120.5K (120500) 向上滚
      spy.records.length = 0;
      rerender(<NumberFlow value={120500} format={formatCompact} />);
      const crossWidthCols = spy.records.filter((r) => r.target.classList.contains("sn-nf-col"));
      expect(crossWidthCols.length).toBeGreaterThanOrEqual(3);
      for (const anim of crossWidthCols) {
        expect(parseTranslateYPercent(anim.keyframes[1])).toBeLessThan(
          parseTranslateYPercent(anim.keyframes[0]),
        );
      }
      expect(container.querySelector(".sn-nf")?.getAttribute("aria-label")).toBe("120.5K");
    } finally {
      spy.restore();
    }
  });

  test("grows and shrinks digit and separator slots smoothly for 99->100->999->1,000->999", () => {
    const spy = installAnimateSpy();
    try {
      const formatInt = (v: number) => Math.round(v).toLocaleString("en-US");
      const { container, rerender } = render(<NumberFlow value={99} format={formatInt} />);
      const root = container.querySelector(".sn-nf")!;
      expect(root.querySelectorAll(".sn-nf-d").length).toBe(2);

      // 99 -> 100：新增百位，从 0px 宽长出
      rerender(<NumberFlow value={100} format={formatInt} />);
      const enterAnims99 = spy.records.filter(
        (r) => r.target.classList.contains("sn-nf-d") && r.keyframes[0]?.width === "0px",
      );
      expect(enterAnims99.length).toBe(1);
      expect(enterAnims99[0].keyframes[1]?.width).toBe("1ch");
      expect(root.querySelectorAll(".sn-nf-d").length).toBe(3);

      // 999 -> 1,000：新增千位和千分位逗号
      rerender(<NumberFlow value={999} format={formatInt} />);
      spy.records.length = 0;
      rerender(<NumberFlow value={1000} format={formatInt} />);
      const enterWidthAnims = spy.records.filter((r) => r.keyframes[0]?.width === "0px");
      expect(enterWidthAnims.length).toBe(2); // "1" + ","
      expect(root.querySelectorAll(".sn-nf-d").length).toBe(4);
      expect(root.querySelectorAll(".sn-nf-c").length).toBe(1);

      // 1,000 -> 999：减少的千位和千分位逗号收成 0px 并在动画完成后清理 DOM
      spy.records.length = 0;
      rerender(<NumberFlow value={999} format={formatInt} />);
      const exitWidthAnims = spy.records.filter((r) => r.keyframes[1]?.width === "0px");
      expect(exitWidthAnims.length).toBe(2);
      for (const anim of exitWidthAnims) anim.finish();
      expect(root.querySelectorAll(".sn-nf-d").length).toBe(3);
      expect(root.querySelectorAll(".sn-nf-c").length).toBe(0);
    } finally {
      spy.restore();
    }
  });

  test("keeps non-digit symbols ($, comma, dot, %, K/M/B) stationary without rebuilding nodes", () => {
    const spy = installAnimateSpy();
    try {
      const formatUsd = (v: number) =>
        `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const { container, rerender } = render(<NumberFlow value={2741.88} format={formatUsd} />);
      const root = container.querySelector(".sn-nf")!;
      const initialSymbols = Array.from(root.querySelectorAll(".sn-nf-c"));
      expect(initialSymbols.map((n) => n.textContent)).toEqual(["$", ",", "."]);

      rerender(<NumberFlow value={2985.42} format={formatUsd} />);
      const updatedSymbols = Array.from(root.querySelectorAll(".sn-nf-c"));
      expect(updatedSymbols.length).toBe(3);
      // 非数字槽位应复用完全相同的 DOM 节点，不跟着滚
      expect(updatedSymbols[0]).toBe(initialSymbols[0]);
      expect(updatedSymbols[1]).toBe(initialSymbols[1]);
      expect(updatedSymbols[2]).toBe(initialSymbols[2]);
      expect(spy.records.some((r) => r.target.classList.contains("sn-nf-c"))).toBe(false);
    } finally {
      spy.restore();
    }
  });

  test("supports roll, blur, push, and fade styles and switches effect cleanly", () => {
    const spy = installAnimateSpy();
    try {
      const { container, rerender } = render(
        <NumberFlow value={12} format={(v) => String(v)} effect="fade" />,
      );
      const root = container.querySelector(".sn-nf")!;
      expect(root.getAttribute("data-nf-style")).toBe("fade");
      expect(root.querySelectorAll(".sn-nf-g").length).toBe(2);

      rerender(<NumberFlow value={19} format={(v) => String(v)} effect="fade" />);
      const fadeAnims = spy.records.filter((r) => r.target.classList.contains("sn-nf-g"));
      expect(fadeAnims.length).toBe(2);
      expect(fadeAnims[0].keyframes[1]?.transform).toBe("scale(.7)");
      expect(fadeAnims[1].keyframes[0]?.transform).toBe("scale(1.35)");

      // 动态切换至 push
      spy.records.length = 0;
      rerender(<NumberFlow value={19} format={(v) => String(v)} effect="push" />);
      expect(root.getAttribute("data-nf-style")).toBe("push");
      rerender(<NumberFlow value={25} format={(v) => String(v)} effect="push" />);
      const pushAnims = spy.records.filter((r) => r.target.classList.contains("sn-nf-g"));
      expect(pushAnims.length).toBeGreaterThanOrEqual(2);
      expect(String(pushAnims[0].keyframes[1]?.transform)).toContain("translateY(");

      // 动态切换至 blur
      rerender(<NumberFlow value={25} format={(v) => String(v)} effect="blur" />);
      expect(root.getAttribute("data-nf-style")).toBe("blur");
      expect(document.body.querySelectorAll('filter[id^="nfb"]').length).toBe(2);
    } finally {
      spy.restore();
    }
  });

  test("continues smoothly across rapid mid-flight updates without leaking animations or slots", () => {
    const spy = installAnimateSpy();
    try {
      const { container, rerender } = render(<NumberFlow value={10} format={(v) => String(v)} />);
      rerender(<NumberFlow value={58} format={(v) => String(v)} />);
      const firstBatch = [...spy.records];
      expect(firstBatch.length).toBe(2);

      // 在第一次动画尚未完成时立刻再来新值
      rerender(<NumberFlow value={84} format={(v) => String(v)} />);
      expect(firstBatch.every((a) => a.cancelled)).toBe(true);
      const secondBatch = spy.records.slice(2);
      expect(secondBatch.length).toBe(2);
      for (const a of secondBatch) a.finish();

      const root = container.querySelector(".sn-nf")!;
      expect(root.getAttribute("aria-label")).toBe("84");
      expect(root.querySelectorAll(".sn-nf-d").length).toBe(2);
      const settledCols = Array.from(root.querySelectorAll<HTMLElement>(".sn-nf-col"));
      expect(settledCols.map((c) => c.dataset.digit)).toEqual(["8", "4"]);
      expect(settledCols.every((c) => c.textContent === "" && c.style.transform === "" && !c.dataset.rolling)).toBe(true);
    } finally {
      spy.restore();
    }
  });

  test("cleans up blur timers, dynamic SVG filters, and active WAAPI animations on unmount", () => {
    vi.useFakeTimers();
    const spy = installAnimateSpy();
    try {
      const { rerender, unmount } = render(
        <NumberFlow value={123} format={(v) => String(v)} effect="blur" />,
      );
      expect(document.body.querySelectorAll('filter[id^="nfb"]').length).toBe(3);

      rerender(<NumberFlow value={789} format={(v) => String(v)} effect="blur" />);
      expect(spy.records.length).toBe(3);

      unmount();

      // 所有活跃动画已取消、SVG filter 与空 <svg> 容器彻底卸载、定时器已清空
      expect(spy.records.every((a) => a.cancelled)).toBe(true);
      expect(document.body.querySelectorAll('filter[id^="nfb"]').length).toBe(0);
      expect(document.body.querySelectorAll("svg > defs").length).toBe(0);
      expect(() => vi.runAllTimers()).not.toThrow();
    } finally {
      spy.restore();
    }
  });

  test("switches instantly without animations when prefers-reduced-motion or reduced prop is active", () => {
    const spy = installAnimateSpy();
    try {
      const { container, rerender } = render(
        <NumberFlow value={10} format={(v) => String(v)} reduced />,
      );
      rerender(<NumberFlow value={1024} format={(v) => v.toLocaleString("en-US")} reduced />);
      expect(spy.records.length).toBe(0);
      expect(container.querySelector(".sn-nf")?.getAttribute("aria-label")).toBe("1,024");

      // 全局 .sn-reduce-motion 类同样生效
      document.documentElement.classList.add("sn-reduce-motion");
      const { container: c2, rerender: rerender2 } = render(
        <NumberFlow value={5} format={(v) => String(v)} />,
      );
      rerender2(<NumberFlow value={99} format={(v) => String(v)} />);
      expect(spy.records.length).toBe(0);
      expect(c2.querySelector(".sn-nf")?.getAttribute("aria-label")).toBe("99");
    } finally {
      spy.restore();
    }
  });

  test("refreshes silently when format changes for the same value and guards non-finite inputs", () => {
    const spy = installAnimateSpy();
    try {
      const { container, rerender } = render(
        <NumberFlow value={12.5} format={(v) => `$${v.toFixed(2)}`} />,
      );
      expect(container.querySelector(".sn-nf")?.getAttribute("aria-label")).toBe("$12.50");

      // 同值仅切币种格式，应静默直切，不乱滚
      rerender(<NumberFlow value={12.5} format={(v) => `¥${v.toFixed(2)}`} />);
      expect(spy.records.length).toBe(0);
      expect(container.querySelector(".sn-nf")?.getAttribute("aria-label")).toBe("¥12.50");

      // 非法数值 NaN / Infinity 安全兜底为 0
      rerender(<NumberFlow value={Number.NaN} format={(v) => `${v}%`} reduced />);
      expect(container.querySelector(".sn-nf")?.getAttribute("aria-label")).toBe("0%");
    } finally {
      spy.restore();
    }
  });

  test("NumberFlowText preserves i18n word order with independent NumberFlow instances", () => {
    const formatInt = (v: number) => Math.round(v).toLocaleString("en-US");
    const { container, rerender } = render(
      <NumberFlowText
        template="第 {{start}}–{{end}} 条，共 {{total}} 条"
        tokens={{
          start: { value: 1, format: formatInt },
          end: { value: 50, format: formatInt },
          total: { value: 50059, format: formatInt },
        }}
      />,
    );

    const wrapper = container.firstElementChild!;
    expect(wrapper.getAttribute("data-flow-text")).toBe("第 1–50 条，共 50,059 条");
    const flows = Array.from(wrapper.querySelectorAll(".sn-nf"));
    expect(flows.map((el) => el.getAttribute("aria-label"))).toEqual(["1", "50", "50,059"]);

    // 切换英文模板并翻页更新
    rerender(
      <NumberFlowText
        template="{{start}}–{{end}} of {{total}}"
        tokens={{
          start: { value: 51, format: formatInt },
          end: { value: 100, format: formatInt },
          total: { value: 50059, format: formatInt },
        }}
      />,
    );
    expect(wrapper.getAttribute("data-flow-text")).toBe("51–100 of 50,059");
    expect(Array.from(wrapper.querySelectorAll(".sn-nf")).map((el) => el.getAttribute("aria-label"))).toEqual([
      "51",
      "100",
      "50,059",
    ]);
  });

  test("single-digit rest state exposes exactly one text node (.sn-nf-sr) for screen readers and queries", () => {
    const { getByText } = render(<NumberFlow value={2} format={(v) => String(v)} />);
    const match = getByText("2");
    expect(match.className).toBe("sn-nf-sr");
  });
});
