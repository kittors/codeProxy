import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  REGISTRATION_CLOSED,
  portalRegistrationApi,
  type PortalLoginResult,
  type RegistrationOffer,
} from "@code-proxy/api-client";
import { useLoginLockCountdown } from "@features/login-lock";
import { resolvePasswordApiError } from "@features/password-policy";
import { emailDomain, looksLikeEmail, suggestEmail } from "./emailAddress";
import { passwordLine } from "./passwordLine";
import { readSignupDraft, writeSignupDraft } from "./signupDraft";
import { describeSignupFailure, type SignupFailure } from "./signupErrors";
import { inviteKey, useInviteCheck, type InviteCheck } from "./useInviteCheck";

export type SignupStep = "email" | "code" | "details" | "done";
export type CodeState = "idle" | "checking" | "bad" | "ok";

export const CODE_LENGTH = 6;

/** 输错后数字留多久再清掉：刚好看清是哪几位，又不用等。 */
const BAD_CODE_MS = 480;
/** 对了之后停一下，让人看见「对了」再往下走。 */
const GOOD_CODE_MS = 620;
/** 校验很快，几乎不用等：慢过这个时间才说正在验证，否则只是闪一下。 */
const SLOW_MS = 350;
const NOTICE_MS = 3_200;

export interface SignupFlow {
  /** 开放注册，或者还没问到但地址栏说要注册。 */
  available: boolean;
  /** 还没问到这一家开不开放，先别下结论。 */
  asking: boolean;
  /** 现在显示的是注册，不是登录。 */
  on: boolean;
  /** 点着某个租户的邀请链接来，那里却注册不了。是写错了还是关着，不说。 */
  turnedAway: boolean;
  offer: RegistrationOffer;
  step: SignupStep;
  email: string;
  suggestion: string;
  code: string;
  codeState: CodeState;
  password: string;
  /** 密码还差什么，满足了是空串；提交后被服务端退回时是它的原因。 */
  passwordLine: string;
  invite: string;
  inviteCheck: InviteCheck;
  /** 注册后一共到账多少：自带的加邀请奖励。 */
  totalUsd: number;
  /** 正在等服务器，按钮转圈。 */
  busy: boolean;
  error: string | null;
  emailError: string;
  /** 提交时密码没过关。边填边提示的不算，那时还没做错什么。 */
  passwordRefused: boolean;
  inviteError: string;
  /** 提交时被邀请码拦下来的，不是边填边查出来的：这时才把光标送回那个框。 */
  inviteRefused: boolean;
  /** 还有多少秒能再发。 */
  resendIn: number;
  expired: boolean;
  /** 刚重新发过一封。 */
  resent: boolean;
  credited: { initialUsd: number; rewardUsd: number };
  enter: () => void;
  leave: () => void;
  setEmail: (value: string) => void;
  setCode: (value: string) => void;
  setPassword: (value: string) => void;
  setInvite: (value: string) => void;
  applySuggestion: () => void;
  changeEmail: () => void;
  /** 这一步的主按钮。 */
  submit: () => void;
}

/**
 * 注册从填邮箱到到账的全过程。画面只管按这里的状态画。
 *
 * 注册到哪一家只由地址里的 tenant 决定。没有它就当没开放，什么都不问服务器：邀请码只在一个租户里唯一，
 * 光凭邀请码猜不出是谁家的。
 */
