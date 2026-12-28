import type {
  DailyConsumerRow,
  DailyConsumersResponse,
  UsageBoardAccount,
  UsageBoardResponse,
  UsageBoardWindow,
} from "@code-proxy/api-client";
import type { DaySpan } from "./spans";

/**
 * 把后端的两份数据（账号每天和每个周期用了多少、谁每天用了哪个账号）折成页面要画的东西。
 *
 * 「占额度」的口径：
 * - 账号自己的格子是「占这个账号整周额度的百分比」；
 * - 一天的合计是各账号的平均（只平均那天有读数的账号），也就是「整个账号池的周额度用掉了多少」；
 * - 用户的份额按费用折算：账号那天用掉 20%，某人占那天费用的一半，就记 10%。上游只报账号的
 *   总数，不报是谁用的，所以这是估算；没有价格的模型退回按请求数折算。
 */

export type BoardMetric = "share" | "cost" | "requests" | "tokens";
export type BoardDimension = "accounts" | "consumers";

export const BOARD_METRICS: readonly BoardMetric[] = ["share", "cost", "requests", "tokens"];

/** 不属于任何账号 / 说不出是谁的那一行。 */
export const OTHER_ROW = "other";

const DAY_SECONDS = 86_400;

export interface BoardRow {
  id: string;
  kind: "account" | "consumer" | "other";
  label: string;
  hint?: string;
  provider?: string;
  /** 一个账号有几个各算各的周额度时，这一行说的是哪一个。 */
  window?: UsageBoardWindow;
  /** 每天的数；null 是那天没有读数（不是 0）。 */
  values: Array<number | null>;
  /** 每天的数在当天合计里占的那一段，和 totals 同单位。 */
  parts: number[];
  total: number;
}

export interface DayBoard {
  days: string[];
  rows: BoardRow[];
  /** 每天的合计；占额度时是平均每个账号，null 是那天没有任何读数。 */
  totals: Array<number | null>;
}

const hasUse = (window: UsageBoardWindow): boolean =>
  window.periods.some(
    (period) => (period.used_percent ?? 0) > 0 || (period.usage?.requests ?? 0) > 0,
  );

/**
 * 值得单独画一条的额度：一天以上、而且真的用过的；都没用过就只留主额度。5 小时这类短额度一天
 * 要重置好几次，画在天的刻度上只是一片竖线，留给展开后的明细表。
 */
export function laneWindows(account: UsageBoardAccount): UsageBoardWindow[] {
  const used = account.windows.filter((w) => w.window_seconds >= DAY_SECONDS && hasUse(w));
  return used.length > 0 ? used : account.windows.slice(0, 1);
}

/** 账号每天用掉的额度；有几个周额度时取当天用得最多的那个，它最先挡住请求。 */
export function accountShares(account: UsageBoardAccount, days: number): Array<number | null> {
  const lanes = laneWindows(account);
  return Array.from({ length: days }, (_, day) => {
    const known = lanes.map((w) => w.used[day]).filter((v): v is number => typeof v === "number");
    return known.length > 0 ? Math.max(...known) : null;
  });
}

const sum = (values: ReadonlyArray<number | null>): number =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

const byTotal = (a: BoardRow, b: BoardRow): number =>
  Number(a.kind === "other") - Number(b.kind === "other") ||
  b.total - a.total ||
  a.label.localeCompare(b.label);

interface UsageBook {
  days: string[];
  dayIndex: Map<string, number>;
  accounts: UsageBoardAccount[];
  bySubject: Map<string, UsageBoardAccount>;
  shares: Map<string, Array<number | null>>;
  /** 每天有读数的账号数：合计按它平均。 */
  watched: number[];
  rows: DailyConsumerRow[];
  consumers: DailyConsumersResponse["consumers"];
  /** 这一行用量占账号当天全部用量的比例。 */
  fraction: (row: DailyConsumerRow, day: number) => number;
}

/**
 * 筛过的数据，加上几份查得到的索引；下面几个函数都从它取数。keep 为空是没筛：这时不属于任何账号
 * 的用量也算进来，筛过之后只算留下的那些账号。
 */
