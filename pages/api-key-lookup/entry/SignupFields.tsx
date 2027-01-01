import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { BusyIcon } from "@code-proxy/ui";
import { Check, Eye, EyeOff, KeyRound, X } from "@code-proxy/ui/icons";
import { inviteSentences, NO_TERMS } from "@features/invite-rules";
import { gift, Swap, TicketIcon } from "@features/portal-desk";
import { FieldLine } from "./FieldLine";
import type { SignupFlow } from "./useSignup";

/** 设密码、填邀请码：注册的最后一步。 */
export function SignupDetails({ flow, passwordRef }: { flow: SignupFlow; passwordRef: RefObject<HTMLInputElement | null> }) {
  const { t } = useTranslation();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const inviteRef = useRef<HTMLInputElement | null>(null);
  const { inviteCheck: check, passwordLine } = flow;
  const optional = !flow.offer.inviteRequired;
  const passwordGood = Boolean(flow.password) && !passwordLine;
  // 以后才到账的奖励要说出来，不然只看见一个勾，像是没有奖励。
  const later =
    check.state === "ok" && check.later.length > 0
      ? inviteSentences(t, { ...NO_TERMS, rules: check.later }, "invitee").join(" ")
      : "";

  const refused = flow.inviteRefused && !flow.passwordRefused;
  useEffect(() => {
    if (refused) inviteRef.current?.focus();
  }, [refused]);

  return (
    <>
      <div className="dk-field">
        <div className="dk-slot" data-invalid={flow.passwordRefused ? "" : undefined}>
          <KeyRound size={16} aria-hidden="true" />
          <input
            ref={passwordRef}
            type={visible ? "text" : "password"}
            value={flow.password}
            onChange={(event) => flow.setPassword(event.target.value)}
            autoComplete="new-password"
            aria-label={t("portal_desk.signup.password")}
            placeholder={t("portal_desk.signup.password_placeholder")}
            aria-invalid={flow.passwordRefused ? true : undefined}
            aria-describedby={`${id}-password`}
          />
          <button
            type="button"
            onClick={() => setVisible((shown) => !shown)}
            aria-label={t(visible ? "login.hide_key" : "login.show_key")}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <span className="dk-widen dk-slot-end" data-shown={passwordGood ? "" : undefined} aria-hidden="true">
            <span>
              <span className="dk-slot-good" data-testid="password-good">
                <Check size={16} />
              </span>
            </span>
          </span>
        </div>
        <FieldLine says={passwordLine} />
        {/* 读屏听这一份：满足一条就报一次还差什么。看得见的那行收走以后，它还在说「可以用」。 */}
        <span id={`${id}-password`} role="status" className="sr-only">
          {passwordLine || (passwordGood ? t("portal_desk.signup.password_good") : "")}
        </span>
        <span role="alert" className="sr-only">
          {flow.passwordRefused ? passwordLine : ""}
        </span>
      </div>

      {flow.offer.inviteCodes ? (
        <div className="dk-field">
          <div className="dk-slot" data-invalid={flow.inviteError ? "" : undefined}>
            <TicketIcon />
            <input
              ref={inviteRef}
              className="dk-invite-input"
              value={flow.invite}
              onChange={(event) => flow.setInvite(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={64}
              aria-label={t("portal_desk.signup.invite")}
              placeholder={t(optional ? "portal_desk.signup.invite_optional" : "portal_desk.signup.invite")}
              aria-invalid={flow.inviteError ? true : undefined}
              aria-describedby={`${id}-invite`}
            />
            <Swap id={check.state} className="dk-invite-state">
              {check.state === "checking" ? <BusyIcon /> : null}
              {check.state === "ok" ? (
                <span className="dk-slot-good">
                  {check.rewardUsd > 0 ? `+${gift(check.rewardUsd)}` : <Check size={16} aria-hidden="true" />}
                </span>
              ) : null}
              {check.state === "bad" ? (
                <button
                  type="button"
                  onClick={() => {
                    flow.setInvite("");
                    inviteRef.current?.focus();
                  }}
                  aria-label={t("portal_desk.signup.invite_clear")}
                >
                  <X size={16} />
                </button>
              ) : null}
            </Swap>
          </div>
          <FieldLine says={flow.inviteError || later} />
          <span id={`${id}-invite`} role="status" className="sr-only">
            {flow.inviteError ||
              (check.state === "ok"
                ? [
                    check.rewardUsd > 0
                      ? t("portal_desk.signup.invite_worth", { amount: gift(check.rewardUsd) })
                      : t("portal_desk.signup.invite_good"),
                    later,
                  ]
                    .filter(Boolean)
                    .join(" ")
                : "")}
          </span>
        </div>
      ) : null}
    </>
  );
}
