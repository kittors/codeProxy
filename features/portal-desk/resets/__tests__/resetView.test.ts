import { describe, expect, test } from "vitest";
import type { QuotaResetEvent } from "@code-proxy/api-client";
import type { QuotaResets } from "../../data/quotaResetsApi";
import { mergeResets, poolEcho, RESET_DAYS, resetDays, resetHeadline } from "../resetView";

const now = new Date(2026, 11, 27, 21, 0).getTime();
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const event = (id: string, date: string, kind: "direct" | "card" = "direct"): QuotaResetEvent => ({
  id,
  kind,
  confirmed: "official",
  date,
  title: { zh: "", en: "" },
  detail: { zh: "", en: "" },
});
const resets = (
  pool: NonNullable<QuotaResets["pool"]>["resets"],
  events: QuotaResetEvent[],
): QuotaResets => ({
  enabled: true,
  pool: { resets: pool },
  news: { events, checked_at: at(27, 20), stale: false, source_url: "https://example.com" },
});

describe("quota reset view", () => {
  test("what the pool saw and the confirmation a day later are one reset", () => {
    const marks = mergeResets(
      resets(
        [
          { started_at: at(27, 6, 39), ended_at: at(27, 7, 20), share: 1 },
          { started_at: at(26, 6, 54), ended_at: at(26, 8, 23), share: 1 },
        ],
        [event("a", "2026-12-27"), event("b", "2026-12-20")],
      ),
    );
    // 27 日那条消息只配最近的一次到账，26 日那次只有账号池看到
    expect(marks.map((mark) => [mark.event?.id, Boolean(mark.pool)])).toEqual([
      ["a", true],
      [undefined, true],
      ["b", false],
    ]);
  });

  test("a reset card gives no quota back, so it is not the last reset", () => {
    const marks = mergeResets(
      resets([], [event("card", "2026-12-26", "card"), event("a", "2026-12-20")]),
    );
    const headline = resetHeadline(marks, now);
    expect(headline).toMatchObject({ kind: "done", days: 7, clockMs: undefined });
    expect(
      resetHeadline(mergeResets(resets([], [event("card", "2026-12-26", "card")])), now),
    ).toEqual({ kind: "none" });
  });

  test("a partly filled pool is still rolling out for a few hours, then it was only part of it", () => {
    const wave = (hour: number) =>
      mergeResets(
        resets([{ started_at: at(27, hour), ended_at: at(27, hour, 30), share: 0.4 }], []),
      );
    expect(resetHeadline(wave(20), now)).toMatchObject({ kind: "rolling", percent: 40 });
    const [late] = wave(9);
    expect(resetHeadline([late], now)).toMatchObject({ kind: "done", days: 0 });
    expect(poolEcho(late, true, now)).toEqual({ key: "part", percent: 40 });
  });

  test("news without a refill says the pool has not seen it, but only while that would be odd", () => {
    const [fresh] = mergeResets(resets([], [event("a", "2026-12-27")]));
    const [old] = mergeResets(resets([], [event("a", "2026-12-12")]));
    expect(poolEcho(fresh, true, now)).toEqual({ key: "waiting" });
    // 没有 Codex 账号的租户没有账号池可等
    expect(poolEcho(fresh, false, now)).toEqual({ key: null });
    expect(poolEcho(old, true, now)).toEqual({ key: null });
  });

  test("three weeks end today, and each mark lands on its own day", () => {
    const days = resetDays(
      mergeResets(
        resets([], [event("a", "2026-12-27"), event("b", "2026-12-07"), event("c", "2026-12-06")]),
      ),
      now,
    );
    expect(days).toHaveLength(RESET_DAYS);
    expect(days[RESET_DAYS - 1].marks.map((mark) => mark.id)).toEqual(["a"]);
    expect(days[0].marks.map((mark) => mark.id)).toEqual(["b"]);
    expect(days.flatMap((day) => day.marks)).toHaveLength(2);
  });
});
