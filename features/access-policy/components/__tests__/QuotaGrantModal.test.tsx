import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  emptyQuotaMatrix,
  quotaGrantsApi,
  type QuotaGrantStanding,
  type QuotaMetric,
  type QuotaWindow,
} from "@code-proxy/api-client";
import { ToastProvider } from "@code-proxy/ui";
import i18n from "@code-proxy/i18n";
import { grantOutlook, urgentMetric } from "../../model/quotaGrant";
import { QuotaGrantModal, type QuotaGrantTarget } from "../QuotaGrantModal";

type Cells = Partial<Record<`${QuotaMetric}.${QuotaWindow}`, [limit: number, used: number]>>;

const standing = (cells: Cells) => {
  const out = { limits: emptyQuotaMatrix(), used: emptyQuotaMatrix() };
  for (const [cell, [limit, used]] of Object.entries(cells) as [string, [number, number]][]) {
    const [metric, window] = cell.split(".") as [QuotaMetric, QuotaWindow];
    out.limits[metric][window] = limit;
    out.used[metric][window] = used;
  }
  return out;
};
const alice = (cells: Cells) => ({ id: "u1", name: "Alice", ...standing(cells) });

describe("what a grant leads to", () => {
  test("adds to the limit, or to what is used where there was none", () => {
    const user = standing({ "cost.lifetime": [100, 130], "tokens.lifetime": [0, 5000] });
    expect(grantOutlook(user, "cost", 50)).toEqual({
      target: "self",
      withAccount: false,
      before: { limit: 100, used: 130, left: -30 },
      after: { limit: 150, used: 130, left: 20 },
    });
    expect(grantOutlook(user, "tokens", 1000).before.left).toBeNull();
    expect(grantOutlook(user, "tokens", 1000).after).toEqual({ limit: 6000, used: 5000, left: 1000 });
  });

  test("a key without a limit of its own draws on the account, so that one gets it", () => {
    const key = { ...standing({ "cost.lifetime": [0, 40] }), account: alice({ "cost.lifetime": [100, 95] }) };
    expect(grantOutlook(key, "cost", 20)).toMatchObject({ target: "account", withAccount: false, after: { limit: 120, left: 25 } });
  });

  test("a key with one gets it together with the account, and the smaller remainder counts", () => {
    const key = { ...standing({ "cost.lifetime": [60, 50] }), account: alice({ "cost.lifetime": [100, 95] }) };
    expect(grantOutlook(key, "cost", 20)).toMatchObject({ target: "self", withAccount: true, before: { left: 5 }, after: { left: 25 } });
    const free = { ...standing({ "cost.lifetime": [60, 50] }), account: alice({}) };
    expect(grantOutlook(free, "cost", 20)).toMatchObject({ target: "self", withAccount: false, after: { left: 30 } });
  });

  test("the kind that runs out first is shown first", () => {
    expect(urgentMetric(standing({ "cost.lifetime": [100, 10], "requests.lifetime": [100, 90] }))).toBe("requests");
    expect(urgentMetric(standing({ "tokens.day": [100, 100] }))).toBe("cost");
  });
});

describe("QuotaGrantModal", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  const open = async (from: QuotaGrantStanding, target: QuotaGrantTarget, onReset?: () => void) => {
    vi.spyOn(quotaGrantsApi, "get").mockResolvedValue(from);
    const add = vi.spyOn(quotaGrantsApi, "add").mockResolvedValue(from);
    const onGranted = vi.fn();
    const onClose = vi.fn();
    render(
      <ToastProvider>
        <QuotaGrantModal target={target} onClose={onClose} onGranted={onGranted} onReset={onReset} />
      </ToastProvider>,
    );
    const dialog = await screen.findByRole("dialog", { name: `Add quota for "${target.name}"` });
    await waitFor(() => expect(within(dialog).queryByText("Left now")).toBeInTheDocument());
    return { dialog, add, onGranted, onClose };
  };

  test("says how much, does it at once, and tells what is left", async () => {
    const { dialog, add, onGranted, onClose } = await open(
      standing({ "cost.lifetime": [1000, 995.12] }),
      { kind: "account", id: "u1", name: "Alice" },
    );
    expect(await within(dialog).findByText("$4.88")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Add quota" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("button", { name: "$50" }));
    expect(within(dialog).getByRole("textbox", { name: "How much to add" })).toHaveValue("50");
    expect(within(dialog).getByText("$1,050 in total")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Add $50" }));
    expect(add).toHaveBeenCalledWith({ kind: "account", id: "u1" }, { cost: 50 });
    expect(await screen.findByText('Added $50 for "Alice", $54.88 left to use')).toBeInTheDocument();
    expect(onGranted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("a key that uses the account's quota has it added to the account", async () => {
    const { dialog, add } = await open(
      { ...standing({ "cost.lifetime": [0, 40] }), account: alice({ "cost.lifetime": [100, 95] }) },
      { kind: "key", id: "k1", name: "Laptop" },
    );
    expect(await within(dialog).findByText(/draws on the user "Alice"/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "How much to add" }), "20{Enter}");
    expect(add).toHaveBeenCalledWith({ kind: "account", id: "u1" }, { cost: 20 });
  });

  test("today's quota being used up needs a reset, not more in total", async () => {
    const onReset = vi.fn();
    const { dialog } = await open(
      standing({ "cost.day": [30, 30] }),
      { kind: "account", id: "u1", name: "Alice" },
      onReset,
    );
    expect(await within(dialog).findByText(/The daily quota is used up \(\$30 \/ \$30\)/)).toBeInTheDocument();
    expect(within(dialog).getByText(/There is no total limit now/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Reset it" }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  test("a failure keeps the dialog and what was typed", async () => {
    const { dialog, add, onClose } = await open(standing({ "requests.lifetime": [100, 90] }), { kind: "key", id: "k1", name: "Laptop" });
    add.mockRejectedValue(new Error("no connection"));
    await userEvent.type(await within(dialog).findByRole("textbox", { name: "How much to add" }), "1K");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add 1,000" }));
    expect(await within(dialog).findByText("no connection")).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: "How much to add" })).toHaveValue("1K");
    expect(onClose).not.toHaveBeenCalled();
  });
});
