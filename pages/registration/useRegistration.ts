import { useCallback, useEffect, useRef, useState } from "react";
import {
  inviteRulesApi,
  registrationApi,
  type InviteRulebook,
  type InviteTemplate,
  type InviteTerms,
  type RegistrationOverview,
  type RegistrationSettings,
} from "@code-proxy/api-client";

interface Pending {
  turn: number;
  settings?: Partial<RegistrationSettings>;
  template?: Pick<InviteTemplate, "id" | "name" | "terms">;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** 系统租户在界面上按当前语言叫，和顶栏一致；别的租户就是自己的名字。 */
export const tenantLabel = (t: (key: string) => string, overview: RegistrationOverview): string =>
  isSystemTenant(overview) ? t("shell.system_tenant") : overview.tenant_name;

/** 访客在注册页看到的名字：系统租户不报名字，后端也不给。 */
export const publicTenantName = (overview: RegistrationOverview): string =>
  isSystemTenant(overview) ? "" : overview.tenant_name;

const isSystemTenant = (overview: RegistrationOverview): boolean =>
  overview.tenant_slug === "system";

/**
 * 注册设置和邀请规则：改一项存一项，先按改成的样子显示，没存上再变回来。
 *
 * 一次只存一个，按改的顺序排队：每次保存都回整份，几个同时存，先发后到的那份会把后改的盖回去。
 * 两样共用一条队：刚改完数就换一套，要先存上数，再换。
 *
 * enabled 是后端有没有这些接口；没有就一个请求都不发。
 */
export function useRegistration(enabled: boolean) {
  const [overview, setOverview] = useState<RegistrationOverview | null>(null);
  const [error, setError] = useState("");
  const [stored, setBook] = useState<InviteRulebook | null>(null);
  const [bookError, setBookError] = useState("");
  const [pending, setPending] = useState<readonly Pending[]>([]);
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
  const loadBook = useCallback(async () => {
    setBookError("");
    try {
      setBook(await inviteRulesApi.get());
    } catch (reason) {
      setBookError(messageOf(reason));
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void load();
    void loadBook();
  }, [enabled, load, loadBook]);

  /** 没存上时把原因抛给调用的地方，由它说清楚是哪一项。 */
  const enqueue = useCallback(
    <T>(
      looks: Omit<Pending, "turn">,
      request: () => Promise<T>,
      apply: (result: T) => void,
    ): Promise<T> => {
      const mine: Pending = { turn: (turn.current += 1), ...looks };
      setSaved(false);
      setPending((list) => [...list, mine]);
      const run = queue.current.then(async () => {
        try {
          const result = await request();
          apply(result);
          if (turn.current === mine.turn) setSaved(true);
          return result;
        } finally {
          setPending((list) => list.filter((item) => item !== mine));
        }
      });
      queue.current = run.catch(() => undefined);
      return run;
    },
    [],
  );

  const save = useCallback(
    async (change: Partial<RegistrationSettings>): Promise<void> => {
      await enqueue(
        { settings: change },
        () => registrationApi.updateSettings(change),
        setOverview,
      );
    },
    [enqueue],
  );
  const saveTemplate = useCallback(
    async (id: string, name: string, terms: InviteTerms): Promise<void> => {
      await enqueue(
        { template: { id, name, terms } },
        () => inviteRulesApi.update(id, name, terms),
        setBook,
      );
    },
    [enqueue],
  );
  /** 存成新的一套，并且换上它。 */
  const addTemplate = useCallback(
    async (name: string, terms: InviteTerms): Promise<void> => {
      const known = new Set(stored?.templates.map((item) => item.id));
      const next = await enqueue({}, () => inviteRulesApi.create(name, terms), setBook);
      const made = next.templates.find((item) => !known.has(item.id));
      if (made) await save({ invite_template: made.id });
    },
    [enqueue, save, stored],
  );
  /** 自己建的删掉，内置的恢复成原样。 */
  const removeTemplate = useCallback(
    async (id: string): Promise<void> => {
      await enqueue({}, () => inviteRulesApi.remove(id), setBook);
    },
    [enqueue],
  );

  const settings = overview
    ? pending.reduce<RegistrationSettings>(
        (all, item) => ({ ...all, ...item.settings }),
        overview.settings,
      )
    : null;
  const book = stored
    ? {
        ...stored,
        templates: pending.reduce<InviteTemplate[]>(
          (all, { template }) =>
            template
              ? all.map((item) => (item.id === template.id ? { ...item, ...template } : item))
              : all,
          stored.templates,
        ),
      }
    : null;
  /** 现在用的那一套。 */
  const template =
    book && settings
      ? (book.templates.find((item) => item.id === settings.invite_template) ??
        book.templates[0] ??
        null)
      : null;
  const status: "idle" | "saving" | "saved" = pending.length ? "saving" : saved ? "saved" : "idle";

  return {
    overview,
    settings,
    error,
    book,
    bookError,
    template,
    status,
    load,
    loadBook,
    save,
    saveTemplate,
    addTemplate,
    removeTemplate,
    replace: setOverview,
  };
}

export type RegistrationState = ReturnType<typeof useRegistration>;
