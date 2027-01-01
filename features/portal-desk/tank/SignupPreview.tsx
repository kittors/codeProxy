import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, Mail, ShieldCheck } from "@code-proxy/ui/icons";
import { gift } from "../shell/gift";
import { Reveal } from "../shell/Reveal";
import { Swap } from "../shell/Swap";
import { TicketIcon } from "../shell/TicketIcon";
import { EntryTank } from "./EntryTank";
import type { WaterTankHandle } from "./WaterTank";
import "../styles/tokens.css";
import "../styles/signup-preview.css";

/**
 * 后台改注册设置时放在旁边的样子：访客看到的那一箱水，要填什么就有什么，只能看，不能点。
 * 真的注册是一步一步来的，这里把几步摊开在一起，改哪一项都看得到。还没开放时也照样画出来，只是褪了色、
 * 机器人睡着：多数人是先配好再打开。
 */
export function SignupPreview({
  open,
  emailVerification,
  inviteCodes,
  inviteRequired,
  creditUsd,
  tenantName = "",
}: {
  open: boolean;
  emailVerification: boolean;
  inviteCodes: boolean;
  inviteRequired: boolean;
  creditUsd: number;
  /** 访客会看到自己在谁家注册。 */
  tenantName?: string;
}) {
  const { t } = useTranslation();
  const tank = useRef<WaterTankHandle | null>(null);
  const shape = [open, emailVerification, inviteCodes, inviteRequired, creditUsd].join();
  const last = useRef(shape);
  useEffect(() => {
    if (last.current === shape) return;
    last.current = shape;
    tank.current?.splash(0.5, 4);
  }, [shape]);

  const head = (
    <span className="dk-entry-head">
      <span className="dk-entry-title">{t("portal_desk.signup.title")}</span>
      <span className="dk-tank-sub">
        {tenantName ? <span className="dk-signup-preview-host">{tenantName}</span> : null}
        {creditUsd > 0 ? (
          <>
            {t("portal_desk.signup.gain")} <b className="dk-gain">{gift(creditUsd)}</b>
          </>
        ) : (
          t("portal_desk.signup.hint")
        )}
      </span>
    </span>
  );

  return (
    <div className="dk-tokens dk-signup-preview" data-testid="signup-preview" data-open={open || undefined} inert>
      <EntryTank
        title=""
        hint=""
        headId={`${creditUsd}-${tenantName}`}
        head={() => head}
        busy={false}
        filled={0}
        level={open ? 0.35 : 0}
        mood={open ? "calm" : "asleep"}
        tankRef={tank}
        onSubmit={() => undefined}
      >
        <div className="dk-signup-preview-form">
          <Row icon={<Mail size={16} />} label={t("portal_desk.signup.email_placeholder")} />
          <Reveal open={emailVerification}>
            <Row icon={<ShieldCheck size={16} />} label={t("portal_desk.signup.code_short")} />
          </Reveal>
          <Row icon={<KeyRound size={16} />} label={t("portal_desk.signup.password_placeholder")} />
          <Reveal open={inviteCodes}>
            <Row
              icon={<TicketIcon />}
              label={
                <Swap id={String(inviteRequired)}>
                  {t(inviteRequired ? "portal_desk.signup.invite" : "portal_desk.signup.invite_optional")}
                </Swap>
              }
            />
          </Reveal>
          <div className="dk-go">{t("portal_desk.signup.finish")}</div>
          <p className="dk-entry-switch">
            {t("portal_desk.signup.have_account")}&nbsp;
            <span className="dk-line-act">{t("portal_desk.signup.to_login")}</span>
          </p>
        </div>
      </EntryTank>
    </div>
  );
}

function Row({ icon, label }: { icon: ReactNode; label: ReactNode }) {
  return (
    <div className="dk-signup-preview-row">
      <div className="dk-slot">
        {icon}
        <span>{label}</span>
      </div>
    </div>
  );
}
