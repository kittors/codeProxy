import type { DayBoard } from "./board";

/** 图上的一列：从第几天到第几天（两头都算），一天一列时两头相同。 */
export interface DaySpan {
  from: number;
  to: number;
}

const WEEK = 7;
/** 超过一个月时按天画，一列只剩几个像素，数字和日期都写不下：改成一周一列。 */
const DAILY_UP_TO = 31;

/** 一周一列时从今天往回数，最后一列总是最近 7 天；凑不满的零头留给最早那一列。 */
export function daySpans(count: number): DaySpan[] {
  if (count <= DAILY_UP_TO) {
    return Array.from({ length: count }, (_, day) => ({ from: day, to: day }));
  }
  const spans: DaySpan[] = [];
  for (let to = count - 1; to >= 0; to -= WEEK) {
    spans.unshift({ from: Math.max(0, to - WEEK + 1), to });
  }
  return spans;
}

/**
 * 把每天一列的图合成每段一列，数字是这一段里平均每天多少，和「日均」那一列、上面的指标卡同一个
 * 口径。没有读数的日子不进平均；整段都没有读数才是 null。
 */
export function coarsen(board: DayBoard, spans: readonly DaySpan[]): DayBoard {
  if (spans.length === board.days.length) return board;
  const slice = <T>(values: readonly T[], span: DaySpan) => values.slice(span.from, span.to + 1);
  const known = spans.map(
    (span) => slice(board.totals, span).filter((value) => value !== null).length,
  );
  const mean = (values: ReadonlyArray<number | null>): number | null => {
    const read = values.filter((value): value is number => value !== null);
    return read.length > 0 ? read.reduce((a, b) => a + b, 0) / read.length : null;
  };
  return {
    days: spans.map((span) => board.days[span.from]),
    rows: board.rows.map((row) => ({
      ...row,
      values: spans.map((span) => mean(slice(row.values, span))),
      parts: spans.map(
        (span, index) =>
          slice(row.parts, span).reduce((a, b) => a + b, 0) / Math.max(1, known[index]),
      ),
    })),
    totals: spans.map((span) => mean(slice(board.totals, span))),
  };
}
