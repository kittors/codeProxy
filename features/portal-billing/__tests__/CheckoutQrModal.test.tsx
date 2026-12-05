import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { BillingOrder } from "@code-proxy/api-client";
import { CheckoutQrModal } from "../CheckoutQrModal";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function makeOrder(orderNo: string, overrides: Partial<BillingOrder> = {}): BillingOrder {
  return {
    order_no: orderNo,
    status: "pending",
    pay_channel: "alipay",
    pay_url: "https://pay.example.com/qr",
    qr_code_url: "",
    amount_cents: 1000,
    target_label: "API Key",
    plan_name: "Pro",
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    ...overrides,
  } as BillingOrder;
}

describe("CheckoutQrModal safety and polling guards", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("ignores unsafe pay_url protocols", () => {
    render(
      <CheckoutQrModal
        order={makeOrder("ord-unsafe", { pay_url: "javascript:alert(1)" })}
        pollOrder={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });

  test("ignores stale poll response after switching to another order", async () => {
    vi.useFakeTimers();
    let resolveFirst!: (value: BillingOrder) => void;
    const pollOrder = vi.fn().mockImplementationOnce(
      () =>
        new Promise<BillingOrder>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const onPaid = vi.fn();

    const { rerender } = render(
      <CheckoutQrModal
        order={makeOrder("ord-1")}
        pollOrder={pollOrder}
        onPaid={onPaid}
        onClose={vi.fn()}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(pollOrder).toHaveBeenCalledWith("ord-1", true);

    rerender(
      <CheckoutQrModal
        order={makeOrder("ord-2")}
        pollOrder={pollOrder}
        onPaid={onPaid}
        onClose={vi.fn()}
      />,
    );

    await act(async () => {
      resolveFirst(makeOrder("ord-1", { status: "fulfilled" }));
      await Promise.resolve();
    });

    expect(onPaid).not.toHaveBeenCalled();
    // Switching orders while a previous poll was in flight must reset the check button to enabled.
    expect(screen.getByRole("button", { name: "billing.ive_paid_check" })).not.toBeDisabled();
  });
});