export function openBook(
  board: UsageBoardResponse,
  consumers: DailyConsumersResponse | null,
  keep: ((account: UsageBoardAccount) => boolean) | null,
): UsageBook {
  const days = board.days;
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const accounts = keep ? board.accounts.filter(keep) : board.accounts;
  const bySubject = new Map(accounts.map((account) => [account.subject, account]));
  const shares = new Map(accounts.map((a) => [a.subject, accountShares(a, days.length)]));
  const watched = days.map(
    (_, day) => accounts.filter((a) => shares.get(a.subject)?.[day] != null).length,
  );
  const rows = (consumers?.rows ?? []).filter(
    (row) => dayIndex.has(row.day) && (!keep || (row.account ? bySubject.has(row.account) : false)),
  );

  // 分母取账号自己的合计和各行之和里大的那个：两张表各记各的，差一点点时份额不会超过 100%。
  const listed = new Map<string, { cost: number; requests: number }>();
  for (const row of rows) {
    if (!row.account) continue;
    const key = `${row.account}|${row.day}`;
    const seen = listed.get(key) ?? { cost: 0, requests: 0 };
    listed.set(key, { cost: seen.cost + row.cost, requests: seen.requests + row.requests });
  }
  const fraction = (row: DailyConsumerRow, day: number): number => {
    const account = row.account ? bySubject.get(row.account) : undefined;
    if (!account) return 0;
    const seen = listed.get(`${row.account}|${row.day}`);
    const cost = Math.max(account.daily.cost[day] ?? 0, seen?.cost ?? 0);
    if (cost > 0) return row.cost / cost;
    const requests = Math.max(account.daily.requests[day] ?? 0, seen?.requests ?? 0);
    return requests > 0 ? row.requests / requests : 0;
  };
  return {
    days,
    dayIndex,
    accounts,
    bySubject,
    shares,
    watched,
    rows,
    fraction,
    consumers: consumers?.consumers ?? [],
  };
}

/** 池子一天用掉多少：有读数的账号的平均。 */
export function poolShares(book: UsageBook): Array<number | null> {
  return book.days.map((_, day) => {
    if (book.watched[day] === 0) return null;
    return (
      sum(book.accounts.map((a) => book.shares.get(a.subject)?.[day] ?? null)) / book.watched[day]
    );
  });
}

export function accountBoard(book: UsageBook, metric: BoardMetric): DayBoard {
  const { days } = book;
  if (metric === "share") {
    const rows = book.accounts.flatMap((account) => {
      const lanes = laneWindows(account);
      return lanes.map<BoardRow>((window) => {
        const values = days.map((_, day) => window.used[day] ?? null);
        return {
          id: lanes.length > 1 ? `${account.subject}|${window.key}` : account.subject,
          kind: "account",
          label: account.name,
          provider: account.provider,
          window,
          values,
          parts: values.map((value, day) =>
            book.watched[day] ? (value ?? 0) / book.watched[day] : 0,
          ),
          total: sum(values),
        };
      });
    });
    return { days, rows: rows.sort(byTotal), totals: poolShares(book) };
  }

  const rows = book.accounts.map<BoardRow>((account) => {
    const values = days.map((_, day) => account.daily[metric][day] ?? 0);
    return {
      id: account.subject,
      kind: "account",
      label: account.name,
      provider: account.provider,
      values,
      parts: values,
      total: sum(values),
    };
  });
  // 用 API Key 接的渠道、已经删掉的账号：不在账号列表里，但钱和请求是真的。
  const rest = days.map(() => 0);
  for (const row of book.rows) {
    if (!row.account || !book.bySubject.has(row.account))
      rest[book.dayIndex.get(row.day) ?? 0] += row[metric];
  }
  if (sum(rest) > 0) {
    rows.push({
      id: OTHER_ROW,
      kind: "other",
      label: "",
      values: rest,
      parts: rest,
      total: sum(rest),
    });
  }
  return { days, rows: rows.sort(byTotal), totals: sumDays(days, rows) };
}

const sumDays = (days: string[], rows: BoardRow[]): number[] =>
  days.map((_, day) => rows.reduce((total, row) => total + row.parts[day], 0));

export function consumerBoard(book: UsageBook, metric: BoardMetric): DayBoard {
  const { days } = book;
  const names = new Map(book.consumers.map((consumer) => [consumer.key, consumer]));
  const values = new Map<string, number[]>();
  for (const row of book.rows) {
    const day = book.dayIndex.get(row.day) ?? 0;
    const key = row.consumer ?? OTHER_ROW;
    const line = values.get(key) ?? days.map(() => 0);
    if (metric !== "share") line[day] += row[metric];
    else if (row.account && book.watched[day]) {
      line[day] +=
        ((book.shares.get(row.account)?.[day] ?? 0) * book.fraction(row, day)) / book.watched[day];
    }
    values.set(key, line);
  }
  const rows = [...values].map<BoardRow>(([key, line]) => ({
    id: key,
    kind: key === OTHER_ROW ? "other" : "consumer",
    label: names.get(key)?.label || key.replace(/^[a-z]+:/, ""),
    hint: names.get(key)?.hint,
    // 那天一个账号都没有读数，就不知道谁占了多少，不能写成 0。
    values:
      metric === "share" ? line.map((value, day) => (book.watched[day] ? value : null)) : line,
    parts: line,
    total: sum(line),
  }));
  return {
    days,
    rows: rows.filter((row) => row.total > 0).sort(byTotal),
    totals: metric === "share" ? poolShares(book) : sumDays(days, rows),
  };
}

