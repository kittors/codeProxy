import { useId, useRef } from "react";
import { Eye, EyeOff, KeyRound, UserRound } from "@code-proxy/ui/icons";
import { BusyIcon, rules, useFormValidation } from "@code-proxy/ui";
import { EntryTank } from "@features/portal-desk";
import {
  isFailureForUsername,
  LoginLockMessage,
  useLoginLockCountdown,
  type LoginFailure,
} from "@features/login-lock";

/**
 * 门户登录：还没亮出数字的水箱（EntryTank）。落地页上直接放着，添加账号时放在弹窗里。
 *
 * 水箱上写失败原因；账号、密码为空时在输入框下面就地提示，不把按钮置灰让人猜还差什么。
 * 被锁定时那句话改成倒计时，倒计时结束前登录键不可按：只写「请 1 分钟后重试」时，用户仍会隔几秒
 * 点一次，每次都以为是自己又输错了。
 */
export function PortalLoginForm({
  t,
  username,
  password,
  showPassword,
  error,
  busy,
  autoFocus = false,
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
  onUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onTogglePassword: () => void;
  onSubmit: () => void;
}) {
  const formRef = useRef<HTMLFormElement | null>(null);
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
  const usernameError = validation.error("username");
  const passwordError = validation.error("password");

  return (
    <EntryTank
      title={t("portal_desk.entry.login_prompt")}
      hint={t("portal_desk.entry.login_prompt_hint")}
      error={
        shown ? (
          locked ? (
            <LoginLockMessage t={t} seconds={lockSeconds} announcement={shown.message} />
          ) : (
            shown.message
          )
        ) : null
      }
      busy={busy}
      filled={username.length + password.length}
      formRef={formRef}
      testId="portal-login"
      onSubmit={() => {
        // 登录键已禁用；在输入框里按回车也不能绕过锁定。
        if (locked || busy) return;
        if (!validation.validate()) {
          validation.focusFirstInvalid(formRef.current);
          return;
        }
        onSubmit();
      }}
    >
      <div className="dk-field">
        <div className="dk-slot" data-invalid={usernameError ? "" : undefined}>
          <UserRound size={16} aria-hidden="true" />
          <input
            value={username}
            onChange={(event) => onUsernameChange(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={autoFocus}
            aria-label={t("apikey_lookup.username")}
            placeholder={t("apikey_lookup.username_placeholder")}
            aria-invalid={usernameError ? true : undefined}
            aria-describedby={usernameError ? `${fieldId}-username` : undefined}
            {...validation.bind("username")}
          />
        </div>
        {usernameError ? <p id={`${fieldId}-username`} className="dk-field-error">{usernameError}</p> : null}
      </div>
      <div className="dk-field">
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
        {passwordError ? <p id={`${fieldId}-password`} className="dk-field-error">{passwordError}</p> : null}
      </div>
      <button type="submit" className="dk-go" disabled={busy || locked} data-busy={busy ? "" : undefined}>
        {busy ? <BusyIcon /> : null}
        {t("portal_desk.entry.login_action")}
      </button>
      {/*
        门户没有自助找回密码，忘了只能请管理员重置。失败提示只说「用户名或密码错误」，用户看不出该
        找谁，只会接着试到被锁，所以这里常驻一句出路；它不加 live region，免得和上面的错误重复播报。
      */}
      <p className="dk-entry-note">{t("apikey_lookup.forgot_password_hint")}</p>
    </EntryTank>
  );
}
