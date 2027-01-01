/**
 * 填到一半的注册，放在这个标签页里。去邮箱翻验证码时，手机常把后台的网页收掉，回来是重新打开的：
 * 没有这一份就得从邮箱地址重填，验证码也白收了。
 */
export interface SignupDraft {
  tenant: string;
  step: "code" | "details";
  email: string;
  /** 什么时候能再发一封，毫秒时刻。 */
  resendAt: number;
  /** 这一步什么时候失效：验证码过期，或者验证过的邮箱放太久。 */
  expiresAt: number;
  ticket: string;
  invite: string;
}

const KEY = "code-proxy-portal-signup";

export function readSignupDraft(tenant: string): SignupDraft | null {
  try {
    const draft = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as SignupDraft | null;
    if (!draft || draft.tenant !== tenant || !(draft.expiresAt > Date.now()) || !draft.email) return null;
    if (draft.step === "details" ? !draft.ticket : draft.step !== "code") return null;
    return draft;
  } catch {
    return null;
  }
}

export function writeSignupDraft(draft: SignupDraft | null): void {
  try {
    if (draft) window.sessionStorage.setItem(KEY, JSON.stringify(draft));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* 存不了就只是刷新后要重填。 */
  }
}
