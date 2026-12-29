import type {
  Announcement,
  AnnouncementAudience,
  AnnouncementDraft,
  AnnouncementRecipients,
} from "@code-proxy/api-client";
import { rules, type Rule, type ValidationSchema } from "@code-proxy/ui";

export interface AnnouncementForm {
  title: string;
  body: string;
  important: boolean;
  audience: AnnouncementAudience;
  accountIds: string[];
  keyIds: string[];
  /** 定时发布；false 是保存就发。 */
  later: boolean;
  /** 日期控件的本地时间「2026-12-31T09:00」。 */
  startsAt: string;
  /** 到时自动撤下；false 是一直挂着，直到有人撤下。 */
  ends: boolean;
  endsAt: string;
  quiet: boolean;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** 日期控件要的本地时间。 */
export function toLocalInput(iso: string | undefined): string {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return "";
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

const toMs = (local: string) => (local.trim() ? new Date(local).getTime() : Number.NaN);
const toIso = (local: string) => new Date(toMs(local)).toISOString();

/** 接着改 source，或者照着它再写一条（again：时间重新定）；不给就是空的。 */
export function formOf(source?: Announcement | null, again = false): AnnouncementForm {
  const timed = source && !again ? source : null;
  return {
    title: source?.title ?? "",
    body: source?.body ?? "",
    important: source?.level === "important",
    audience: source?.audience ?? "everyone",
    accountIds: source?.account_ids ?? [],
    keyIds: source?.key_ids ?? [],
    later: timed?.status === "scheduled",
    startsAt: toLocalInput(timed?.starts_at),
    ends: Boolean(timed?.ends_at),
    endsAt: toLocalInput(timed?.ends_at),
    quiet: false,
  };
}

/** 发给指定的人时才带名单；打开表单以后被删掉的用户和 Key 不再带上。 */
function selected(form: AnnouncementForm, recipients: AnnouncementRecipients | null) {
  if (form.audience !== "selected") return { account_ids: [], key_ids: [] };
  const accounts = recipients && new Set(recipients.accounts.map((account) => account.id));
  const keys = recipients && new Set(recipients.keys.map((key) => key.id));
  return {
    account_ids: form.accountIds.filter((id) => !accounts || accounts.has(id)),
    key_ids: form.keyIds.filter((id) => !keys || keys.has(id)),
  };
}

/** live 是正在改的那条已经发布了：发布时间改不了，照原样带回去。 */
export function draftOf(
  form: AnnouncementForm,
  recipients: AnnouncementRecipients | null,
  live?: Announcement | null,
): AnnouncementDraft {
  return {
    title: form.title.trim(),
    body: form.body.trim(),
    level: form.important ? "important" : "normal",
    audience: form.audience,
    ...selected(form, recipients),
    starts_at: live ? live.starts_at : form.later ? toIso(form.startsAt) : null,
    ends_at: form.ends ? toIso(form.endsAt) : null,
  };
}

/** 后端按字数（不是 UTF-16 长度）算上限。 */
export const countChars = (text: string) => [...text.trim()].length;

const atMost =
  (max: number): Rule<string> =>
  (value) =>
    countChars(value) > max ? { key: "max_length", params: { max } } : null;

const time: Rule<string> = rules.custom<string>(
  (value) => !value.trim() || !Number.isNaN(toMs(value)) || "datetime",
);

export interface AnnouncementLimits {
  title: number;
  body: number;
  selected: number;
}

export function announcementRules(
  form: AnnouncementForm,
  recipients: AnnouncementRecipients | null,
  limits: AnnouncementLimits,
  live: boolean,
): ValidationSchema<AnnouncementForm> {
  const { account_ids, key_ids } = selected(form, recipients);
  const future = rules.custom<string>((value) => !(toMs(value) <= Date.now()) || "datetime_future");
  const few: Rule<string[]> = (value) =>
    value.length > limits.selected ? { key: "at_most", params: { max: limits.selected } } : null;
  return {
    title: [atMost(limits.title)],
    body: [rules.required(), atMost(limits.body)],
    ...(form.audience === "selected"
      ? {
          accountIds: [
            rules.custom<string[]>(
              () => account_ids.length + key_ids.length > 0 || "somebody_required",
            ),
            few,
          ],
          keyIds: [few],
        }
      : {}),
    ...(form.later && !live ? { startsAt: [rules.required(), time, future] } : {}),
    ...(form.ends
      ? {
          endsAt: [
            rules.required(),
            time,
            future,
            rules.custom<string>(
              (value) =>
                live || !form.later || !(toMs(value) <= toMs(form.startsAt)) || "after_start",
            ),
          ],
        }
      : {}),
  };
}
