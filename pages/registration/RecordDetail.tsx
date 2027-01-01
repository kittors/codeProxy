import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { InviteReward, InviteRuleKind, RegistrationRecord } from "@code-proxy/api-client";
import { StatusTag, type StatusTagTone } from "@code-proxy/ui";
import { gift } from "@features/portal-desk/shell/gift";
import { inviteSentences, NO_TERMS } from "@features/invite-rules";
import { minuteOf } from "./cells";

const TONE: Record<InviteReward["status"], StatusTagTone> = {
  granted: "ok",
  pending: "warn",
  skipped: "neutral",
  cancelled: "neutral",
};

/** 说得清的原因；后端新加的先写「没有发放」。 */
const REASONS = new Set([
  "unlimited",
  "cap_people",
  "cap_usd",
  "recipient_disabled",
  "recipient_deleted",
  "invitee_disabled",
  "invitee_deleted",
]);

/** 走到哪了：到账的写时间，在等的写还差多少，没发的写原因。 */
function whereabouts(
  t: TFunction,
  reward: InviteReward,
  triggers: readonly InviteRuleKind[],
): string {
  const { status, reason, progress, settled_at: settled, rule } = reward;
  if (status === "granted") return settled ? minuteOf(settled) : "";
  if (REASONS.has(reason)) return t(`registration.records.reason.${reason}`);
  if (status !== "pending") return t("registration.records.reason.unknown");
  const left = progress ? progress.need - progress.have : 0;
  // 付没付款、注册没注册只有是和否，写「还差 1」看不懂；要填数的时机才说差多少。
  const kind = triggers.find((item) => item.id === rule.when)?.fields[0]?.kind;
  if (!kind || left <= 0) return t("registration.records.not_yet");
  return t("registration.records.left", {
    amount: kind === "usd" ? gift(Math.round(left * 100) / 100) : String(left),
  });
}

/** 点开一行：这次注册答应过的每一份奖励，一份一行。 */
export function RecordDetail({
  record,
  triggers,
}: {
  record: RegistrationRecord;
  triggers: readonly InviteRuleKind[];
}) {
  const { t } = useTranslation();
  if (!record.rewards.length) {
    return (
      <p className="px-4 py-3 text-xs leading-5 text-sn-label2">
        {t(
          record.invite_code
            ? "registration.records.detail_none"
            : "registration.records.detail_no_invite",
        )}
      </p>
    );
  }
  return (
    <ul
      className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 text-xs leading-5"
      aria-label={t("registration.records.reward")}
    >
      {record.rewards.map((reward) => (
        <li key={reward.id} className="contents">
          <StatusTag tone={TONE[reward.status] ?? "neutral"}>
            {t(`registration.records.status_${reward.status}`)}
          </StatusTag>
          <span className="text-sn-label">
            {inviteSentences(t, { ...NO_TERMS, rules: [reward.rule] }, "operator").join(" ")}
          </span>
          <span className="text-sn-label3 tabular-nums">{whereabouts(t, reward, triggers)}</span>
        </li>
      ))}
    </ul>
  );
}
