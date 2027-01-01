import { useEffect, useId, useRef } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, UserRound } from "@code-proxy/ui/icons";
import { BusyIcon, rules, useFormValidation } from "@code-proxy/ui";
import { EntryTank, gift, Reveal, Swap, prefersReducedMotion, type WaterTankHandle } from "@features/portal-desk";
import {
  formatLockCountdown,
  isFailureForUsername,
  LoginLockMessage,
  useLoginLockCountdown,
  type LoginFailure,
} from "@features/login-lock";
import { CodeCells } from "../entry/CodeCells";
import { SignupDetails } from "../entry/SignupFields";
import { SignupHead, useCredited } from "../entry/SignupHead";
import { CODE_LENGTH, type SignupFlow } from "../entry/useSignup";
import "../styles/signup.css";

/**
 * 注册走到哪一步，水涨到哪里（EntryTank 的 level）；到账时漫过水箱上的字。水面只停在两行字之间，
 * 不停在字上：半截在水里的字看不清。
 */
const RISE = { email: 0, code: 0.3, details: 0.55 } as const;
const CREDITED_RISE = [1.7, 2.05, 2.25] as const;

/**
 * 门户登录：还没亮出数字的水箱（EntryTank）。落地页上直接放着，添加账号时放在弹窗里。
 *
 * 水箱上写失败原因；账号、密码为空时在输入框下面就地提示，不把按钮置灰让人猜还差什么。
 * 被锁定时那句话改成倒计时，倒计时结束前登录键不可按：只写「请 1 分钟后重试」时，用户仍会隔几秒
 * 点一次，每次都以为是自己又输错了。
 *
 * 开放注册时（signup），注册也在这一箱水里：第一个输入框和主按钮从头到尾是同一个，中间的东西一步步
 * 换，不跳页、不换表单。
 */
