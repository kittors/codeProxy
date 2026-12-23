import { expect, type Page } from "@playwright/test";

export type PixelGridMetric =
  | "fracBox"
  | "fracFont"
  | "tiny"
  | "ctrlHeights"
  | "ctrlCenter"
  | "baseSame"
  | "hardClip"
  | "vClip"
  | "overlap"
  | "hscroll"
  | "barAlign";

export const DEFAULT_SCALE_METRICS: readonly PixelGridMetric[] = [
  "fracBox",
  "fracFont",
  "tiny",
  "ctrlHeights",
  "ctrlCenter",
  "baseSame",
  "hardClip",
  "vClip",
  "overlap",
  "hscroll",
  "barAlign",
];

/** 非 1.0 缩放允许小数像素，只守卫裁字与横向滚动。 */
export const SCALED_METRICS: readonly PixelGridMetric[] = ["hardClip", "vClip", "hscroll"];

export interface PixelGridCounts extends Record<PixelGridMetric, number> {
  text: number;
  boxes: number;
}

export interface PixelGridReport {
  counts: PixelGridCounts;
  samples: Record<PixelGridMetric, string[]>;
}

/**
 * 等待字体加载完成、有限时长入场动画（如 sn-fade-up、NumberFlow）播完，
 * 并经过两帧布局提交。忽略 scroll-driven（duration="auto"）和无限循环动画。
 */
