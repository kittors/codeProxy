import { useEffect, useState } from "react";
import { usageBoardApi, type UsageBoardAccount } from "@code-proxy/api-client";

const HISTORY_DAYS = 90;

export interface AccountHistory {
  days: string[];
  account: UsageBoardAccount;
}

/** 一个账号的完整历史。列表里那份是概要，先拿它画着，完整的到了再换。 */
export function useAccountHistory(subject: string | null, stamp: number) {
  const [state, setState] = useState<{ subject: string; history: AccountHistory | null } | null>(
    null,
  );
  useEffect(() => {
    if (!subject) return;
    const controller = new AbortController();
    usageBoardApi
      .account(subject, HISTORY_DAYS, { signal: controller.signal })
      .then((board) => {
        const account = board.accounts.find((item) => item.subject === subject);
        if (!controller.signal.aborted) {
          setState({ subject, history: account ? { days: board.days, account } : null });
        }
      })
      // 没取到也不打断：概要里已有当前范围的周期。
      .catch(() => {
        if (!controller.signal.aborted) setState({ subject, history: null });
      });
    return () => controller.abort();
  }, [subject, stamp]);
  const settled = state !== null && state.subject === subject;
  return { history: settled ? state.history : null, loading: subject !== null && !settled };
}
