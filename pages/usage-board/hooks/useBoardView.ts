import { useCallback, useDeferredValue, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ACCOUNT_STATES, LANE_SORTS, type BoardFilter } from "../model/filter";

export const RANGES = ["7", "14", "30", "90"] as const;
export type Range = (typeof RANGES)[number];
export const BOARD_TABS = ["daily", "periods"] as const;
export type BoardTab = (typeof BOARD_TABS)[number];

const oneOf = <T extends string>(list: readonly T[], value: string | null, fallback: T): T =>
  list.find((item) => item === value) ?? fallback;

/** 看的是哪一屏，都写在地址栏里：链接发给别人，看到的是同一个标签、同一组账号。 */
export function useBoardView() {
  const [params, setParams] = useSearchParams();
  const patch = useCallback(
    (values: Record<string, string>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  // 地址栏的更新晚一拍才到，输入框不能等它，不然打字会跳光标。
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const filter: BoardFilter = {
    query,
    provider: params.get("provider") ?? "",
    plan: params.get("plan") ?? "",
    state: ACCOUNT_STATES.find((item) => item === params.get("state")) ?? "",
  };
  return {
    range: oneOf(RANGES, params.get("days"), "14"),
    tab: oneOf(BOARD_TABS, params.get("tab"), "daily"),
    sort: oneOf(LANE_SORTS, params.get("sort"), "used"),
    account: params.get("account") ?? "",
    pick: params.get("period") ?? "",
    filter,
    deferredQuery: useDeferredValue(query),
    setRange: (range: Range) => patch({ days: range === "14" ? "" : range }),
    setTab: (tab: BoardTab) => patch({ tab: tab === "daily" ? "" : tab }),
    setSort: (sort: string) => patch({ sort: sort === "used" ? "" : sort }),
    openAccount: (account: string, period = "") => patch({ account, period }),
    closeAccount: () => patch({ account: "", period: "" }),
    setFilter: ({ query: q, ...rest }: Partial<BoardFilter>) => {
      if (q !== undefined) setQuery(q);
      patch({ ...rest, ...(q === undefined ? null : { q: q.trim() }) });
    },
  };
}