export async function waitForPixelGridSettle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    if ("fonts" in document) {
      await document.fonts.ready;
    }
    const deadline = performance.now() + 1500;
    while (performance.now() < deadline) {
      const finiteRunning = document.getAnimations().filter((animation) => {
        if (animation.playState !== "running") return false;
        const timing = animation.effect?.getTiming();
        if (!timing) return false;
        const duration = timing.duration;
        const iterations = timing.iterations ?? 1;
        return (
          typeof duration === "number" &&
          Number.isFinite(duration) &&
          duration > 0 &&
          Number.isFinite(iterations)
        );
      });
      if (finiteRunning.length === 0) break;
      const remaining = Math.max(16, deadline - performance.now());
      await Promise.race([
        Promise.allSettled(finiteRunning.map((animation) => animation.finished)),
        new Promise<void>((resolve) => setTimeout(resolve, remaining)),
      ]);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

/**
 * 在页面内执行只读几何体检（自包含，不依赖外部作用域）。
 * 覆盖：小数盒子、小数字号、过小字号、同行控件不等高/不同中线、
 * 同字号基线错位（含 NumberFlow 滚筒数字）、水平/垂直裁字、文本重叠与横向滚动溢出。
 */
export async function measurePixelGrid(page: Page): Promise<PixelGridReport> {
  return page.evaluate((): PixelGridReport => {
    interface FontMetrics {
      ascent: number;
      descent: number;
      capHeight: number;
    }

    interface ClipBounds {
      left: number;
      top: number;
      right: number;
      bottom: number;
    }

    interface TextFragment {
      element: Element;
      isNumberFlow: boolean;
      text: string;
      left: number;
      right: number;
      top: number;
      bottom: number;
      baseline: number;
      size: number;
      lines: number;
      capHeight: number;
    }

    interface RowTextItem extends TextFragment {
      kid: Element;
      lineCount: number;
      lineIndex: number;
    }

    type MetricKey =
      | "fracBox"
      | "fracFont"
      | "tiny"
      | "ctrlHeights"
      | "ctrlCenter"
      | "baseSame"
      | "hardClip"
      | "vClip"
      | "overlap"
      | "hscroll"
      | "barAlign";

    const CTRL_SELECTOR = [
      "button",
      "input:not([type=hidden]):not([type=checkbox]):not([type=radio])",
      "select",
      "textarea",
      "[role=combobox]",
      "[role=tablist]",
      "[role=radiogroup]",
      ".sn-seg",
      ".sn-input",
      ".sn-btn",
    ].join(",");

    const MAX_SAMPLES_PER_METRIC = 40;
    const canvasCtx = document.createElement("canvas").getContext("2d");
    const fontCache = new Map<string, FontMetrics>();
    const styleCache = new WeakMap<Element, CSSStyleDeclaration>();
    const clipCache = new WeakMap<Element, ClipBounds>();

    const counts: Record<MetricKey, number> & { text: number; boxes: number } = {
      fracBox: 0,
      fracFont: 0,
      tiny: 0,
      ctrlHeights: 0,
      ctrlCenter: 0,
      baseSame: 0,
      hardClip: 0,
      vClip: 0,
      overlap: 0,
      hscroll: 0,
      barAlign: 0,
      text: 0,
      boxes: 0,
    };

    const samples: Record<MetricKey, string[]> = {
      fracBox: [],
      fracFont: [],
      tiny: [],
      ctrlHeights: [],
      ctrlCenter: [],
      baseSame: [],
      hardClip: [],
      vClip: [],
      overlap: [],
      hscroll: [],
      barAlign: [],
    };

    const seenByMetric = new Map<MetricKey, Set<string>>();
    const progressBarsByCol = new Map<
      Element,
      Map<string, Map<Element, Array<{ left: number; right: number }>>>
    >();

    const round2 = (value: number): number => Math.round(value * 100) / 100;
    const isFractional = (value: number): boolean => Math.abs(value - Math.round(value)) > 0.02;

    const getStyle = (element: Element): CSSStyleDeclaration => {
      let style = styleCache.get(element);
      if (!style) {
        style = getComputedStyle(element);
        styleCache.set(element, style);
      }
      return style;
    };

    const getFontMetrics = (style: CSSStyleDeclaration): FontMetrics => {
      const key = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const cached = fontCache.get(key);
      if (cached) return cached;
      if (!canvasCtx) {
        const size = Number.parseFloat(style.fontSize) || 14;
        const fallback = { ascent: Math.round(size * 0.8), descent: Math.round(size * 0.2), capHeight: size * 0.7 };
        fontCache.set(key, fallback);
        return fallback;
      }
      canvasCtx.font = key;
      const sample = canvasCtx.measureText("Hg国");
      const cap = canvasCtx.measureText("H");
      const metrics: FontMetrics = {
        ascent: Math.round(sample.fontBoundingBoxAscent),
        descent: Math.round(sample.fontBoundingBoxDescent),
        capHeight: cap.actualBoundingBoxAscent,
      };
      fontCache.set(key, metrics);
      return metrics;
    };

    const getClipBounds = (element: Element | null): ClipBounds => {
      if (!element || element === document.documentElement) {
        return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
      }
      const cached = clipCache.get(element);
      if (cached) return cached;
      const parentBounds = getClipBounds(element.parentElement);
      const style = getStyle(element);
      let bounds = parentBounds;
      if (style.overflowX !== "visible" || style.overflowY !== "visible" || style.clipPath !== "none") {
        const rect = element.getBoundingClientRect();
        bounds = style.clipPath.startsWith("inset(50%")
          ? { left: 0, top: 0, right: 0, bottom: 0 }
          : {
              left: Math.max(parentBounds.left, rect.left),
              top: Math.max(parentBounds.top, rect.top),
              right: Math.min(parentBounds.right, rect.right),
              bottom: Math.min(parentBounds.bottom, rect.bottom),
            };
      }
      clipCache.set(element, bounds);
      return bounds;
    };

    const isRectShown = (rect: DOMRect, bounds: ClipBounds, minHeightRatio = 0.6): boolean => {
      const visibleHeight = Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top);
      const visibleWidth = Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left);
      return visibleHeight > rect.height * minHeightRatio && visibleWidth > Math.min(4, rect.width * 0.5);
    };

    const isVisible = (element: Element): boolean =>
      element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
        contentVisibilityAuto: true,
      });

    const getShortText = (element: Element): string =>
      (element instanceof HTMLElement ? element.innerText : element.textContent || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 28);

    const describeElement = (element: Element): string => {
      const id = element.id ? `#${element.id}` : "";
      const classes = [...element.classList]
        .slice(0, 4)
        .map((cls) => `.${cls}`)
        .join("");
      return `${element.tagName.toLowerCase()}${id}${classes} 「${getShortText(element)}」`;
    };

    const isBoxyElement = (element: Element): boolean => {
      const style = getStyle(element);
      const hasBorder =
        Number.parseFloat(style.borderTopWidth) +
          Number.parseFloat(style.borderBottomWidth) +
          Number.parseFloat(style.borderLeftWidth) >
        0;
      return (
        style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
        style.backgroundImage !== "none" ||
        hasBorder ||
        style.boxShadow !== "none"
      );
    };

    const recordIssue = (metric: MetricKey, detail: string, dedupeKey?: string): void => {
      if (dedupeKey !== undefined) {
        let seen = seenByMetric.get(metric);
        if (!seen) {
          seen = new Set<string>();
          seenByMetric.set(metric, seen);
        }
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);
      }
      counts[metric] += 1;
      if (samples[metric].length < MAX_SAMPLES_PER_METRIC) {
        samples[metric].push(detail);
      }
    };

    const recordFontSample = (metric: "tiny" | "fracFont", detail: string, dedupeKey: string): void => {
      counts[metric] += 1;
      let seen = seenByMetric.get(metric);
      if (!seen) {
        seen = new Set<string>();
        seenByMetric.set(metric, seen);
      }
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      if (samples[metric].length < MAX_SAMPLES_PER_METRIC) {
        samples[metric].push(detail);
      }
    };

    const root = document.body;
    const allElements = [...root.querySelectorAll("*")].filter(
      (element) => !element.closest("script,style,noscript,[aria-hidden=true][inert]"),
    );

    // 1) 采集可见文本片段与 NumberFlow 滚筒数字。
    const fragmentsByElement = new Map<Element, TextFragment[]>();
    const fragments: TextFragment[] = [];
    const pushFragment = (element: Element, fragment: TextFragment): void => {
      const list = fragmentsByElement.get(element);
      if (list) list.push(fragment);
      else fragmentsByElement.set(element, [fragment]);
      fragments.push(fragment);
    };

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      const content = node.textContent?.trim() ?? "";
      if (!content || !parent || parent.closest("script,style,noscript,svg,.sn-nf-sr,select") || !isVisible(parent)) {
        continue;
      }
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 0.5);
      if (rects.length === 0 || !isRectShown(rects[0], getClipBounds(parent))) continue;

      const style = getStyle(parent);
      const font = getFontMetrics(style);
      const size = Number.parseFloat(style.fontSize);
      const lines = new Set(rects.map((rect) => Math.round(rect.top))).size;
      pushFragment(parent, {
        element: parent,
        isNumberFlow: false,
        text: content.slice(0, 24),
        left: rects[0].left,
        right: rects[rects.length - 1].right,
        top: rects[0].top,
        bottom: rects[0].top + font.ascent + font.descent,
        baseline: rects[0].top + font.ascent,
        size,
        lines,
        capHeight: font.capHeight,
      });
    }

    for (const numberFlow of root.querySelectorAll(".sn-nf")) {
      const digit = numberFlow.querySelector(".sn-nf-d");
      if (!digit || !isVisible(numberFlow)) continue;
      // 用整个数字的矩形判定可见性与左右边界，避免首位被裁出容器时整条数字被跳过。
      const flowRect = numberFlow.getBoundingClientRect();
      if (flowRect.width < 1 || flowRect.height < 1 || !isRectShown(flowRect, getClipBounds(numberFlow))) continue;
      const digitRect = digit.getBoundingClientRect();
      const style = getStyle(digit);
      const font = getFontMetrics(style);
      const baseline = digitRect.top + (digitRect.height - font.ascent - font.descent) / 2 + font.ascent;
      const label = (numberFlow.querySelector(".sn-nf-sr")?.textContent || getShortText(numberFlow)).slice(0, 24);
      pushFragment(numberFlow, {
        element: numberFlow,
        isNumberFlow: true,
        text: label,
        left: flowRect.left,
        right: flowRect.right,
        top: baseline - font.ascent,
        bottom: baseline + font.descent,
        baseline,
        size: Number.parseFloat(style.fontSize),
        lines: 1,
        capHeight: font.capHeight,
      });
    }

    counts.text = fragments.length;

    // 2) 检查字号（tiny / fracFont）和水平裁切（包含向左溢出）。
    for (const fragment of fragments) {
      if (fragment.size < 11) {
        recordFontSample(
          "tiny",
          `${round2(fragment.size)}px ${describeElement(fragment.element).slice(0, 70)}`,
          `tiny|${fragment.element.className}|${round2(fragment.size)}`,
        );
      }
      if (isFractional(fragment.size)) {
        recordFontSample(
          "fracFont",
          `${round2(fragment.size)}px ${describeElement(fragment.element).slice(0, 70)}`,
          `frac|${fragment.element.className}|${round2(fragment.size)}`,
        );
      }

      let ancestor: Element | null = fragment.element;
      const tolerance = 1;
      while (ancestor && ancestor !== document.body) {
        const style = getStyle(ancestor);
        if (style.overflowX !== "visible" || style.clipPath !== "none") {
          const ancestorRect = ancestor.getBoundingClientRect();
          const leftOverflow = ancestorRect.left - fragment.left;
          const rightOverflow = fragment.right - ancestorRect.right;
          if (leftOverflow > tolerance || rightOverflow > tolerance) {
            const scrollable = /auto|scroll/.test(style.overflowX);
            const hasEllipsis =
              style.textOverflow === "ellipsis" ||
              (fragment.element !== ancestor && getStyle(fragment.element).textOverflow === "ellipsis");
            if (!scrollable && !hasEllipsis) {
              recordIssue(
                "hardClip",
                `「${fragment.text}」被 ${describeElement(ancestor).slice(0, 60)} 裁掉 左${round2(Math.max(0, leftOverflow))} 右${round2(Math.max(0, rightOverflow))}`,
                `clip|${fragment.element.className}|${ancestor.className}`,
              );
            }
            break;
          }
          if (style.textOverflow === "ellipsis") break;
        }
        ancestor = ancestor.parentElement;
      }
    }

    // 3) 文档前序区间索引，使子树片段查询保持 O(log n)。
    const order = new Map<Element, [number, number]>();
    let seq = 0;
    const stack: Array<[Element, boolean]> = [[root, false]];
    while (stack.length > 0) {
      const [element, done] = stack.pop()!;
      if (done) {
        order.get(element)![1] = seq;
        continue;
      }
      order.set(element, [seq++, 0]);
      stack.push([element, true]);
      for (let idx = element.children.length - 1; idx >= 0; idx -= 1) {
        stack.push([element.children[idx], false]);
      }
    }

    const orderedFragments = fragments
      .map((fragment) => [order.get(fragment.element)?.[0] ?? -1, fragment] as const)
      .sort((a, b) => a[0] - b[0]);

    const getFragmentsInSubtree = (element: Element): TextFragment[] => {
      const bounds = order.get(element);
      if (!bounds) return [];
      let lo = 0;
      let hi = orderedFragments.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (orderedFragments[mid][0] < bounds[0]) lo = mid + 1;
        else hi = mid;
      }
      const matched: TextFragment[] = [];
      for (; lo < orderedFragments.length && orderedFragments[lo][0] < bounds[1]; lo += 1) {
        matched.push(orderedFragments[lo][1]);
      }
      return matched;
    };

    // 4) 逐元素检查盒子像素网格、横向滚动、进度条裁切、自身裁切及行容器对齐。
    const isProgressBar = (element: Element, rect: DOMRect, style: CSSStyleDeclaration): boolean => {
      if (element.matches('[role="progressbar"]')) return true;
      if (element.tagName.toLowerCase() !== "div") return false;
      if (rect.height < 2 || rect.height > 8 || rect.width < 20) return false;
      if (style.overflowX !== "hidden" || style.overflowY !== "hidden") return false;
      if (Number.parseFloat(style.borderTopLeftRadius) < rect.height / 2 - 0.5) return false;
      if (style.backgroundColor === "rgba(0, 0, 0, 0)" || style.backgroundColor === "transparent") return false;
      return element.querySelector(":scope > div") !== null;
    };

    for (const element of allElements) {
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1 || !isVisible(element)) {
        continue;
      }
      const style = getStyle(element);
      const tag = element.tagName.toLowerCase();
      const insideSvg = element instanceof SVGElement && element.ownerSVGElement !== null;
      if (!insideSvg && !element.closest(".sn-nf") && isProgressBar(element, rect, style)) {
        let visTop = rect.top;
        let visBottom = rect.bottom;
        let clipAncestor: Element | null = null;
        let ancestor = element.parentElement;
        while (ancestor && ancestor !== document.body) {
          const ancestorStyle = getStyle(ancestor);
          // 遇到纵向滚动容器说明该进度条位于可滚动视口内，而非被非滚动容器硬裁切。
          if (ancestorStyle.overflowY === "auto" || ancestorStyle.overflowY === "scroll") break;
          if (ancestorStyle.overflowY === "hidden" || ancestorStyle.overflowY === "clip" || ancestorStyle.clipPath !== "none") {
            const ancestorRect = ancestor.getBoundingClientRect();
            const nextTop = Math.max(visTop, ancestorRect.top);
            const nextBottom = Math.min(visBottom, ancestorRect.bottom);
            if (nextBottom - nextTop < visBottom - visTop - 0.1) {
              visTop = nextTop;
              visBottom = nextBottom;
              clipAncestor = ancestor;
            }
          }
          ancestor = ancestor.parentElement;
        }
        const visibleHeight = Math.max(0, visBottom - visTop);
        if (clipAncestor && rect.height - visibleHeight > 1) {
          recordIssue(
            "vClip",
            `进度条被 ${describeElement(clipAncestor).slice(0, 60)} 垂直裁掉 可见${round2(visibleHeight)}/${round2(rect.height)}`,
            `barclip|${element.className}|${clipAncestor.className}`,
          );
        }
        const cell = element.closest("td[data-col]");
        const table = cell?.closest("table");
        const colId = cell?.getAttribute("data-col");
        if (cell && table && colId && isRectShown(rect, getClipBounds(element.parentElement), 0.05)) {
          let tableMap = progressBarsByCol.get(table);
          if (!tableMap) {
            tableMap = new Map();
            progressBarsByCol.set(table, tableMap);
          }
          let colMap = tableMap.get(colId);
          if (!colMap) {
            colMap = new Map();
            tableMap.set(colId, colMap);
          }
          let bars = colMap.get(cell);
          if (!bars) {
            bars = [];
            colMap.set(cell, bars);
          }
          bars.push({ left: rect.left, right: rect.right });
        }
      }
      if (!isRectShown(rect, getClipBounds(element.parentElement), 0.05)) {
        continue;
      }
      if (insideSvg || element.closest(".sn-nf")) continue;

      if (tag === "svg" || tag === "img" || tag === "canvas" || element.matches(CTRL_SELECTOR) || isBoxyElement(element)) {
        counts.boxes += 1;
        if (
          (isFractional(rect.top) || isFractional(rect.height)) &&
          !element.closest(".sn-ea-svg") &&
          element.getAnimations().length === 0
        ) {
          recordIssue("fracBox", `${describeElement(element)} top=${round2(rect.top)} h=${round2(rect.height)}`);
        }
      }

      if (
        element.scrollWidth > element.clientWidth + 1 &&
        element.clientWidth > 40 &&
        /auto|scroll/.test(style.overflowX) &&
        element.closest("#main-content,[role=dialog]")
      ) {
        recordIssue("hscroll", `${describeElement(element)} ${element.clientWidth}<${element.scrollWidth}`);
      }

      const ownFragments = fragmentsByElement.get(element);
      if (ownFragments) {
        if (
          style.overflowX !== "visible" &&
          element.scrollWidth > element.clientWidth + 1 &&
          style.display !== "inline" &&
          style.textOverflow !== "ellipsis"
        ) {
          recordIssue("hardClip", `${describeElement(element)} ${element.clientWidth}<${element.scrollWidth}`);
        }
        if (
          style.overflowY === "hidden" &&
          element.scrollHeight > element.clientHeight + 1 &&
          style.webkitLineClamp === "none"
        ) {
          recordIssue("vClip", `${describeElement(element)} ${element.clientHeight}<${element.scrollHeight}`);
        }
      }

      const isRow =
        tag === "tr" ||
        element.getAttribute("role") === "row" ||
        ((style.display === "flex" || style.display === "inline-flex") && style.flexDirection.startsWith("row"));
      const isInlineRow =
        !isRow &&
        style.display.includes("block") &&
        [...element.childNodes].filter((child) =>
          child.nodeType === Node.TEXT_NODE
            ? Boolean(child.textContent?.trim())
            : child instanceof Element && getStyle(child).display.startsWith("inline"),
        ).length > 1;
      if (!isRow && !isInlineRow) continue;

      const kids = isInlineRow ? [element] : [...element.children];
      const items: RowTextItem[] = [];
      for (const kid of kids) {
        const subFragments = getFragmentsInSubtree(kid).filter((fragment) => fragment.size > 0);
        if (subFragments.length === 0) continue;
        if (isInlineRow) {
          const inlineOwn = subFragments.filter((fragment) => {
            let parent: Element | null = fragment.element;
            while (parent && parent !== element) {
              if (!getStyle(parent).display.startsWith("inline")) return false;
              parent = parent.parentElement;
            }
            return true;
          });
          if (inlineOwn.length > 1) {
            for (const fragment of inlineOwn) {
              items.push({ ...fragment, kid, lineCount: 1, lineIndex: 0 });
            }
          }
          continue;
        }
        if (subFragments.some((fragment) => fragment.lines > 1)) continue;
        const sorted = [...subFragments].sort((a, b) => a.top - b.top);
        const lines: Array<{ top: number; bottom: number; fragments: TextFragment[] }> = [];
        for (const fragment of sorted) {
          const matchedLine = lines.find(
            (line) =>
              Math.min(line.bottom, fragment.bottom) - Math.max(line.top, fragment.top) >
              Math.min(line.bottom - line.top, fragment.bottom - fragment.top) * 0.4,
          );
          if (matchedLine) matchedLine.fragments.push(fragment);
          else lines.push({ top: fragment.top, bottom: fragment.bottom, fragments: [fragment] });
        }
        if (lines.length > 2) continue;
        lines.forEach((line, lineIndex) => {
          for (const fragment of line.fragments) {
            items.push({ ...fragment, kid, lineCount: lines.length, lineIndex });
          }
        });
      }

      if (items.length > 60) items.length = 60;
      for (let i = 0; i < items.length; i += 1) {
        for (let j = i + 1; j < items.length; j += 1) {
          const a = items[i];
          const b = items[j];
          if (!isInlineRow && (a.kid === b.kid || a.lineCount !== b.lineCount || a.lineIndex !== b.lineIndex)) {
            continue;
          }
          const verticalOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (verticalOverlap < Math.min(a.bottom - a.top, b.bottom - b.top) * 0.5) continue;
          const baselineDelta = Math.abs(a.baseline - b.baseline);
          const sameSize = Math.abs(a.size - b.size) < 0.3;
          if (sameSize && baselineDelta >= 0.75) {
            recordIssue(
              "baseSame",
              `Δ${round2(baselineDelta)} 「${a.text}」${a.size}${a.isNumberFlow ? "nf" : ""} ↔ 「${b.text}」${b.size}${b.isNumberFlow ? "nf" : ""} @${describeElement(element).slice(0, 70)}`,
              `${a.isNumberFlow ? "n" : ""}${a.element.className}|${b.element.className}|${round2(baselineDelta)}`,
            );
          }
          const horizontalOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          if (horizontalOverlap > 2) {
            recordIssue("overlap", `${round2(horizontalOverlap)}px 「${a.text}」↔「${b.text}」`, `${a.text}|${b.text}`);
          }
        }
      }

      if (!isRow || tag === "tr") continue;

      const isStackFree = (control: Element): boolean => {
        let parent = control.parentElement;
        while (parent && parent !== element) {
          const parentStyle = getStyle(parent);
          if (parentStyle.display.includes("flex") && parentStyle.flexDirection === "column") return false;
          if (parentStyle.display === "grid") return false;
          parent = parent.parentElement;
        }
        return true;
      };

      const controls = [...element.querySelectorAll(CTRL_SELECTOR)].filter((control) => {
        const controlRect = control.getBoundingClientRect();
        if (controlRect.height < 16 || controlRect.height > 56) return false;
        if (!isVisible(control) || control.parentElement?.closest(CTRL_SELECTOR)) return false;
        if (!isStackFree(control) || !isRectShown(controlRect, getClipBounds(control.parentElement))) return false;
        return isBoxyElement(control) || control.matches(".sn-input,input,select,.sn-seg,[role=tablist]");
      });

      if (controls.length > 1) {
        const rects = controls.map((control) => control.getBoundingClientRect());
        const firstCenterY = rects[0].top + rects[0].height / 2;
        for (let i = 1; i < rects.length; i += 1) {
          const heightDelta = Math.abs(rects[i].height - rects[0].height);
          const centerDelta = Math.abs(rects[i].top + rects[i].height / 2 - firstCenterY);
          if (centerDelta < 14 && heightDelta > 0.5 && heightDelta < 16) {
            recordIssue(
              "ctrlHeights",
              `${round2(rects[0].height)}↔${round2(rects[i].height)} ${describeElement(controls[0]).slice(0, 60)} ↔ ${describeElement(controls[i]).slice(0, 60)}`,
              `${controls[0].className}|${controls[i].className}`,
            );
          }
          if (centerDelta > 0.6 && centerDelta < 14) {
            recordIssue(
              "ctrlCenter",
              `Δ${round2(centerDelta)} ${describeElement(controls[0]).slice(0, 60)} ↔ ${describeElement(controls[i]).slice(0, 60)}`,
              `c|${controls[0].className}|${controls[i].className}`,
            );
          }
        }
      }
    }

    // 5) 检查表格同一列内进度条的左缘与右缘对齐（容差 1px；双列并排时按槽位分别对齐）。
    for (const tableMap of progressBarsByCol.values()) {
      for (const [colId, colMap] of tableMap.entries()) {
        const slotEntries = new Map<number, Array<{ left: number; right: number; cell: Element }>>();
        for (const [cell, rawBars] of colMap.entries()) {
          const sorted = [...rawBars].sort((a, b) => a.left - b.left);
          const distinctLefts: number[] = [];
          for (const bar of sorted) {
            let slot = distinctLefts.findIndex((left) => Math.abs(left - bar.left) <= 20);
            if (slot === -1) {
              slot = distinctLefts.length;
              distinctLefts.push(bar.left);
            }
            const list = slotEntries.get(slot) ?? [];
            list.push({ left: bar.left, right: bar.right, cell });
            slotEntries.set(slot, list);
          }
        }
        for (const [slot, entries] of slotEntries.entries()) {
          if (entries.length < 2) continue;
          const ref = entries[0];
          for (let i = 1; i < entries.length; i += 1) {
            const cur = entries[i];
            if (cur.cell === ref.cell) continue;
            const dLeft = Math.abs(cur.left - ref.left);
            const dRight = Math.abs(cur.right - ref.right);
            if (dLeft > 1 || dRight > 1) {
              recordIssue(
                "barAlign",
                `列 ${colId}[${slot}] 进度条未对齐 left=${round2(ref.left)}↔${round2(cur.left)} right=${round2(ref.right)}↔${round2(cur.right)}`,
                `baralign|${colId}|${slot}|${Math.round(cur.left)}|${Math.round(cur.right)}`,
              );
            }
          }
        }
      }
    }

    return { counts, samples };
  });
}

export function formatPixelGridFailures(
  report: PixelGridReport,
  metrics: readonly PixelGridMetric[],
  label: string,
): string {
  const lines: string[] = [`像素网格守卫未通过（${label}）：`];
  for (const metric of metrics) {
    const count = report.counts[metric];
    if (count === 0) continue;
    lines.push(`- ${metric}=${count}`);
    for (const sample of report.samples[metric].slice(0, 10)) {
      lines.push(`  · ${sample}`);
    }
  }
  return lines.join("\n");
}

export async function assertPixelGrid(
  page: Page,
  metrics: readonly PixelGridMetric[],
  label: string,
): Promise<PixelGridReport> {
  await waitForPixelGridSettle(page);
  const report = await measurePixelGrid(page);
  const violations = Object.fromEntries(metrics.map((metric) => [metric, report.counts[metric]]));
  const expected = Object.fromEntries(metrics.map((metric) => [metric, 0]));
  expect(violations, formatPixelGridFailures(report, metrics, label)).toEqual(expected);
  return report;
}