export function PortalLoginForm({
  t,
  username,
  password,
  showPassword,
  error,
  busy,
  autoFocus = false,
  signup = null,
  onUsernameChange,
  onPasswordChange,
  onTogglePassword,
  onSubmit,
}: {
  t: (key: string, options?: Record<string, unknown>) => string;
  username: string;
  password: string;
  showPassword: boolean;
  error: LoginFailure | null;
  busy: boolean;
  /** 弹窗里打开就聚焦；落地页上不抢焦点，手机不会一进来就弹键盘。 */
  autoFocus?: boolean;
  signup?: SignupFlow | null;
  onUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onTogglePassword: () => void;
  onSubmit: () => void;
}) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const tankRef = useRef<WaterTankHandle | null>(null);
  const identityRef = useRef<HTMLInputElement | null>(null);
  const codeRef = useRef<HTMLInputElement | null>(null);
  const newPasswordRef = useRef<HTMLInputElement | null>(null);
  const submitRef = useRef<HTMLButtonElement | null>(null);
  const fieldId = useId();
  const validation = useFormValidation(
    { username, password },
    { username: [rules.required()], password: [rules.required()] },
  );

  // 锁是按账号算的：换了账号就不拿上一个账号的锁拦人。
  const errorApplies = isFailureForUsername(error, username);
  const lockSeconds = useLoginLockCountdown(errorApplies ? error?.lockedUntil : undefined);
  const locked = lockSeconds > 0;
  // 锁定倒计时走完后，那句「请 N 分钟后重试」已经过时，不再显示。
  const shown = error && (locked || !error.lockedUntil) ? error : null;

  const flow = signup?.on ? signup : null;
  const step = flow?.step;
  const credited = useCredited(signup);
  const usernameError = flow ? flow.emailError : validation.error("username");
  const passwordError = validation.error("password");

  // 走到哪一步，光标就在那一步该填的地方。页面刚打开时不抢（手机会弹键盘）。
  const moved = useRef(step);
  useEffect(() => {
    if (moved.current === step) return;
    const before = moved.current;
    moved.current = step;
    const target =
      step === "code" ? codeRef : step === "details" ? newPasswordRef : step === "done" ? submitRef : identityRef;
    target.current?.focus({ preventScroll: true });
    if (step === "email" && before) identityRef.current?.select();
    // 手机上箱子的顶可能已经滚出去了，键盘又占掉半屏：接下来要看、要填的得在眼前。
    const box = formRef.current?.getBoundingClientRect();
    const field = target.current?.getBoundingClientRect();
    const visible = window.visualViewport?.height ?? window.innerHeight;
    if (box && field && (box.top < 0 || field.bottom + 24 > visible)) {
      formRef.current?.scrollIntoView?.({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, [step]);
  useEffect(() => {
    if (flow?.emailError) identityRef.current?.focus();
  }, [flow?.emailError]);
  useEffect(() => {
    if (flow?.passwordError) newPasswordRef.current?.focus();
  }, [flow?.passwordError]);

  // 每填一位数字，水就从那一格下面溅起来；对了、到账时溅得大一点。
  const digits = flow?.code.length ?? 0;
  const typedDigits = useRef(digits);
  useEffect(() => {
    if (digits > typedDigits.current) tankRef.current?.splash(0.1 + ((digits - 0.5) / CODE_LENGTH) * 0.8, 2.4);
    typedDigits.current = digits;
  }, [digits]);
  const good = step === "details" ? flow?.inviteCheck.state === "ok" : flow?.codeState === "ok";
  const refused = Boolean(
    step === "email" ? flow?.emailError : step === "details" && (flow?.passwordError || flow?.inviteError),
  );
  useEffect(() => {
    if (good) tankRef.current?.splash(0.5, 5);
  }, [good]);
  useEffect(() => {
    if (credited > 0) tankRef.current?.splash(0.28, 9);
  }, [credited]);

  const label = flow
    ? step === "email"
      ? t(flow.offer.emailVerification ? "portal_desk.signup.send_code" : "portal_desk.signup.next")
      : step === "code"
        ? flow.resendIn > 0
          ? t("portal_desk.signup.resend_in", { time: formatLockCountdown(flow.resendIn) })
          : t("portal_desk.signup.resend")
        : t(step === "done" ? "portal_desk.signup.start" : "portal_desk.signup.finish")
    : t("portal_desk.entry.login_action");
  const labelId = flow ? (step === "code" ? (flow.resendIn > 0 ? "wait" : "resend") : `signup-${step}`) : "login";
  const waiting = flow ? flow.busy : busy;
  const blocked = flow ? step === "code" && flow.resendIn > 0 && !flow.busy : locked;
  const settled = step === "code" || step === "details";

  return (
    <EntryTank
      title={t("portal_desk.entry.login_prompt")}
      hint={t(
        signup?.turnedAway
          ? "portal_desk.signup.turned_away"
          : signup?.available
            ? "portal_desk.entry.login_prompt_hint_open"
            : "portal_desk.entry.login_prompt_hint",
      )}
      headId={flow ? `signup-${step}` : "login"}
      head={flow ? () => <SignupHead flow={flow} stage={credited} /> : undefined}
      error={
        flow ? (
          flow.error
        ) : shown ? (
          locked ? (
            <LoginLockMessage t={t} seconds={lockSeconds} announcement={shown.message} />
          ) : (
            shown.message
          )
        ) : null
      }
      busy={waiting}
      filled={flow ? flow.email.length + flow.password.length + flow.invite.length : username.length + password.length}
      level={flow ? (step === "done" ? CREDITED_RISE[credited] : RISE[step ?? "email"]) : undefined}
      mood={refused ? "worried" : good || step === "done" ? "happy" : undefined}
      tankRef={tankRef}
      formRef={formRef}
      testId="portal-login"
      onSubmit={() => {
        if (flow) {
          flow.submit();
          return;
        }
        // 登录键已禁用；在输入框里按回车也不能绕过锁定。
        if (locked || busy) return;
        if (!validation.validate()) {
          validation.focusFirstInvalid(formRef.current);
          return;
        }
        onSubmit();
      }}
    >
      <div className="dk-entry-form">
        <Reveal open={step !== "done"} className="dk-entry-first">
          <div className="dk-slot" data-invalid={usernameError ? "" : undefined} data-settled={settled ? "" : undefined}>
            <Swap id={flow ? (step === "details" ? "verified" : "mail") : "user"}>
              {!flow ? (
                <UserRound size={16} aria-hidden="true" />
              ) : step === "details" && flow.offer.emailVerification ? (
                <CheckCircle2 size={16} className="dk-verified" aria-hidden="true" />
              ) : (
                <Mail size={16} aria-hidden="true" />
              )}
            </Swap>
            <span className="dk-slot-words">
              <input
                ref={identityRef}
                type={flow ? "email" : "text"}
                value={flow ? flow.email : username}
                readOnly={settled}
                onChange={(event) => (flow ? flow.setEmail : onUsernameChange)(event.target.value)}
                autoComplete={flow ? "email" : "username"}
                autoCapitalize="none"
                spellCheck={false}
                autoFocus={autoFocus}
                aria-label={t(flow ? "portal_desk.signup.email" : "apikey_lookup.username")}
                aria-invalid={usernameError ? true : undefined}
                aria-describedby={usernameError ? `${fieldId}-username` : undefined}
                {...(flow ? {} : validation.bind("username"))}
              />
              {/* 占位字自己画：登录换成注册时它要跟着换，系统的占位字只会一下子变掉。 */}
              {(flow ? flow.email : username) ? null : (
                <span className="dk-slot-hint" aria-hidden="true">
                  <Swap id={flow ? "email" : "username"}>
                    {t(flow ? "portal_desk.signup.email_placeholder" : "apikey_lookup.username_placeholder")}
                  </Swap>
                </span>
              )}
            </span>
            <span className="dk-widen dk-slot-change" data-shown={settled ? "" : undefined}>
              <button type="button" tabIndex={settled ? 0 : -1} aria-hidden={!settled} onClick={() => flow?.changeEmail()}>
                {t("portal_desk.signup.change_email")}
              </button>
            </span>
          </div>
          <Reveal open={Boolean(usernameError)}>
            <p id={`${fieldId}-username`} className="dk-field-error">
              {usernameError}
            </p>
          </Reveal>
          <Reveal open={Boolean(flow?.suggestion) && !usernameError}>
            <button type="button" className="dk-suggest" onClick={() => flow?.applySuggestion()}>
              {t("portal_desk.signup.suggest", { email: flow?.suggestion })}
            </button>
          </Reveal>
        </Reveal>

        <Reveal open={!flow}>
          <div className="dk-field dk-entry-row">
            <div className="dk-slot" data-invalid={passwordError ? "" : undefined}>
              <KeyRound size={16} aria-hidden="true" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => onPasswordChange(event.target.value)}
                autoComplete="current-password"
                aria-label={t("apikey_lookup.password")}
                placeholder={t("apikey_lookup.password_placeholder")}
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={passwordError ? `${fieldId}-password` : undefined}
                {...validation.bind("password")}
              />
              <button
                type="button"
                onClick={onTogglePassword}
                aria-label={t(showPassword ? "login.hide_key" : "login.show_key")}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <Reveal open={Boolean(passwordError)}>
              <p id={`${fieldId}-password`} className="dk-field-error">
                {passwordError}
              </p>
            </Reveal>
          </div>
        </Reveal>

        <Reveal open={step === "code"}>
          <div className="dk-entry-row">
            <CodeCells
              value={signup?.code ?? ""}
              state={signup?.codeState ?? "idle"}
              label={t("portal_desk.signup.code_label")}
              inputRef={codeRef}
              onChange={(value) => signup?.setCode(value)}
            />
          </div>
        </Reveal>
        <Reveal open={step === "details"}>
          <div className="dk-entry-row dk-entry-rows">
            {signup ? <SignupDetails flow={signup} passwordRef={newPasswordRef} /> : null}
          </div>
        </Reveal>

        <div className="dk-entry-row">
          <button
            ref={submitRef}
            type="submit"
            className="dk-go"
            disabled={waiting || blocked}
            data-busy={waiting ? "" : undefined}
            data-testid="portal-entry-submit"
          >
            <span className="dk-widen dk-go-wait" data-shown={waiting ? "" : undefined}>
              <span>{waiting ? <BusyIcon /> : null}</span>
            </span>
            <Swap id={labelId} className="dk-go-label">
              {label}
            </Swap>
          </button>
        </div>

        {/*
          门户没有自助找回密码，忘了只能请管理员重置。失败提示只说「用户名或密码错误」，用户看不出该
          找谁，只会接着试到被锁，所以这里常驻一句出路；它不加 live region，免得和上面的错误重复播报。
        */}
        <Reveal open={!flow || step === "code"}>
          <p className="dk-entry-note">
            <Swap id={flow ? "code" : "login"}>
              {t(flow ? "portal_desk.signup.code_missing" : "apikey_lookup.forgot_password_hint")}
            </Swap>
          </p>
        </Reveal>

        <Reveal open={Boolean(signup?.available) && step !== "done"}>
          <div className="dk-entry-row">
            <button
              type="button"
              className="dk-go-alt"
              data-testid="portal-entry-switch"
              onClick={() => (signup?.on ? signup.leave() : signup?.enter())}
            >
              <Swap id={flow ? "login" : "signup"}>
                {flow
                  ? t("portal_desk.signup.to_login")
                  : signup && signup.offer.initialCreditUsd > 0
                    ? t("portal_desk.signup.to_signup_credit", { amount: gift(signup.offer.initialCreditUsd) })
                    : t("portal_desk.signup.to_signup")}
              </Swap>
            </button>
          </div>
        </Reveal>
      </div>
    </EntryTank>
  );
}
