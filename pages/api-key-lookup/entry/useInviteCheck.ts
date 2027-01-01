import { useEffect, useRef, useState } from "react";
import { portalRegistrationApi, type InviteRule } from "@code-proxy/api-client";
import { describeSignupFailure } from "./signupErrors";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** 一个邀请码问到了什么：没填、在问、能用（当场送多少，以后还有什么）、不能用（为什么）。 */
export type InviteCheck =
  | { state: "idle" | "checking" }
  | { state: "ok"; rewardUsd: number; later: InviteRule[] }
  | { state: "bad"; reason: string };

const IDLE: InviteCheck = { state: "idle" };
const CHECKING: InviteCheck = { state: "checking" };

/** 比较时不看大小写、空格和连字符，和后端一致。 */
export const inviteKey = (code: string): string => code.toUpperCase().replace(/[\s_-]+/g, "");

/** 短于这个长度的不可能是邀请码，不去问。 */
const SHORTEST = 4;
const TYPING_MS = 600;

/** 注册当场到账的美元已经算在 rewardUsd 里；剩下的都要另外说一句，不然看着像没有奖励。 */
const isLater = (rule: InviteRule) => rule.when !== "signup" || rule.give !== "credit";

/**
 * 边填边问邀请码值多少。打字时等停下来再问，粘贴进来或链接带来的立刻问；问过的记住，来回改不重复问。
 */
export function useInviteCheck(t: Translate, tenant: string, code: string, enabled: boolean) {
  const key = inviteKey(code);
  const [answers, setAnswers] = useState<Record<string, InviteCheck>>({});
  const previous = useRef("");
  const answered = Boolean(answers[key]);

  useEffect(() => {
    const pasted = Math.abs(key.length - previous.current.length) > 1;
    previous.current = key;
    if (!enabled || key.length < SHORTEST || answered) return undefined;
    const controller = new AbortController();
    const settle = (answer: InviteCheck) => {
      if (!controller.signal.aborted) setAnswers((known) => ({ ...known, [key]: answer }));
    };
    const timer = window.setTimeout(
      () => {
        portalRegistrationApi.previewInvite(tenant, key, controller.signal).then(
          ({ rewardUsd, rules }) => settle({ state: "ok", rewardUsd, later: rules.filter(isLater) }),
          (error: unknown) => {
            const failure = describeSignupFailure(t, error);
            // 网络不通或问得太勤说明不了码的好坏：不下结论，注册时服务端还会看一遍。
            if (failure.code.startsWith("invite_")) settle({ state: "bad", reason: failure.message });
            else settle(IDLE);
          },
        );
      },
      pasted ? 0 : TYPING_MS,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [answered, enabled, key, t, tenant]);

  /** 注册时服务端说这个码不行：以它为准。 */
  const reject = (reason: string) => setAnswers((known) => ({ ...known, [key]: { state: "bad", reason } }));
  const check = !enabled || key.length < SHORTEST ? IDLE : (answers[key] ?? CHECKING);
  return { check, reject };
}
