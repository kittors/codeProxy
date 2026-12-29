import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { ThemeProvider } from "@code-proxy/ui";
import type { RequestLogsRow } from "@features/request-log-viewer";
import { encodeBarcode } from "../Barcode";
import { RequestReceipt } from "../RequestReceipt";

/** 照条码规范把黑条和空白读回数字，确认扫得出来，不是画个样子。 */
function scan({ bars, width }: { bars: [number, number][]; width: number }): string {
  const sizes: number[] = [];
  bars.forEach(([x, size], index) => {
    sizes.push(size);
    const next = bars[index + 1];
    if (next) sizes.push(next[0] - x - size);
  });
  expect(bars.at(-1)![0] + bars.at(-1)![1]).toBe(width);
  expect(sizes.slice(0, 4)).toEqual([1, 1, 1, 1]);
  expect(sizes.slice(-3)).toEqual([3, 1, 1]);
  const weights = [1, 2, 4, 7, 0];
  const body = sizes.slice(4, -3).map((size) => (size > 1 ? 1 : 0));
  let text = "";
  for (let i = 0; i < body.length; i += 10) {
    for (const offset of [0, 1]) {
      const sum = weights.reduce((total, weight, j) => total + weight * body[i + offset + j * 2], 0);
      text += sum === 11 ? 0 : sum;
    }
  }
  return text;
}

const base: RequestLogsRow = {
  id: "1002609713",
  timestamp: "2026-12-28T09:12:07+08:00",
  timestampMs: Date.parse("2026-12-28T09:12:07+08:00"),
  apiKey: "",
  apiKeyId: "key-1",
  apiKeyName: "Primary",
  apiKeyOwnName: "Primary",
  endUserDisplayName: "",
  isSystemCall: false,
  channelName: "",
  maskedApiKey: "sk-test****",
  model: "grok-4.7-build-fast",
  upstreamModel: "",
  upstreamResponseModel: "",
  upstreamModelMismatch: false,
  visionFallbackModel: "",
  failed: false,
  guardKind: "",
  streaming: true,
  latencyText: "38s",
  firstTokenText: "8.35s",
  inputTokens: 103_103,
  cachedTokens: 1_152,
  cacheUse: { kind: "legacy", cachedTokens: 1_152 },
  outputTokens: 6_420,
  totalTokens: 109_523,
  promptTokens: null,
  cost: 0.242998,
  hasContent: false,
  clientName: "",
  clientVersion: "",
  userAgent: "",
};
const row = (patch: Partial<RequestLogsRow> = {}): RequestLogsRow => ({ ...base, ...patch });

describe("RequestReceipt", () => {
  test("the barcode scans back to the request number", () => {
    expect(scan(encodeBarcode("1002609713"))).toBe("1002609713");
    expect(scan(encodeBarcode("9100422"))).toBe("09100422");
  });

  test("an id that is not a number still gets a barcode", () => {
    expect(encodeBarcode("req_a1b2").bars.length).toBeGreaterThan(10);
  });

  test("only a failed request is stamped", () => {
    const view = render(
      <ThemeProvider>
        <RequestReceipt row={row()} />
      </ThemeProvider>,
    );
    expect(screen.getByText("$0.242998")).toBeInTheDocument();
    expect(view.container.querySelector(".dk-stamp")).toBeNull();
    view.rerender(
      <ThemeProvider>
        <RequestReceipt row={row({ failed: true })} />
      </ThemeProvider>,
    );
    expect(view.container.querySelector(".dk-stamp")).not.toBeNull();
  });

  test("without costs to show, the receipt totals the tokens", () => {
    const view = render(
      <ThemeProvider>
        <RequestReceipt row={row({ failed: true, cost: 0 })} costs={false} />
      </ThemeProvider>,
    );
    expect(view.container.querySelector(".dk-receipt-total")).toHaveTextContent("109,523");
    expect(screen.getAllByText("109,523")).toHaveLength(1);
    expect(view.container.querySelector(".dk-stamp")).not.toBeNull();
    expect(view.container).not.toHaveTextContent("$");
  });

  test("without a canvas the printed state shows straight away", () => {
    const view = render(
      <ThemeProvider>
        <RequestReceipt row={row()} />
      </ThemeProvider>,
    );
    const slot = view.container.querySelector(".dk-receipt-slot")!;
    expect(slot).not.toHaveAttribute("data-printing");
    expect(slot).not.toHaveAttribute("data-live");
    expect(slot.querySelector("button")).toBeNull();
  });
});
