import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NumberFlow } from "@code-proxy/ui";
import { gift, giftFormat, prefersReducedMotion, Swap } from "@features/portal-desk";
import type { SignupFlow } from "./useSignup";

/** 自带的额度先落进去，停一下，邀请奖励再加上来：两笔分开看得见。 */
const REWARD_AFTER_MS = 900;

/**
 * 到账走到哪一笔：0 是还没开始，1 是自带的额度到了、后面还有邀请奖励，2 是都到了。
 * 水面、溅起的水花和数字都看它，所以放在一处算。
 */
export function useCredited(flow: SignupFlow | null): number {
  const done = flow?.step === "done";
  const [stage, setStage] = useState(0);
  const initialUsd = flow?.credited.initialUsd ?? 0;
  const rewardUsd = flow?.credited.rewardUsd ?? 0;
  useEffect(() => {
    if (!done) {
      setStage(0);
      return undefined;
    }
    if (prefersReducedMotion()) {
      setStage(2);
      return undefined;
    }
    const both = initialUsd > 0 && rewardUsd > 0;
    // 先让「账号开好了」那句话进来，数字从零滚上去。
    const first = window.setTimeout(() => setStage(both ? 1 : 2), 260);
    const second = both ? window.setTimeout(() => setStage(2), 260 + REWARD_AFTER_MS) : 0;
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [done, initialUsd, rewardUsd]);
  return stage;
}

/** 水箱上写的话：现在是哪一步，能拿到多少。 */
export function SignupHead({ flow, stage }: { flow: SignupFlow; stage: number }) {
  const { t } = useTranslation();
  const { offer, step, credited } = flow;

  if (step === "done") {
    const total = credited.initialUsd + credited.rewardUsd;
    const shown = stage === 0 ? 0 : stage === 1 ? credited.initialUsd : total;
    const parts = [
      credited.initialUsd > 0 ? t("portal_desk.signup.credit_initial", { amount: gift(credited.initialUsd) }) : "",
      credited.rewardUsd > 0 ? t("portal_desk.signup.credit_invite", { amount: gift(credited.rewardUsd) }) : "",
    ].filter(Boolean);
    return (
      <span className="dk-entry-head">
        <span className="dk-entry-title">{t("portal_desk.signup.done_title")}</span>
        {total > 0 ? (
          <>
            <span className="dk-credited">
              <NumberFlow value={shown} format={giftFormat(credited.initialUsd, credited.rewardUsd)} />
            </span>
            <span className="dk-credited-parts" data-stage={stage}>
              {parts.map((part) => (
                <span key={part} className="dk-tank-sub">
                  {part}
                </span>
              ))}
            </span>
          </>
        ) : (
          <span className="dk-tank-sub">{t("portal_desk.signup.done_hint")}</span>
        )}
      </span>
    );
  }

  const title = t(
    step === "code" ? "portal_desk.signup.code_title" : step === "details" ? "portal_desk.signup.details_title" : "portal_desk.signup.title",
  );
  const withInvite = flow.inviteCheck.state === "ok" && flow.inviteCheck.rewardUsd > 0;
  // 点着邀请链接来的人，码不能用要一开始就说，不等填到最后一步。
  const badInvite = step === "email" && flow.inviteCheck.state === "bad" ? flow.inviteCheck.reason : "";
  const gain =
    badInvite ? (
      badInvite
    ) : flow.totalUsd > 0 ? (
      <>
        {t(withInvite ? "portal_desk.signup.gain_invited" : "portal_desk.signup.gain")}{" "}
        <b className="dk-gain">
          <NumberFlow value={flow.totalUsd} format={giftFormat(offer.initialCreditUsd, flow.totalUsd)} />
        </b>
      </>
    ) : null;
  // 同一步里换一句话（重新发过、过期了）也要看得见是换了。
  const hintId = step === "code" ? (flow.expired ? "expired" : flow.resent ? "resent" : "sent") : badInvite ? "refused" : withInvite ? "invited" : "plain";
  const hint =
    step === "code"
      ? flow.expired
        ? t("portal_desk.signup.code_expired")
        : flow.resent
          ? t("portal_desk.signup.code_resent")
          : t("portal_desk.signup.code_hint")
      : (gain ??
        (step === "email" && offer.emailDomains.length > 0
          ? t("portal_desk.signup.domains_hint", { domains: offer.emailDomains.map((domain) => `@${domain}`).join(" ") })
          : t(step === "details" ? "portal_desk.signup.details_hint" : "portal_desk.signup.hint")));
  return (
    <span className="dk-entry-head">
      <span className="dk-entry-title">{title}</span>
      <Swap id={hintId} className="dk-tank-sub">
        {hint}
      </Swap>
    </span>
  );
}
