import type { TFunction } from "i18next";
import type { InviteRule, InviteTemplate, InviteTerms } from "@code-proxy/api-client";
import { formatUsd } from "@code-proxy/domain";

/**
 * 把邀请规则说成人话。后台的模板卡片、实时预览、门户的邀请页和注册页都用它，所以管理员看到的就是
 * 用户会看到的那句。
 *
 * 加一种时机或奖励，只要在三种语言里补 `invite_rules.when.<标识>` 和 `invite_rules.what.<标识>`。
 * 后端比面板新、冒出没见过的标识时，用 `unknown` 那句含糊带过，不让页面空着。
 */

/** 对谁说：后台的管理员、发邀请的用户、正在注册的人。 */
export type InviteViewpoint = "operator" | "inviter" | "invitee";

export const NO_TERMS: InviteTerms = { rules: [], max_people: 0, max_usd: 0 };

/** 只留给新用户的那几条。后台发的码没有邀请人，别的几条用不上。 */
export const inviteeTerms = (terms: InviteTerms): InviteTerms => ({
  rules: terms.rules.filter((rule) => rule.to === "invitee"),
  max_people: 0,
  max_usd: 0,
});

/** 每邀请成一个人最多送出多少美元，两边加起来。 */
export const givenUsd = (terms: InviteTerms): number =>
  terms.rules.reduce(
    (sum, rule) => sum + (rule.give === "credit" ? (rule.give_params.usd ?? 0) : 0),
    0,
  );

/** 送的多半是整数，写 $5 不写 $5.00，和门户里的 gift 一个写法；那边的零件不能引到这里，引了就成了环。 */
const gift = (amount: number) =>
  formatUsd(amount, Number.isInteger(amount) ? { fractionDigits: 0 } : {});

/** 文案里的数：钱写成 $5，其余照写。 */
const values = (params: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(params).map(([name, value]) => [name, name === "usd" ? gift(value) : value]),
  );

const say = (t: TFunction, key: string, fallback: string, params: Record<string, unknown>) =>
  t([`invite_rules.${key}`, `invite_rules.${fallback}`], params);

const sameMoment = (a: InviteRule, b: InviteRule) =>
  a.when === b.when && JSON.stringify(a.when_params) === JSON.stringify(b.when_params);

/** 一个时机一句，同一时机两边都有的并成一句；有上限的最后再补一句。 */
export function inviteSentences(
  t: TFunction,
  terms: InviteTerms,
  viewpoint: InviteViewpoint,
): string[] {
  const rules = viewpoint === "invitee" ? inviteeTerms(terms).rules : terms.rules;
  if (rules.length === 0) return [t(`invite_rules.none.${viewpoint}`)];
  const moments: InviteRule[][] = [];
  for (const rule of rules) {
    const known = moments.find(([first]) => first && sameMoment(first, rule));
    if (known) known.push(rule);
    else moments.push([rule]);
  }
  const lines = moments.map((group) => {
    const [first] = group;
    const gets = [...group]
      // 先说新用户，再说邀请人：先有人注册，才轮到邀请的人。
      .sort((a, b) => (a.to === b.to ? 0 : a.to === "invitee" ? -1 : 1))
      .map((rule) =>
        t(`invite_rules.gets.${viewpoint}.${rule.to}`, {
          what: say(t, `what.${rule.give}`, "what.unknown", values(rule.give_params)),
        }),
      );
    return t("invite_rules.sentence", {
      when: say(
        t,
        `when.${first?.when}.${viewpoint}`,
        `when.unknown.${viewpoint}`,
        values(first?.when_params ?? {}),
      ),
      gets: gets.join(t("invite_rules.and")),
    });
  });
  // 上限管的是邀请人，只有给邀请人的时候才有意义。
  if (viewpoint !== "invitee" && rules.some((rule) => rule.to === "inviter")) {
    if (terms.max_people > 0)
      lines.push(t(`invite_rules.cap_people.${viewpoint}`, { count: terms.max_people }));
    if (terms.max_usd > 0)
      lines.push(t(`invite_rules.cap_usd.${viewpoint}`, { usd: gift(terms.max_usd) }));
  }
  return lines;
}

export const templateName = (t: TFunction, template: Pick<InviteTemplate, "id" | "name">): string =>
  template.name || t([`invite_rules.template.${template.id}`, "invite_rules.template.unnamed"]);
