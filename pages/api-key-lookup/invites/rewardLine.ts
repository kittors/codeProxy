import type { TFunction } from "i18next";
import { formatUsd } from "@code-proxy/domain";
import type { InviteReward } from "@code-proxy/api-client";
import { gift } from "@features/portal-desk";

/** 一份奖励怎么说。good 到账了；going 在路上；note 是没发或暂停的原因。 */
export interface RewardLine {
  tone: "good" | "going" | "note";
  text: string;
  /** 走了多少，0 到 1；没有进度可言的不给。 */
  done?: number;
}

/** 还差的钱往上凑到分：差半分也是差，不能写成还差 $0。 */
const shortBy = (amount: number) =>
  formatUsd(Math.ceil(amount * 100 - 1e-6) / 100, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const KEY = "portal_desk.invites";

/** 后端会加新的时机和原因：没见过的都有一句笼统的兜底，不让这一格空着。 */
export function rewardLine(
  t: TFunction,
  { status, reason, rule, progress, amount_usd }: InviteReward,
): RewardLine {
  if (status === "granted") {
    return {
      tone: "good",
      text:
        amount_usd > 0 ? t(`${KEY}.granted`, { usd: gift(amount_usd) }) : t(`${KEY}.granted_other`),
    };
  }
  if (status !== "pending")
    return { tone: "note", text: t([`${KEY}.missed.${reason}`, `${KEY}.missed.other`]) };
  // 有一方停用时先不发，恢复后接着算。
  if (reason) return { tone: "note", text: t([`${KEY}.paused.${reason}`, `${KEY}.paused.other`]) };
  if (!progress || !(progress.need > 0)) {
    return { tone: "going", text: t([`${KEY}.waiting.${rule.when}`, `${KEY}.waiting.other`]) };
  }
  const { have, need } = progress;
  const done = Math.min(1, Math.max(0, have / need));
  if (done >= 1) return { tone: "going", text: t(`${KEY}.soon`), done };
  return {
    tone: "going",
    // 时机的参数里有 usd，进度就是钱；否则是次数之类，照写走到哪一步。
    text:
      "usd" in rule.when_params
        ? t(`${KEY}.to_go`, { usd: shortBy(need - have) })
        : t(`${KEY}.step`, { have, need }),
    done,
  };
}

const DAY_MS = 86_400_000;

/** 「今天」「昨天」「12 月 30 日」，隔了大半年才带上年份。 */
export function joinedDay(iso: string, now: number, language?: string): string {
  const at = new Date(iso);
  const midnight = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((midnight(new Date(now)) - midnight(at)) / DAY_MS);
  if (days <= 1)
    return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
      -Math.max(0, days),
      "day",
    );
  return new Intl.DateTimeFormat(language, {
    month: "short",
    day: "numeric",
    ...(days > 300 ? { year: "numeric" } : {}),
  }).format(at);
}
