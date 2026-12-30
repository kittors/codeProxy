import { useState, type ReactElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import type { Pricing } from "@code-proxy/api-client";
import { forgetBillingClock, rememberBillingClock } from "@code-proxy/api-client";
import {
  draftToPricing,
  foldPricing,
  parseRate,
  pricingToDraft,
  samePricing,
  validatePricingDraft,
  type PricingDraft,
} from "../../model/pricingDraft";
import { PricingEditor, type PricingBase } from "../PricingEditor";
import { emptyMatrixDraft } from "../../model/policyDraft";
import { NavLimitsValue, NavRateValue } from "../NavValues";
import { RateTag } from "../RateTag";

const draft = (pricing: Pricing) => pricingToDraft(pricing);

describe("reading a rate", () => {
  test.each([
    ["0.6", 0.6],
    [" 1 ", 1],
    [".5", 0.5],
    ["0,6", 0.6],
    ["60%", 0.6],
    ["0", 0],
    ["1000", 1000],
    ["0.1234", 0.1234],
    ["0.12345", null],
    ["1000.1", null],
    ["-1", null],
    ["", null],
    ["1.2.3", null],
    ["abc", null],
  ])("%s is %s", (raw, expected) => {
    expect(parseRate(raw)).toBe(expected);
  });
});

describe("the pricing draft", () => {
  const pricing: Pricing = {
    rate: 0.6,
    "model-rates": [{ id: "c", models: ["claude-*"], rate: 2 }],
  };

  test("goes to the form and back unchanged; an empty one stays empty", () => {
    expect(draftToPricing(draft(pricing))).toEqual(pricing);
    expect(draftToPricing(draft({}))).toEqual({});
    expect(draftToPricing(draft({ rate: 0 }))).toEqual({ rate: 0 });
  });

  test("is the same whatever id an entry carries", () => {
    const other = { ...pricing, "model-rates": [{ id: "", models: ["claude-*"], rate: 2 }] };
    expect(samePricing(pricing, other)).toBe(true);
    expect(samePricing(pricing, { rate: 0.6 })).toBe(false);
    expect(samePricing(undefined, {})).toBe(true);
    expect(samePricing({ rate: 1 }, {})).toBe(false);
  });

  test("leaving a template takes its rates along, without ids that belong to it", () => {
    const own = draft({ "model-rates": [{ id: "mine", models: ["gpt-5"], rate: 0.2 }] });
    expect(draftToPricing(foldPricing(own, pricing))).toEqual({
      rate: 0.6,
      "model-rates": [
        { id: "mine", models: ["gpt-5"], rate: 0.2 },
        { id: "", models: ["claude-*"], rate: 2 },
      ],
    });
  });

  test("says what is wrong, entry by entry", () => {
    const bad: PricingDraft = {
      rate: "abc",
      windows: [],
      rates: [
        { key: "none", id: "", models: [], rate: "1", windows: [] },
        { key: "star", id: "", models: ["*"], rate: "1", windows: [] },
        { key: "one", id: "", models: ["GPT-5"], rate: "-1", windows: [] },
        { key: "two", id: "", models: ["gpt-5"], rate: "1", windows: [] },
      ],
    };
    const keys = Object.entries(validatePricingDraft(bad)).map(([path, issue]) => [path, issue.key]);
    expect(Object.fromEntries(keys)).toEqual({
      "pricing.rate": "billing_rate.issue_rate",
      "pricing.none.models": "billing_rate.issue_models_required",
      "pricing.star.models": "billing_rate.issue_star_only",
      "pricing.one.rate": "billing_rate.issue_rate",
      "pricing.two.models": "billing_rate.issue_repeated",
    });
    expect(validatePricingDraft(draft(pricing))).toEqual({});
  });
});

describe("PricingEditor", () => {
  afterEach(forgetBillingClock);
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });
  const onChange = vi.fn();
  function Harness({ initial = {}, base }: { initial?: Pricing; base?: PricingBase }) {
    const [value, setValue] = useState(() => draft(initial));
    return (
      <PricingEditor
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(draftToPricing(next));
        }}
        base={base}
        catalog={[{ value: "gpt-6.3-astra" }, { value: "claude-opus-4-5" }]}
        idPrefix="t"
      />
    );
  }

  test("shows what one dollar of real cost takes off the quota", async () => {
    render(<Harness />);
    const rate = screen.getByRole("textbox", { name: "Rate for all models" });
    expect(rate).toHaveAttribute("placeholder", "1");
    expect(screen.getByText(/the real cost is charged/)).toBeInTheDocument();
    await userEvent.type(rate, "0.6");
    expect(screen.getByText("$0.6")).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith({ rate: 0.6 });
  });

  test("left empty it follows what is above, whose own model rates are listed", async () => {
    render(
      <Harness
        base={{
          label: "this user",
          pricing: { rate: 0.8, "model-rates": [{ id: "c", models: ["claude-*"], rate: 2 }] },
        }}
      />,
    );
    const rate = screen.getByRole("textbox", { name: "Rate for all models" });
    expect(rate).toHaveAttribute("placeholder", "0.8");
    expect(screen.getByText("Leave empty to follow this user: 0.8x.")).toBeInTheDocument();
    expect(screen.getByText(/These come from this user/)).toBeInTheDocument();
    // 自己设了所有模型的倍率，上一层的就都用不到了。
    await userEvent.type(rate, "1");
    expect(screen.queryByText(/These come from this user/)).toBeNull();
  });

  test("a model gets a rate of its own, and can lose it again", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ rate: 0.6 }} />);
    await user.click(screen.getByRole("button", { name: "Add" }));
    const row = screen.getByRole("listitem", { name: "Rate 1" });
    await user.type(within(row).getByRole("combobox", { name: "Models of rate 1" }), "gpt-6.3-astra{Enter}");
    await user.type(within(row).getByRole("textbox", { name: "Value of rate 1" }), "0.3");
    expect(onChange).toHaveBeenLastCalledWith({
      rate: 0.6,
      "model-rates": [{ id: "", models: ["gpt-6.3-astra"], rate: 0.3 }],
    });
    await user.click(within(row).getByRole("button", { name: "Remove rate 1" }));
    expect(onChange).toHaveBeenLastCalledWith({ rate: 0.6 });
  });

  test("a rate can depend on the hour, and a whole kind of model can have one", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness />);
    // 旧后端会静默丢掉时段和一整类模型，所以都不给。
    expect(screen.queryByRole("button", { name: "Rates by time for all models" })).toBeNull();
    unmount();

    rememberBillingClock({ "rate-schedules": true, "rate-utc-offset-minutes": 480 });
    render(<Harness base={{ label: "this user", pricing: { rate: 0.8 } }} />);
    await user.click(screen.getByRole("button", { name: "Rates by time for all models" }));
    // 平时的倍率没填，先写上正在用的那个：分时段要有它。
    expect(screen.getByRole("textbox", { name: "Rate for all models" })).toHaveValue("0.8");
    const first = screen.getByRole("listitem", { name: "Time 1" });
    await user.type(within(first).getByRole("textbox", { name: "Rate of time 1" }), "1.2");
    await user.click(within(first).getByRole("combobox", { name: "Days of time 1" }));
    await user.click(await screen.findByRole("option", { name: "Weekdays" }));
    expect(onChange).toHaveBeenLastCalledWith({
      rate: 0.8,
      schedule: [{ days: [1, 2, 3, 4, 5], from: "09:00", to: "18:00", rate: 1.2 }],
    });
    expect(screen.getByRole("figure", { name: /The rate at every hour of the week/ })).toBeInTheDocument();
    expect(screen.getByText(/\(UTC\+8\)/)).toBeInTheDocument();
    await user.click(within(first).getByRole("button", { name: "Remove time 1" }));

    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.click(screen.getByRole("combobox", { name: "Models of rate 1" }));
    // 只列目录里有的那几家。
    expect(screen.queryByRole("option", { name: "All Gemini models" })).toBeNull();
    await user.click(screen.getByRole("option", { name: "All Claude models" }));
    await user.type(screen.getByRole("textbox", { name: "Value of rate 1" }), "2");
    expect(onChange).toHaveBeenLastCalledWith({
      rate: 0.8,
      "model-rates": [{ id: "", models: ["series:claude"], rate: 2 }],
    });
  });
});

