import { useRef } from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { QuotaChip, useDeckInView } from "../QuotaChip";
import type { QuotaReading } from "../quotaReadings";

const reading: QuotaReading = {
  period: "day",
  unit: "usd",
  limit: 20,
  used: 5,
  remaining: 15,
  left: 0.75,
} as QuotaReading;

let report: (inView: boolean) => void = () => {};

class Observer {
  constructor(callback: IntersectionObserverCallback) {
    report = (inView) =>
      callback(
        [{ isIntersecting: inView } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
  }
  observe() {}
  disconnect() {}
}

let pageRenders = 0;

function Page({ deck }: { deck: boolean }) {
  pageRenders += 1;
  const ref = useRef<HTMLDivElement>(null);
  useDeckInView(ref, deck);
  return (
    <>
      <QuotaChip readings={[reading]} onClick={() => {}} />
      {deck ? <div ref={ref} /> : null}
    </>
  );
}

const shown = () => screen.getByTestId("portal-quota-chip").hasAttribute("data-visible");

describe("QuotaChip", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.stubGlobal("IntersectionObserver", Observer);
    pageRenders = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("shows only while the tank is off screen, without re-rendering the page that scrolls", () => {
    render(<Page deck />);
    expect(shown()).toBe(false);
    act(() => report(false));
    expect(shown()).toBe(true);
    act(() => report(true));
    expect(shown()).toBe(false);
    expect(pageRenders).toBe(1);
  });

  test("shows on a page without the tank, and hides once the tank arrives", () => {
    const { rerender } = render(<Page deck={false} />);
    expect(shown()).toBe(true);
    rerender(<Page deck />);
    expect(shown()).toBe(false);
  });
});
