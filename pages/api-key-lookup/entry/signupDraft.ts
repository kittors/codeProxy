/**
 * 填到一半的注册，放在这个标签页里。去邮箱翻验证码时，手机常把后台的网页收掉，回来是重新打开的：
 * 没有这一份就得从邮箱地址重填，验证码也白收了。
 */
export interface SignupDraft {
  step: "code" | "details";
  email: string;
  /** 什么时候能再发一封，毫秒时刻。 */
  resendAt: number;
  /** 这一步什么时候失效：验证码过期，或者验证过的邮箱放太久。 */
  expiresAt: number;
  ticket: string;
  invite: string;
}

/** 每个租户各存各的：在甲家填到一半，打开普通门户或乙家的链接都看不到它，回到甲家还在。 */
const keyOf = (tenant: string) => `code-proxy-portal-signup:${tenant}`;

export function readSignupDraft(tenant: string): SignupDraft | null {
  if (!tenant) return null;
  try {
    const draft = JSON.parse(window.sessionStorage.getItem(keyOf(tenant)) ?? "null") as SignupDraft | null;
    if (!draft || !(draft.expiresAt > Date.now()) || !draft.email) return null;
    if (draft.step === "details" ? !draft.ticket : draft.step !== "code") return null;
    return draft;
  } catch {
    return null;
  }
}

export function writeSignupDraft(tenant: string, draft: SignupDraft | null): void {
  if (!tenant) return;
  try {
    if (draft) window.sessionStorage.setItem(keyOf(tenant), JSON.stringify(draft));
    else window.sessionStorage.removeItem(keyOf(tenant));
  } catch {
    /* 存不了就只是刷新后要重填。 */
  }
}
