import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  portalSwitchesApi,
  SENSITIVE_WORDS_FEATURE,
  wordPolicyApi,
  type BillingMissingStep,
  type ConfigCapabilities,
  type PortalAudience,
  type PortalFeatureAccess,
} from "@code-proxy/api-client";

/** 敏感词的总开关；`users` 是另外单独设置过的用户数。 */
export interface WordSwitch {
  allowed: boolean;
  users: number;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * 门户功能的开关：拨一下就存，先按拨过去的样子显示，没存上再拨回来。
 *
 * 一次只存一个，按拨的顺序排队：每次保存都回整份开关，几个同时存，先发后到的那份会把后拨的盖回去。
 *
 * audience 是正在配哪一种门户：两边各有一套，列出来的功能、开着没开和拨的结果都只算那一边。
 */
export function usePortalSwitches(
  capabilities: ConfigCapabilities,
  audience: PortalAudience,
  mayReadWords: boolean,
  onError: (message: string) => void,
) {
  const [all, setAll] = useState<PortalFeatureAccess[] | null>(null);
  /** null 是还没读到或没读成；没读成不影响别的开关。 */
  const [words, setWords] = useState<WordSwitch | null>(null);
  const [wordsFailed, setWordsFailed] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Record<string, { on: boolean; turn: number }>>({});
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const turn = useRef(0);

  const load = useCallback(() => {
    let cancelled = false;
    setError("");
    setWordsFailed(false);
    portalSwitchesApi
      .get(capabilities)
      .then((next) => {
        if (!cancelled) setAll(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    if (mayReadWords) {
      wordPolicyApi
        .portal()
        .then((view) => {
          if (cancelled) return;
          setWords({
            allowed: view.default_allowed,
            users: view.users.filter((user) => user.override !== null).length,
          });
        })
        .catch(() => {
          if (!cancelled) setWordsFailed(true);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [capabilities, mayReadWords]);
  useEffect(() => load(), [load]);

  const features = useMemo(
    () => (audience === "key" ? (all?.filter((feature) => feature.key_default !== undefined) ?? null) : all),
    [all, audience],
  );
  // 查询页没有「我的敏感词」：那是给登录的用户的。
  const readWords = mayReadWords && audience === "account";
  const isOnFor = (id: string, of: PortalAudience): boolean => {
    const waiting = pending[`${of}:${id}`];
    if (waiting) return waiting.on;
    if (id === SENSITIVE_WORDS_FEATURE) return of === "account" && (words?.allowed ?? false);
    const feature = all?.find((item) => item.id === id);
    return (of === "key" ? feature?.key_default : feature?.default) ?? false;
  };
  const isOn = (id: string) => isOnFor(id, audience);

  const set = (id: string, on: boolean) => {
    const mine = ++turn.current;
    const slot = `${audience}:${id}`;
    setPending((prev) => ({ ...prev, [slot]: { on, turn: mine } }));
    setStatus("saving");
    queue.current = queue.current.then(async () => {
      let saved = false;
      try {
        if (id === SENSITIVE_WORDS_FEATURE) {
          const { default_allowed } = await wordPolicyApi.setPortalDefault(on);
          setWords((prev) => ({ users: prev?.users ?? 0, allowed: default_allowed }));
        } else {
          setAll(await portalSwitchesApi.set(capabilities, id, on, audience));
        }
        saved = true;
      } catch (reason) {
        onError(messageOf(reason));
      }
      // 存的时候又拨了一次的，等后面那次的结果。
      setPending((prev) => {
        if (prev[slot]?.turn !== mine) return prev;
        const { [slot]: _done, ...rest } = prev;
        return rest;
      });
      if (turn.current === mine) setStatus(saved ? "saved" : "idle");
    });
  };

  return { audience, features, words, readWords, wordsFailed, error, status, isOn, isOnFor, set, reload: load };
}

export type PortalSwitchesState = ReturnType<typeof usePortalSwitches>;

/** 充值还差哪一步。旧后端只说得出「没配好」，当成总开关没开。 */
export function billingMissing(
  features: readonly PortalFeatureAccess[] | null,
): BillingMissingStep | undefined {
  const billing = features?.find((feature) => feature.id === "billing");
  return billing?.missing ?? (billing && !billing.ready ? "switch" : undefined);
}
