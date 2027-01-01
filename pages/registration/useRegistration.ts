import { useCallback, useEffect, useRef, useState } from "react";
import {
  registrationApi,
  type RegistrationOverview,
  type RegistrationSettings,
} from "@code-proxy/api-client";

/** home 不是这个租户自己的设置，走另一个接口，但一样排队、一样先显示。 */
type Change = Partial<RegistrationSettings> & { home?: boolean };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * 注册设置：改一项存一项，先按改成的样子显示，没存上再变回来。
 *
 * 一次只存一个，按改的顺序排队：每次保存都回整份设置，几个同时存，先发后到的那份会把后改的盖回去。
 */
export function useRegistration() {
  const [overview, setOverview] = useState<RegistrationOverview | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<readonly { turn: number; change: Change }[]>([]);
  const [saved, setSaved] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const turn = useRef(0);

  const load = useCallback(async () => {
    setError("");
    try {
      setOverview(await registrationApi.get());
    } catch (reason) {
      setError(messageOf(reason));
    }
  }, []);
  useEffect(() => void load(), [load]);

  /** 没存上时把原因抛给调用的地方，由它说清楚是哪一项。 */
  const save = useCallback((change: Change): Promise<void> => {
    const mine = { turn: (turn.current += 1), change };
    setSaved(false);
    setPending((list) => [...list, mine]);
    const run = queue.current.then(async () => {
      try {
        const { home, ...settings } = change;
        setOverview(await (home === undefined ? registrationApi.updateSettings(settings) : registrationApi.setHome(home)));
        if (turn.current === mine.turn) setSaved(true);
      } finally {
        setPending((list) => list.filter((item) => item !== mine));
      }
    });
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  const settings = overview
    ? pending.reduce<RegistrationSettings>((all, item) => ({ ...all, ...item.change }), overview.settings)
    : null;
  const home = pending.reduce((is, item) => item.change.home ?? is, overview?.home ?? false);
  const status: "idle" | "saving" | "saved" = pending.length ? "saving" : saved ? "saved" : "idle";

  return { overview, settings, home, error, status, load, save, replace: setOverview };
}

export type RegistrationState = ReturnType<typeof useRegistration>;
