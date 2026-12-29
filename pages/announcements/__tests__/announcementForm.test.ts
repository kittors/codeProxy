import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Announcement } from "@code-proxy/api-client";
import { runRules } from "@code-proxy/ui";
import {
  announcementRules,
  countChars,
  draftOf,
  formOf,
  toLocalInput,
  type AnnouncementForm,
} from "../announcementForm";

const now = new Date(2026, 11, 30, 12, 0);
const limits = { title: 5, body: 10, selected: 2 };
const recipients = {
  accounts: [
    { id: "u1", username: "alice" },
    { id: "u2", username: "bob" },
  ],
  keys: [{ id: "k1", name: "ci" }],
};
const form = (more: Partial<AnnouncementForm> = {}): AnnouncementForm => ({ ...formOf(), body: "Hi", ...more });
const existing = (more: Partial<Announcement> = {}): Announcement => ({
  id: "a-1",
  title: "Tonight",
  body: "Maintenance",
  level: "important",
  audience: "selected",
  account_ids: ["u1", "gone"],
  key_ids: ["k1"],
  starts_at: new Date(2026, 11, 31, 9, 30).toISOString(),
  ends_at: new Date(2026, 11, 31, 18, 0).toISOString(),
  revised_at: now.toISOString(),
  created_by: "admin",
  created_at: now.toISOString(),
  updated_by: "admin",
  updated_at: now.toISOString(),
  version: 3,
  status: "scheduled",
  ...more,
});
const issue = (values: AnnouncementForm, key: keyof AnnouncementForm, live = false) =>
  runRules(values[key] as never, announcementRules(values, recipients, limits, live)[key] as never)?.key;

describe("announcement form", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());

  test("an empty one goes to everyone, now, until taken down", () => {
    expect(draftOf(form({ body: "  Hi " }), recipients)).toEqual({
      title: "",
      body: "Hi",
      level: "normal",
      audience: "everyone",
      account_ids: [],
      key_ids: [],
      starts_at: null,
      ends_at: null,
    });
  });

  test("editing keeps the times, writing it again leaves them open", () => {
    const edit = formOf(existing());
    expect(edit).toMatchObject({ later: true, startsAt: "2026-12-31T09:30", ends: true, endsAt: "2026-12-31T18:00", important: true });
    expect(draftOf(edit, recipients)).toMatchObject({
      starts_at: existing().starts_at,
      ends_at: existing().ends_at,
      // 打开以后被删掉的用户不再带上
      account_ids: ["u1"],
      key_ids: ["k1"],
    });
    expect(formOf(existing(), true)).toMatchObject({ title: "Tonight", later: false, startsAt: "", ends: false, endsAt: "" });
  });

  test("one that is out keeps the moment it went out", () => {
    const live = existing({ status: "live", starts_at: "2026-12-29T01:02:03Z" });
    expect(draftOf(formOf(live), recipients, live).starts_at).toBe("2026-12-29T01:02:03Z");
  });

  test("the list of people only travels when it is used", () => {
    expect(draftOf(form({ accountIds: ["u1"], keyIds: ["k1"], audience: "keys" }), recipients)).toMatchObject({
      account_ids: [],
      key_ids: [],
    });
  });

  test("says what is missing or too long", () => {
    expect(issue(form({ body: " " }), "body")).toBe("required");
    expect(issue(form({ body: "一".repeat(11) }), "body")).toBe("max_length");
    // 后端按字数算，表情只算一个
    expect(issue(form({ body: "\u{1F6A7}".repeat(10) }), "body")).toBeUndefined();
    expect(countChars("\u{1F6A7}\u{1F6A7}")).toBe(2);
    expect(issue(form({ title: "123456" }), "title")).toBe("max_length");
  });

  test("chosen ones need somebody who still exists, and not too many", () => {
    expect(issue(form({ audience: "selected" }), "accountIds")).toBe("somebody_required");
    expect(issue(form({ audience: "selected", accountIds: ["gone"] }), "accountIds")).toBe("somebody_required");
    expect(issue(form({ audience: "selected", keyIds: ["k1"] }), "accountIds")).toBeUndefined();
    expect(issue(form({ audience: "selected", accountIds: ["u1", "u2", "u3"] }), "accountIds")).toBe("at_most");
    expect(issue(form(), "accountIds")).toBeUndefined();
  });

  test("the times have to be there, ahead, and in order", () => {
    const local = (hours: number) => toLocalInput(new Date(now.getTime() + hours * 3_600_000).toISOString());
    expect(issue(form({ later: true }), "startsAt")).toBe("required");
    expect(issue(form({ later: true, startsAt: "soon" }), "startsAt")).toBe("datetime");
    expect(issue(form({ later: true, startsAt: local(-1) }), "startsAt")).toBe("datetime_future");
    expect(issue(form({ later: true, startsAt: local(1) }), "startsAt")).toBeUndefined();
    expect(issue(form({ ends: true }), "endsAt")).toBe("required");
    expect(issue(form({ ends: true, endsAt: local(-1) }), "endsAt")).toBe("datetime_future");
    expect(issue(form({ later: true, startsAt: local(2), ends: true, endsAt: local(1) }), "endsAt")).toBe("after_start");
    expect(issue(form({ later: true, startsAt: local(2), ends: true, endsAt: local(3) }), "endsAt")).toBeUndefined();
    // 已经发布的那条，开始时间在过去是正常的
    expect(issue(form({ later: true, startsAt: local(-5), ends: true, endsAt: local(1) }), "endsAt", true)).toBeUndefined();
  });
});
