import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { BusyIcon } from "@code-proxy/ui";
import { Check, Eye, EyeOff, KeyRound, X } from "@code-proxy/ui/icons";
import { IDENTITY_PASSWORD_MIN_LENGTH, passwordRuleStatus } from "@code-proxy/domain";
import { gift, Reveal, Swap, TicketIcon } from "@features/portal-desk";
import type { SignupFlow } from "./useSignup";

/** 密码要满足的四条，写成四粒小胶囊，满足一条亮一粒。 */
function PasswordRules({ id, password, failed }: { id: string; password: string; failed: boolean }) {
  const { t } = useTranslation();
  const rules = passwordRuleStatus(password);
  const items = [
    { key: "length", met: rules.minLength, label: t("portal_desk.signup.rule_length", { count: IDENTITY_PASSWORD_MIN_LENGTH }) },
    { key: "upper", met: rules.upper, label: t("portal_desk.signup.rule_upper") },
    { key: "lower", met: rules.lower, label: t("portal_desk.signup.rule_lower") },
    { key: "special", met: rules.special, label: t("portal_desk.signup.rule_special") },
  ];
  return (
    <ul id={id} className="dk-rules" aria-label={t("portal_desk.signup.rules")}>
      {items.map((item) => (
        <li key={item.key} data-met={item.met ? "" : undefined} data-failed={failed && !item.met ? "" : undefined}>
          <span aria-hidden="true">
            <Check size={12} />
          </span>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** 设密码、填邀请码：注册的最后一步。 */
export function SignupDetails({ flow, passwordRef }: { flow: SignupFlow; passwordRef: RefObject<HTMLInputElement | null> }) {
  const { t } = useTranslation();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const inviteRef = useRef<HTMLInputElement | null>(null);
  const { inviteCheck: check } = flow;
  const optional = !flow.offer.inviteRequired;

  const refused = flow.inviteRefused && !flow.passwordError;
  useEffect(() => {
    if (refused) inviteRef.current?.focus();
  }, [refused]);

  return (
    <>
      <div className="dk-field">
        <div className="dk-slot" data-invalid={flow.passwordError ? "" : undefined}>
          <KeyRound size={16} aria-hidden="true" />
          <input
            ref={passwordRef}
            type={visible ? "text" : "password"}
            value={flow.password}
            onChange={(event) => flow.setPassword(event.target.value)}
            autoComplete="new-password"
            aria-label={t("portal_desk.signup.password")}
            placeholder={t("portal_desk.signup.password_placeholder")}
            aria-invalid={flow.passwordError ? true : undefined}
            aria-describedby={`${id}-rules`}
          />
          <button
            type="button"
            onClick={() => setVisible((shown) => !shown)}
            aria-label={t(visible ? "login.hide_key" : "login.show_key")}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <PasswordRules id={`${id}-rules`} password={flow.password} failed={Boolean(flow.passwordError)} />
        <span role="alert" className="sr-only">
          {flow.passwordError}
        </span>
      </div>

      {flow.offer.inviteCodes ? (
        <div className="dk-field dk-invite">
          <div
            className="dk-slot"
            data-invalid={flow.inviteError ? "" : undefined}
            data-good={check.state === "ok" ? "" : undefined}
          >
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
                <span className="dk-invite-worth">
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
          <Reveal open={Boolean(flow.inviteError)}>
            <p className="dk-field-error">
              {flow.inviteError}
              {optional && check.state === "bad" ? (
                <button type="button" onClick={() => flow.setInvite("")}>
                  {t("portal_desk.signup.invite_skip")}
                </button>
              ) : null}
            </p>
          </Reveal>
          <span id={`${id}-invite`} role="status" className="sr-only">
            {flow.inviteError ||
              (check.state === "ok"
                ? check.rewardUsd > 0
                  ? t("portal_desk.signup.invite_worth", { amount: gift(check.rewardUsd) })
                  : t("portal_desk.signup.invite_good")
                : "")}
          </span>
        </div>
      ) : null}
    </>
  );
}
