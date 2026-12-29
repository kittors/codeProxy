import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { PortalDisplay } from "../../data/types";
import { QuotaTank } from "../QuotaTank";

const NOW = new Date(2026, 11, 30, 15).getTime();
const display = (over: Partial<PortalDisplay> = {}): PortalDisplay => ({
  "today-usage": true,
  "requests-left": true,
  balance: true,
  "request-costs": true,
  ...over,
});
const show = (shown?: PortalDisplay, today: number | null = 2.36, shared = false) => {
  render(
    <QuotaTank
      readings={[]}
      spend={{ today, recentDaily: null }}
      display={shown}
      shared={shared}
      service={null}
      loading={false}
      refreshing={false}
      onRefresh={vi.fn()}
      now={NOW}
    />,
  );
  return screen.getByTestId("portal-quota");
};

describe("QuotaTank without a quota to show", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  test("no limit at all is said as such, on an older backend too", () => {
    for (const shown of [display(), undefined]) {
      const tank = show(shown);
      expect(tank).toHaveTextContent("没有设置额度上限");
      expect(tank).toHaveTextContent("今天已用");
      document.body.innerHTML = "";
    }
  });

  test("a key drawing on its account's quota is not called unlimited", () => {
    const tank = show(display(), 2.36, true);
    expect(tank).toHaveTextContent("和账号里的其他 Key 共用额度");
    expect(tank).not.toHaveTextContent("没有设置额度上限");
  });

  test("a withheld quota is not called unlimited", () => {
    const tank = show(display({ balance: false }));
    expect(tank).toHaveTextContent("额度没有公开");
    expect(tank).toHaveTextContent("今天已用");
    expect(tank).not.toHaveTextContent("没有设置额度上限");
  });

  test("with today withheld as well there is no number", () => {
    const tank = show(display({ balance: false, "requests-left": false, "today-usage": false }), null);
    expect(tank).toHaveTextContent("额度没有公开");
    expect(tank).not.toHaveTextContent("$");
  });
});
