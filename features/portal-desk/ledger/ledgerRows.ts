import { describeRequestLogClient, type RequestLogsRow } from "@features/request-log-viewer";
import type { TFunction } from "i18next";
import { localDayKey } from "../shell/deskTime";

export interface LedgerDay {
  key: string;
  atMs: number;
  rows: RequestLogsRow[];
}

/** 按本地日期分组，保持原来的顺序（新的在前）。 */
export function groupByDay(rows: readonly RequestLogsRow[]): LedgerDay[] {
  const days: LedgerDay[] = [];
  for (const row of rows) {
    const key = Number.isFinite(row.timestampMs) ? localDayKey(row.timestampMs) : "unknown";
    const last = days[days.length - 1];
    if (last?.key === key) last.rows.push(row);
    else days.push({ key, atMs: row.timestampMs, rows: [row] });
  }
  return days;
}

export interface PromptUse {
  /** 整个提示的大小，含读缓存的部分。 */
  prompt: number;
  /** 从缓存读的；不知道时是 null，不能写成 0。 */
  cacheRead: number | null;
  cacheWrite: number | null;
}

export function promptUse(row: RequestLogsRow): PromptUse {
  const prompt = row.promptTokens ?? row.inputTokens;
  if (row.cacheUse.kind === "known") {
    return { prompt, cacheRead: row.cacheUse.readTokens, cacheWrite: row.cacheUse.writeTokens };
  }
  if (row.cacheUse.kind === "legacy") return { prompt, cacheRead: row.cacheUse.cachedTokens, cacheWrite: null };
  return { prompt, cacheRead: null, cacheWrite: null };
}

/** 缓存命中占整个提示的比例；算不出或没命中时是 null。 */
export function cacheShare(use: PromptUse): number | null {
  if (!use.cacheRead || use.prompt <= 0) return null;
  return Math.min(1, use.cacheRead / use.prompt);
}

export function clientLabel(row: RequestLogsRow, t: TFunction): string {
  const client = describeRequestLogClient(row.clientName);
  if (!client) return t("request_logs.agent_unknown");
  return client.labelKey ? t(client.labelKey) : client.label;
}

/** 首字与生成两段；没有首字时间（非流式）时整段都是等待。 */
export function timing(row: RequestLogsRow): { total: number; first: number | null } {
  const total = Math.max(0, row.latencyMs ?? 0);
  const first = row.firstTokenMs ?? 0;
  return { total, first: first > 0 && first <= total ? first : null };
}
