import {
  BOARD_METRICS,
  breakdown,
  type BoardDimension,
  type BoardMetric,
  type BreakdownItem,
  type OpenBook,
} from "./board";
import type { DaySpan } from "./spans";

export interface WhoRow extends Omit<BreakdownItem, "value"> {
  /** 四个指标各是多少；占额度时不知道就是 null，不写成 0。 */
  amounts: Record<BoardMetric, number | null>;
}

/** 完整名单：每个人四个指标都列出来，占比按眼下看的那个指标算，顺序也跟它走。 */
export function whoTable(
  book: OpenBook,
  dimension: BoardDimension,
  metric: BoardMetric,
  picked: { row: string | null; span: DaySpan | null },
): WhoRow[] {
  const rows = new Map<string, WhoRow>();
  for (const key of [metric, ...BOARD_METRICS.filter((item) => item !== metric)]) {
    for (const { value, fraction, ...item } of breakdown(book, dimension, key, picked)) {
      const row = rows.get(item.id) ?? {
        ...item,
        fraction: key === metric ? fraction : 0,
        amounts: { share: null, cost: 0, requests: 0, tokens: 0 },
      };
      row.amounts[key] = value;
      rows.set(item.id, row);
    }
  }
  return [...rows.values()];
}