export interface BreakdownItem {
  id: string;
  kind: BoardRow["kind"];
  label: string;
  hint?: string;
  provider?: string;
  value: number;
  /** 占这份名单合计的比例，0–1。 */
  fraction: number;
}

export interface BoardSelection {
  row: string | null;
  /** 图上的第几列；一列是一天还是一周见 daySpans。 */
  day: number | null;
}

/**
 * 「另一头」是谁：看账号时列出用它的人，看用户时列出用到的账号。row 为空是全部，span 为空是整段
 * 时间。占额度时：选了账号，数是占这个账号额度的份额；没选账号的用户名单按整个池子平均；不止一天
 * 时再折成每天，和图表那一列「日均」同一个口径。
 */
export function breakdown(
  book: UsageBook,
  dimension: BoardDimension,
  metric: BoardMetric,
  picked: { row: string | null; span: DaySpan | null },
): BreakdownItem[] {
  const names = new Map(book.consumers.map((consumer) => [consumer.key, consumer]));
  const rowSubject = picked.row?.split("|")[0] ?? null;
  const { from, to } = picked.span ?? { from: 0, to: book.days.length - 1 };
  const items = new Map<string, BreakdownItem>();
  const spread =
    metric === "share"
      ? Math.max(1, book.watched.slice(from, to + 1).filter((count) => count > 0).length)
      : 1;
  for (const row of book.rows) {
    const day = book.dayIndex.get(row.day) ?? 0;
    if (day < from || day > to) continue;
    const account = row.account ? book.bySubject.get(row.account) : undefined;
    const consumerId = row.consumer ?? OTHER_ROW;
    const accountId = account?.subject ?? OTHER_ROW;
    if (rowSubject !== null && rowSubject !== (dimension === "accounts" ? accountId : consumerId))
      continue;

    let value = metric === "share" ? 0 : row[metric];
    if (metric === "share" && account) {
      value = (book.shares.get(account.subject)?.[day] ?? 0) * book.fraction(row, day);
      if (dimension === "accounts" && rowSubject === null) value /= Math.max(1, book.watched[day]);
    }
    value /= spread;
    if (value <= 0) continue;

    const id = dimension === "accounts" ? consumerId : accountId;
    const seen = items.get(id);
    if (seen) {
      seen.value += value;
      continue;
    }
    items.set(
      id,
      dimension === "accounts"
        ? {
            id,
            kind: id === OTHER_ROW ? "other" : "consumer",
            value,
            fraction: 0,
            label: names.get(id)?.label || id.replace(/^[a-z]+:/, ""),
            hint: names.get(id)?.hint,
          }
        : {
            id,
            kind: account ? "account" : "other",
            value,
            fraction: 0,
            label: account?.name ?? "",
            provider: account?.provider,
          },
    );
  }
  const list = [...items.values()].sort((a, b) => b.value - a.value);
  const total = list.reduce((acc, item) => acc + item.value, 0);
  for (const item of list) item.fraction = total > 0 ? item.value / total : 0;
  return list;
}

export interface MetricSummary {
  metric: BoardMetric;
  /** 占额度是每天的平均，其余是整段时间的合计。 */
  value: number | null;
  today: number | null;
  /** 今天之前每天平均多少：今天还没过完，不和自己比。 */
  dailyAverage: number | null;
  series: Array<number | null>;
}

export function summarize(board: DayBoard, metric: BoardMetric): MetricSummary {
  const before = board.totals.slice(0, -1).filter((v): v is number => v !== null);
  const known = board.totals.filter((v): v is number => v !== null);
  const average = (values: number[]) => (values.length > 0 ? sum(values) / values.length : null);
  return {
    metric,
    value: metric === "share" ? average(before.length > 0 ? before : known) : sum(board.totals),
    today: board.totals.at(-1) ?? null,
    dailyAverage: average(before),
    series: board.totals,
  };
}

/** 成功率，0–100；没有请求时为 null。 */
export function successRate(accounts: readonly UsageBoardAccount[]): number | null {
  const requests = sum(accounts.flatMap((a) => a.daily.requests));
  const failures = sum(accounts.flatMap((a) => a.daily.failures));
  return requests > 0 ? (1 - failures / requests) * 100 : null;
}

export type OpenBook = UsageBook;
