import type { TFunction } from "i18next";
import type {
  InviteParty,
  InviteRule,
  InviteRulebook,
  InviteRuleField,
  InviteRuleKind,
  InviteTerms,
} from "@code-proxy/api-client";

/**
 * 邀请规则的表单：要填哪几个数全照清单来，这里不认得任何一种具体的时机或奖励。
 * 后端多登记一种，表单自己就会画；没翻译的先显示标识本身。
 */

type Part = "when_params" | "give_params";

/** 一条规则里要填的一个数。path 和后端说哪一格不对时的写法一样，例如 rules[0].give_params.usd。 */
export interface RuleNumber {
  path: string;
  /** 在一条规则里的位置，例如 give_params.usd。 */
  slot: string;
  part: Part;
  /** 属于哪一种时机或奖励。 */
  kind: string;
  field: InviteRuleField;
}

export const PARTIES: readonly InviteParty[] = ["invitee", "inviter"];

/** 清单里没有的种类（后端退回了旧版）照样能看、能删，数按存着的名字画。 */
const fieldsOf = (
  kinds: readonly InviteRuleKind[],
  id: string,
  params: Record<string, number>,
): readonly InviteRuleField[] =>
  kinds.find((kind) => kind.id === id)?.fields ??
  Object.keys(params).map((name) => ({
    name,
    kind: name === "usd" ? "usd" : "count",
    min: 0,
    max: Number.MAX_SAFE_INTEGER,
    default: 0,
  }));

export function numbersOf(
  book: Pick<InviteRulebook, "triggers" | "rewards">,
  rule: Pick<InviteRule, "when" | "give"> & Partial<Pick<InviteRule, Part>>,
  index: number,
): RuleNumber[] {
  const read = (part: Part, kinds: readonly InviteRuleKind[], kind: string) =>
    fieldsOf(kinds, kind, rule[part] ?? {}).map((field) => ({
      path: `rules[${index}].${part}.${field.name}`,
      slot: `${part}.${field.name}`,
      part,
      kind,
      field,
    }));
  return [
    ...read("when_params", book.triggers, rule.when),
    ...read("give_params", book.rewards, rule.give),
  ];
}

/** 填得不对给 null。 */
export function readNumber(field: InviteRuleField, text: string): number | null {
  const plain = text.trim().replace(/^\$/, "");
  const value = Number(plain);
  const fits = plain !== "" && Number.isFinite(value) && value >= field.min && value <= field.max;
  return fits && (field.kind === "usd" || Number.isInteger(value)) ? value : null;
}

export const rangeText = (t: TFunction, field: InviteRuleField): string =>
  t(field.kind === "usd" ? "registration.error.amount" : "registration.error.whole", {
    min: field.min,
    max: field.max,
  });

/** 改掉其中一条规则里的一个数。 */
export const withNumber = (
  terms: InviteTerms,
  index: number,
  number: RuleNumber,
  value: number,
): InviteTerms => ({
  ...terms,
  rules: terms.rules.map((rule, at) =>
    at === index
      ? { ...rule, [number.part]: { ...rule[number.part], [number.field.name]: value } }
      : rule,
  ),
});

export const triggerName = (t: TFunction, id: string): string =>
  t(`invite_rules.trigger.${id}`, { defaultValue: id });
export const rewardName = (t: TFunction, id: string): string =>
  t(`invite_rules.reward.${id}`, { defaultValue: id });
export const fieldName = (
  t: TFunction,
  { kind, field }: Pick<RuleNumber, "kind" | "field">,
): string => t(`invite_rules.field.${kind}.${field.name}`, { defaultValue: field.name });

/** 这几条规则里还用不了的种类缺什么；空数组是都能用。 */
export function missingNeeds(
  book: InviteRulebook,
  rules: readonly Pick<InviteRule, "when" | "give">[],
): string[] {
  const kinds = rules.flatMap((rule) => [
    book.triggers.find((kind) => kind.id === rule.when),
    book.rewards.find((kind) => kind.id === rule.give),
  ]);
  return [...new Set(kinds.flatMap((kind) => (kind && !kind.ready ? [kind.needs] : [])))];
}

// ── 弹窗里改到一半的规则 ──

/** 数先按字存着，填到一半（「0.」）也不会被改掉。换了时机再换回来，填过的还在。 */
export interface RuleDraft {
  key: number;
  to: InviteParty;
  when: string;
  give: string;
  texts: Record<string, string>;
}

export const draftRule = (rule: InviteRule, key: number): RuleDraft => ({
  key,
  to: rule.to,
  when: rule.when,
  give: rule.give,
  texts: Object.fromEntries(
    (["when_params", "give_params"] as const).flatMap((part) =>
      Object.entries(rule[part]).map(([name, value]) => [`${part}.${name}`, String(value)]),
    ),
  ),
});

/** 新加的一条：挑一个还没有的「给谁 + 什么时候」，免得加出一模一样的两条。 */
export function nextDraft(
  book: InviteRulebook,
  drafts: readonly RuleDraft[],
  key: number,
): RuleDraft {
  const ready = book.triggers.filter((kind) => kind.ready);
  const pairs = ready.flatMap(({ id }) => PARTIES.map((to) => ({ to, when: id })));
  const fresh = pairs.find(
    ({ to, when }) => !drafts.some((draft) => draft.to === to && draft.when === when),
  );
  const { to, when } = fresh ?? { to: PARTIES[0], when: book.triggers[0]?.id ?? "" };
  return { key, to, when, give: book.rewards[0]?.id ?? "", texts: {} };
}

export const textOf = (draft: RuleDraft, number: RuleNumber): string =>
  draft.texts[number.slot] ?? String(number.field.default);

/** 草稿读成规则；有填错的，errors 里按 path 写明，规则里先当 0，旁边的那句话不会断。 */
export function readDrafts(
  t: TFunction,
  book: InviteRulebook,
  drafts: readonly RuleDraft[],
): { rules: InviteRule[]; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const rules = drafts.map((draft, index) => {
    const rule: InviteRule = {
      to: draft.to,
      when: draft.when,
      when_params: {},
      give: draft.give,
      give_params: {},
    };
    for (const number of numbersOf(book, draftParams(draft), index)) {
      const value = readNumber(number.field, textOf(draft, number));
      if (value === null) errors[number.path] = rangeText(t, number.field);
      rule[number.part][number.field.name] = value ?? 0;
    }
    return rule;
  });
  return { rules, errors };
}

/** 给 numbersOf 用：清单里没有的种类靠存着的名字画。 */
export const draftParams = (draft: RuleDraft) => {
  const names = (part: Part) =>
    Object.fromEntries(
      Object.keys(draft.texts).flatMap((slot) =>
        slot.startsWith(`${part}.`) ? [[slot.slice(part.length + 1), 0]] : [],
      ),
    );
  return {
    when: draft.when,
    give: draft.give,
    when_params: names("when_params"),
    give_params: names("give_params"),
  };
};