test("the tag is only there when something is not at cost, or it is somebody's own", async () => {
  await i18n.changeLanguage("en");
  const { rerender, container } = render(<RateTag pricing={{ rate: 1 }} />);
  expect(container).toBeEmptyDOMElement();
  rerender(<RateTag pricing={{ rate: 1 }} explicit />);
  expect(screen.getByText("1x")).toBeInTheDocument();
  rerender(<RateTag pricing={{ rate: 0.6 }} />);
  expect(screen.getByText("0.6x")).toBeInTheDocument();
  rerender(<RateTag pricing={{ "model-rates": [{ id: "c", models: ["claude-*"], rate: 2 }] }} />);
  expect(screen.getByText("Per-model rates")).toBeInTheDocument();
  // 分时段的写此刻的，不是平时的。
  rerender(<RateTag pricing={{ rate: 1, schedule: [{ from: "00:00", to: "24:00", rate: 0.3 }] }} />);
  expect(screen.getByText("0.3x")).toBeInTheDocument();
});

describe("what the editor's sidebar says next to a section", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });
  const text = (node: ReactElement) => {
    const { container, unmount } = render(node);
    const said = container.textContent;
    unmount();
    return said;
  };

  test("the first limit and how many more there are; nothing when there is none", () => {
    const limits = emptyMatrixDraft();
    expect(text(<NavLimitsValue limits={limits} />)).toBe("");
    limits.cost.day = "5";
    expect(text(<NavLimitsValue limits={limits} />)).toMatch(/\$5$/);
    limits.requests.month = "1K";
    expect(text(<NavLimitsValue limits={limits} />)).toMatch(/\$5 \+1$/);
  });

  test("a total counts what the template gives on top", () => {
    const limits = emptyMatrixDraft();
    expect(text(<NavLimitsValue limits={limits} granted={new Map([["cost.lifetime", 3]])} />)).toMatch(/\$3$/);
    limits.cost.lifetime = "10";
    expect(text(<NavLimitsValue limits={limits} granted={new Map([["cost.lifetime", 3]])} />)).toMatch(/\$13$/);
  });

  test("the rate that applies: one's own, else the one above; at cost it says nothing", () => {
    expect(text(<NavRateValue pricing={draft({})} />)).toBe("");
    expect(text(<NavRateValue pricing={draft({})} base={{ rate: 0.6 }} />)).toBe("0.6x");
    expect(text(<NavRateValue pricing={draft({ rate: 0.5 })} base={{ rate: 0.6 }} />)).toBe("0.5x");
    expect(text(<NavRateValue pricing={draft({ rate: 1 })} base={{ rate: 0.6 }} />)).toBe("1x");
  });
});
