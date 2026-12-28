import type { UsageBoardAccount } from "@code-proxy/api-client";
import { OTHER_ROW, poolShares, type BoardDimension, type BoardRow, type OpenBook } from "./board";
import type { DaySpan } from "./spans";

export interface DayFacts {
  share: number | null;
  requests: number;
  failures: number;
  tokens: number;
  cost: number;
}

/** 一段时间里的数字：占额度是有读数那几天的平均，其余是合计。row 为空是全部，span 为空是整段。 */
export function rangeFacts(
  book: OpenBook,
  dimension: BoardDimension,
  row: BoardRow | null,
  span: DaySpan | null = null,
): DayFacts {
  const from = span?.from ?? 0;
  const days = book.days
    .slice(from, (span?.to ?? book.days.length - 1) + 1)
    .map((_, index) => dayFacts(book, dimension, row, from + index));
  const shares = days
    .map((facts) => facts.share)
    .filter((share): share is number => share !== null);
  const total = (key: Exclude<keyof DayFacts, "share">) =>
    days.reduce((acc, facts) => acc + facts[key], 0);
  return {
    share: shares.length > 0 ? shares.reduce((a, b) => a + b, 0) / shares.length : null,
    requests: total("requests"),
    failures: total("failures"),
    tokens: total("tokens"),
    cost: total("cost"),
  };
}

/** 一格背后的全部数字，给悬停提示用：不管当前看的是哪个指标，几样都列出来。row 为空是整天。 */
export function dayFacts(
  book: OpenBook,
  dimension: BoardDimension,
  row: BoardRow | null,
  day: number,
): DayFacts {
  const facts: DayFacts = { share: null, requests: 0, failures: 0, tokens: 0, cost: 0 };
  const add = (from: Omit<DayFacts, "share">) => {
    facts.requests += from.requests;
    facts.failures += from.failures;
    facts.tokens += from.tokens;
    facts.cost += from.cost;
  };
  const addAccount = (account: UsageBoardAccount) =>
    add({
      requests: account.daily.requests[day] ?? 0,
      failures: account.daily.failures[day] ?? 0,
      tokens: account.daily.tokens[day] ?? 0,
      cost: account.daily.cost[day] ?? 0,
    });

  if (dimension === "accounts") {
    const subject = row?.id.split("|")[0] ?? "";
    const account = book.bySubject.get(subject);
    if (row === null) {
      facts.share = poolShares(book)[day];
      book.accounts.forEach(addAccount);
    } else if (account) {
      facts.share = row.window ? row.values[day] : (book.shares.get(subject)?.[day] ?? null);
      addAccount(account);
      return facts;
    }
    for (const entry of book.rows) {
      const listed = entry.account ? book.bySubject.has(entry.account) : false;
      if (!listed && book.dayIndex.get(entry.day) === day) add(entry);
    }
    return facts;
  }

  if (row === null) facts.share = poolShares(book)[day];
  for (const entry of book.rows) {
    if (book.dayIndex.get(entry.day) !== day) continue;
    if (row !== null && (entry.consumer ?? OTHER_ROW) !== row.id) continue;
    add(entry);
    if (row !== null && entry.account && book.watched[day] > 0) {
      const used = book.shares.get(entry.account)?.[day] ?? 0;
      facts.share = (facts.share ?? 0) + (used * book.fraction(entry, day)) / book.watched[day];
    }
  }
  return facts;
}
