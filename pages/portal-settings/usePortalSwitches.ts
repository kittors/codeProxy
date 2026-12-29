import { useCallback, useEffect, useRef, useState } from "react";
import {
  portalSwitchesApi,
  SENSITIVE_WORDS_FEATURE,
  wordPolicyApi,
  type BillingMissingStep,
  type ConfigCapabilities,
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
 */
export function usePortalSwitches(
  capabilities: ConfigCapabilities,
  readWords: boolean,
  onError: (message: string) => void,
) {
  const [features, setFeatures] = useState<PortalFeatureAccess[] | null>(null);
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
        if (!cancelled) setFeatures(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
    if (readWords) {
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
  }, [capabilities, readWords]);
  useEffect(() => load(), [load]);

  const isOn = (id: string): boolean =>
    pending[id]?.on ??
    (id === SENSITIVE_WORDS_FEATURE
      ? (words?.allowed ?? false)
      : (features?.find((feature) => feature.id === id)?.default ?? false));

  const set = (id: string, on: boolean) => {
    const mine = ++turn.current;
    setPending((prev) => ({ ...prev, [id]: { on, turn: mine } }));
    setStatus("saving");
    queue.current = queue.current.then(async () => {
      let saved = false;
      try {
        if (id === SENSITIVE_WORDS_FEATURE) {
          const { default_allowed } = await wordPolicyApi.setPortalDefault(on);
          setWords((prev) => ({ users: prev?.users ?? 0, allowed: default_allowed }));
        } else {
          setFeatures(await portalSwitchesApi.set(capabilities, id, on));
        }
        saved = true;
      } catch (reason) {
        onError(messageOf(reason));
      }
      // 存的时候又拨了一次的，等后面那次的结果。
      setPending((prev) => {
        if (prev[id]?.turn !== mine) return prev;
        const { [id]: _done, ...rest } = prev;
        return rest;
      });
      if (turn.current === mine) setStatus(saved ? "saved" : "idle");
    });
  };

  return { features, words, readWords, wordsFailed, error, status, isOn, set, reload: load };
}

export type PortalSwitchesState = ReturnType<typeof usePortalSwitches>;

/** 充值还差哪一步。旧后端只说得出「没配好」，当成总开关没开。 */
export function billingMissing(
  features: readonly PortalFeatureAccess[] | null,
): BillingMissingStep | undefined {
  const billing = features?.find((feature) => feature.id === "billing");
  return billing?.missing ?? (billing && !billing.ready ? "switch" : undefined);
}