export function useSignup(onRegistered: (session: PortalLoginResult) => void): SignupFlow {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  // 只认打开页面时的地址：之后点别处改了查询串，填到一半的注册不该跟着变。
  const [tenant] = useState(() => params.get("tenant")?.trim() ?? "");
  const [linkInvite] = useState(() => (tenant ? (params.get("invite")?.trim() ?? "") : ""));
  const [draft] = useState(() => readSignupDraft(tenant));
  // 只带租户的链接老用户也会用，先给登录；带着邀请码来的是来注册的。
  const wanted = Boolean(linkInvite || draft);

  const [offer, setOffer] = useState<RegistrationOffer | null>(tenant ? null : REGISTRATION_CLOSED);
  const [on, setOn] = useState(wanted);
  const [step, setStep] = useState<SignupStep>(draft?.step ?? "email");
  const [email, setEmailValue] = useState(draft?.email ?? "");
  const [code, setCodeValue] = useState("");
  const [codeState, setCodeState] = useState<CodeState>("idle");
  const [password, setPasswordValue] = useState("");
  const [invite, setInviteValue] = useState(draft?.invite || linkInvite);
  const [ticket, setTicket] = useState(draft?.ticket ?? "");
  const [resendAt, setResendAt] = useState(draft?.resendAt ?? 0);
  const [expiresAt, setExpiresAt] = useState(draft?.expiresAt ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [resent, setResent] = useState(false);
  const [credited, setCredited] = useState({ initialUsd: 0, rewardUsd: 0 });
  const session = useRef<PortalLoginResult | null>(null);

  // 同时只有一件事在等服务器；离开这一步后，迟到的结果不算数。
  const turn = useRef(0);
  const timers = useRef(new Set<number>());
  const later = useCallback((run: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  }, []);
  useEffect(() => {
    const pending = timers.current;
    return () => {
      turn.current += 1;
      for (const timer of pending) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!tenant) return undefined;
    let current = true;
    portalRegistrationApi.offer(tenant).then(
      (next) => current && setOffer(next),
      // 旧后端没有这个接口，读不到就当没开放：登录照常能用。
      () => current && setOffer(REGISTRATION_CLOSED),
    );
    return () => {
      current = false;
    };
  }, [tenant]);

  const known = offer ?? REGISTRATION_CLOSED;
  const closed = offer !== null && !offer.open;
  const showing = on && !closed;
  const { check, reject } = useInviteCheck(t, tenant, invite, showing && known.inviteCodes && step !== "done");
  const rewardUsd = check.state === "ok" ? check.rewardUsd : 0;
  const resendIn = useLoginLockCountdown(step === "code" ? resendAt : undefined);
  const lifetime = useLoginLockCountdown(step === "code" ? expiresAt : undefined);
  const expired = step === "code" && expiresAt > 0 && lifetime === 0;

  useEffect(() => {
    if (step === "code" || (step === "details" && ticket)) {
      writeSignupDraft(tenant, { step, email, resendAt, expiresAt, ticket, invite });
    } else {
      writeSignupDraft(tenant, null);
    }
  }, [email, expiresAt, invite, resendAt, step, tenant, ticket]);

  const clearErrors = () => {
    setError(null);
    setEmailError("");
    setPasswordError("");
    setInviteError("");
  };

  const backToEmail = () => {
    turn.current += 1;
    setBusy(false);
    setStep("email");
    setCodeValue("");
    setCodeState("idle");
    setTicket("");
  };

  /** 有些失败要回到出错的那一步去改，其余的写在水箱上。 */
  const fail = (failure: SignupFailure) => {
    if (failure.code.startsWith("invite_")) {
      if (failure.code !== "invite_required") reject(failure.message);
      setInviteError(failure.message);
      return;
    }
    if (failure.code === "email_invalid" || failure.code === "email_domain_not_allowed") {
      backToEmail();
      setEmailError(failure.message);
      return;
    }
    if (failure.code === "email_taken" || failure.code === "email_not_verified") backToEmail();
    setError(failure.message);
  };

  const checkEmail = (value: string): string => {
    if (!value.trim()) return t("portal_desk.signup.email_needed");
    if (!looksLikeEmail(value)) return t("portal_desk.signup.err_email_invalid");
    if (known.emailDomains.length > 0 && !known.emailDomains.includes(emailDomain(value))) {
      return t("portal_desk.signup.err_email_domain_not_allowed");
    }
    return "";
  };

  const sendCode = async () => {
    const problem = checkEmail(email);
    if (problem) {
      setEmailError(problem);
      return;
    }
    const mine = (turn.current += 1);
    const again = step === "code";
    clearErrors();
    setBusy(true);
    try {
      const sent = await portalRegistrationApi.sendCode(tenant, email.trim(), i18n.language);
      if (mine !== turn.current) return;
      setResendAt(Date.now() + sent.resendAfter * 1000);
      setExpiresAt(Date.now() + sent.expiresIn * 1000);
      setCodeValue("");
      setCodeState("idle");
      setStep("code");
      if (again) {
        setResent(true);
        later(() => setResent(false), NOTICE_MS);
      }
    } catch (cause) {
      if (mine !== turn.current) return;
      const failure = describeSignupFailure(t, cause);
      if (failure.code === "email_code_wait") {
        // 刚给这个邮箱发过，那封还有效：直接去填。
        setResendAt(Date.now() + failure.wait * 1000);
        setExpiresAt((at) => (at > Date.now() ? at : Date.now() + 9 * 60_000));
        setStep("code");
      } else {
        fail(failure);
      }
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  };

  const verify = async (digits: string) => {
    const mine = (turn.current += 1);
    clearErrors();
    setCodeState("checking");
    later(() => mine === turn.current && setBusy(true), SLOW_MS);
    try {
      const verified = await portalRegistrationApi.verifyCode(tenant, email.trim(), digits);
      if (mine !== turn.current) return;
      turn.current += 1;
      const next = turn.current;
      setBusy(false);
      setCodeState("ok");
      setTicket(verified.ticket);
      later(() => {
        if (next !== turn.current) return;
        setExpiresAt(Date.now() + verified.expiresIn * 1000);
        setStep("details");
      }, GOOD_CODE_MS);
    } catch (cause) {
      if (mine !== turn.current) return;
      turn.current += 1;
      const next = turn.current;
      const failure = describeSignupFailure(t, cause);
      setBusy(false);
      setCodeState("bad");
      fail(failure);
      if (failure.code === "email_code_expired" || failure.code === "email_code_exhausted") setResendAt(0);
      later(() => {
        if (next !== turn.current) return;
        // 断网、服务端出错时码本身没问题，留着，点一下就能再试。
        if (failure.code.startsWith("email_code")) setCodeValue("");
        setCodeState("idle");
      }, BAD_CODE_MS);
    }
  };

  const register = async () => {
    const missing = passwordLine(t, password);
    setPasswordError(missing);
    const typed = known.inviteCodes ? inviteKey(invite) : "";
    const inviteProblem =
      check.state === "bad"
        ? check.reason
        : typed && typed.length < 4
          ? t("portal_desk.signup.err_invite_invalid")
          : !typed && known.inviteRequired
            ? t("portal_desk.signup.err_invite_required")
            : "";
    setInviteError(inviteProblem);
    setError(null);
    if (missing || inviteProblem) return;
    const mine = (turn.current += 1);
    setBusy(true);
    try {
      const result = await portalRegistrationApi.register({
        tenant,
        email: email.trim(),
        ticket,
        password,
        inviteCode: known.inviteCodes ? invite.trim() : "",
      });
      if (mine !== turn.current) return;
      session.current = result.session;
      setCredited({ initialUsd: result.initialCreditUsd, rewardUsd: result.rewardUsd });
      setPasswordValue("");
      setTicket("");
      setStep("done");
      // 码已经用掉了。留在地址里的话，以后退出登录又会打开注册；租户要留着。
      setParams(
        (now) => {
          now.delete("invite");
          return now;
        },
        { replace: true },
      );
    } catch (cause) {
      if (mine !== turn.current) return;
      const weak = resolvePasswordApiError(cause, t);
      if (weak) setPasswordError(weak);
      else fail(describeSignupFailure(t, cause));
    } finally {
      if (mine === turn.current) setBusy(false);
    }
  };

  const submit = () => {
    if (busy) return;
    if (step === "done") {
      if (session.current) onRegistered(session.current);
    } else if (step === "details") {
      void register();
    } else if (step === "code") {
      if (code.length === CODE_LENGTH && codeState === "idle") void verify(code);
      else if (resendIn === 0 && codeState === "idle") void sendCode();
    } else if (known.emailVerification) {
      void sendCode();
    } else {
      const problem = checkEmail(email);
      clearErrors();
      if (problem) setEmailError(problem);
      else setStep("details");
    }
  };

  return {
    available: offer === null ? wanted : offer.open,
    asking: offer === null,
    on: showing,
    turnedAway: closed && Boolean(linkInvite),
    offer: known,
    step,
    email,
    suggestion: step === "email" ? suggestEmail(email) : "",
    code,
    codeState,
    password,
    passwordLine: passwordError || passwordLine(t, password),
    invite,
    inviteCheck: check,
    totalUsd: known.initialCreditUsd + rewardUsd,
    busy,
    error,
    emailError,
    passwordRefused: Boolean(passwordError),
    inviteError: inviteError || (check.state === "bad" ? check.reason : ""),
    inviteRefused: Boolean(inviteError),
    resendIn,
    expired,
    resent,
    credited,
    enter: () => setOn(true),
    leave: () => {
      backToEmail();
      clearErrors();
      setOn(false);
    },
    setEmail: (value) => {
      setEmailValue(value);
      setEmailError("");
      setError(null);
    },
    setCode: (value) => {
      // 正在校验或已经对了，就不再收字。
      if (codeState === "checking" || codeState === "ok") return;
      setCodeState("idle");
      setError(null);
      setCodeValue(value);
      if (codeState === "bad") turn.current += 1;
      if (value.length === CODE_LENGTH) void verify(value);
    },
    setPassword: (value) => {
      setPasswordValue(value);
      setPasswordError("");
      setError(null);
    },
    setInvite: (value) => {
      setInviteValue(value);
      setInviteError("");
      setError(null);
    },
    applySuggestion: () => {
      setEmailValue(suggestEmail(email) || email);
      setEmailError("");
    },
    changeEmail: () => {
      backToEmail();
      clearErrors();
    },
    submit,
  };
}
