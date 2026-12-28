import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { VendorIcon } from "@code-proxy/assets";
import { DataGridPagination, usePaged } from "@code-proxy/ui";
import { KeyRound, Layers, UserRound } from "@code-proxy/ui/icons";
import type { BoardMetric, BoardRow, BoardSelection, DayBoard } from "../model/board";
import { dayLabel, formatCell, formatMetric, spanTitle } from "../model/format";
import type { DaySpan } from "../model/spans";
import { windowName } from "./boardParts";

const PAGE_SIZE = 15;
/** 再多一列就写不下数字：格子换成小柱，看高低起伏。 */
const TEXT_UP_TO = 14;

/** 刻度取整：最高值和它的一半都写得短，又不让柱子矮掉一大截。 */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const scale = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 3, 4, 5, 6, 8, 10].find((n) => n * scale >= value) ?? 10;
  return step * scale;
}

/** 日期标签隔几天写一个：窄列上每列都写会叠在一起。今天总是写。 */
const labelEvery = (count: number): number =>
  count <= 7 ? 1 : count <= TEXT_UP_TO ? 2 : 5;

/**
 * 上面一排柱是每天的合计，下面每行一个账号（或用户）、每列一天。列少时写数字、颜色越深用得越多；
 * 列多时每行是一排小柱；再长的范围由 daySpans 合成一周一列。上下共用同一套列，指到哪天，那一天
 * 从上到下一起亮；指到哪一行，柱子里属于它的那一截就单独亮出来。
 */
export function DayMatrix({
  board,
  spans,
  days: dates,
  metric,
  pace,
  selection,
  onSelect,
  describe,
  onPoint,
  onLeave,
  nameOf,
  countKnown,
  resetKey,
}: {
  board: DayBoard;
  /** 每一列是哪几天。 */
  spans: readonly DaySpan[];
  /** 全部日期，写起止时用。 */
  days: string[];
  metric: BoardMetric;
  /** 匀速用完整份额度时每天该用多少；占额度时画成一条虚线。 */
  pace: number | null;
  selection: BoardSelection;
  onSelect: (selection: BoardSelection) => void;
  /** 悬停某格时提示里写什么；row 为空是整天，day 为空是这一行的整段时间。 */
  describe: (row: BoardRow | null, day: number | null) => ReactNode;
  onPoint: (anchor: HTMLElement, content: ReactNode) => void;
  onLeave: () => void;
  nameOf: (row: BoardRow) => string;
  /** 整段时间里有几天有读数。 */
  countKnown: number;
  /** 换了筛选、维度或指标就回到第一页。 */
  resetKey: string;
}) {
  const { t, i18n } = useTranslation();
  const { days, rows, totals } = board;
  const [hover, setHover] = useState<BoardSelection>({ row: null, day: null });
  const scroller = useRef<HTMLDivElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const { shown, paged, pagination } = usePaged(rows, PAGE_SIZE, resetKey);
  const scale = niceMax(Math.max(pace ?? 0, ...totals.map((value) => value ?? 0)));
  // 深浅按全部行里的最高值算，翻页时同一个颜色还是同一个量。
  const peak = useMemo(
    () =>
      rows.reduce((top, row) => row.values.reduce<number>((m, v) => Math.max(m, v ?? 0), top), 0),
    [rows],
  );
  const byWeek = days.length < dates.length;
  const known = metric === "share" ? Math.max(1, countKnown) : 1;
  const every = labelEvery(days.length);
  // 开头连续几天一个读数都没有：那时还没开始记，在空着的地方写明，免得看成没人用。
  const first = totals.findIndex((value) => value !== null);
  const unread = metric === "share" && first > 0 ? first : 0;

  // 窄屏要横着滑：先停在今天，不是停在最早那天。
  useLayoutEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [days.length]);

  // 换了范围或维度，指着的那格可能已经不存在。
  useEffect(() => setHover({ row: null, day: null }), [board]);

  const activeDay = hover.day ?? selection.day;
  const activeRow = rows.find((row) => row.id === (hover.row ?? selection.row));

  const locate = (target: EventTarget | null) => {
    const cell = (target as HTMLElement | null)?.closest<HTMLElement>("[data-day],[data-row]");
    if (!cell) return null;
    const day = cell.dataset.day === undefined ? null : Number(cell.dataset.day);
    const row = rows.find((item) => item.id === cell.dataset.row) ?? null;
    return { cell, day, row };
  };
  // 指针每换一格都会重画这里；这个函数不变，没动的行就不用跟着重画。
  const { row: pickedRow, day: pickedDay } = selection;
  const toggle = useCallback(
    (row: string | null, day: number | null) =>
      onSelect(pickedRow === row && pickedDay === day ? { row: null, day: null } : { row, day }),
    [onSelect, pickedRow, pickedDay],
  );

  return (
    <div className="ub-matrix-wrap">
      <div
        ref={scroller}
        className="ub-matrix-scroll"
        data-scrolled={scrolled || undefined}
        tabIndex={-1}
        onScroll={(event) => setScrolled(event.currentTarget.scrollLeft > 2)}
      >
        <div
          className="ub-matrix"
          data-density={days.length <= TEXT_UP_TO ? "text" : "bars"}
          style={{ "--ub-days": days.length } as CSSProperties}
          onPointerOver={(event) => {
            const hit = locate(event.target);
            if (!hit) return;
            setHover({ row: hit.row?.id ?? null, day: hit.day });
            onPoint(hit.cell, describe(hit.row, hit.day));
          }}
          onPointerLeave={() => {
            setHover({ row: null, day: null });
            onLeave();
          }}
        >
          <span
            aria-hidden="true"
            className="ub-band"
            data-on={activeDay !== null || undefined}
            style={{ "--ub-day": activeDay ?? days.length - 1 } as CSSProperties}
          />
          <table>
            <caption className="sr-only">{t(`usage_board.metric.${metric}`)}</caption>
            <thead>
              <tr className="ub-bars">
                <th scope="col">
                  <span className="sr-only">{t("usage_board.daily.who")}</span>
                  <span aria-hidden="true" className="ub-scale">
                    <span>{formatCell(metric, scale)}</span>
                    <span>{formatCell(metric, scale / 2)}</span>
                  </span>
                </th>
                {days.map((day, index) => {
                  const total = totals[index];
                  const part = activeRow ? activeRow.parts[index] : 0;
                  return (
                    <th key={day} scope="col" data-day={index}>
                      <button
                        type="button"
                        className="ub-bar"
                        data-split={activeRow !== undefined || undefined}
                        aria-pressed={selection.row === null && selection.day === index}
                        aria-label={`${spanTitle(dates, spans[index], i18n.language)}, ${total === null ? t("usage_board.no_reading") : formatMetric(metric, total)}`}
                        style={
                          {
                            "--h": total === null ? 0 : total / scale,
                            "--part": total ? Math.min(1, part / total) : 0,
                            "--ub-delay": `${Math.round((index / days.length) * 260)}ms`,
                          } as CSSProperties
                        }
                        onClick={() => toggle(null, index)}
                      >
                        <span />
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="ub-total">
                  {metric === "share"
                    ? t("usage_board.daily.per_day")
                    : t("usage_board.daily.total")}
                </th>
              </tr>
              <tr className="ub-dates" aria-hidden="true">
                <td />
                {days.map((day, index) => (
                  <td key={day} data-day={index} data-on={activeDay === index || undefined}>
                    {index === days.length - 1 ? (
                      <span className="font-medium text-sn-label2">
                        {t(byWeek ? "usage_board.last_week" : "usage_board.today")}
                      </span>
                    ) : (days.length - 1 - index) % every === 0 ? (
                      <span>{dayLabel(day, i18n.language)}</span>
                    ) : null}
                  </td>
                ))}
                <td />
              </tr>
            </thead>
            <tbody>
              {shown.map((row, index) => (
                <MatrixRow
                  key={row.id}
                  row={row}
                  index={index}
                  name={nameOf(row)}
                  metric={metric}
                  peak={peak}
                  text={days.length <= TEXT_UP_TO}
                  selectedDay={selection.row === row.id ? selection.day : null}
                  selected={selection.row === row.id}
                  known={known}
                  onToggle={toggle}
                />
              ))}
            </tbody>
          </table>
          {unread >= Math.max(3, days.length * 0.2) ? (
            <span className="ub-unread" style={{ "--ub-unread": unread } as CSSProperties}>
              {t("usage_board.daily.tracked_since", { day: dayLabel(days[unread], i18n.language) })}
            </span>
          ) : null}
          {pace === null ? null : (
            <span
              aria-hidden="true"
              className="ub-pace"
              style={{ "--h": pace / scale } as CSSProperties}
            >
              <span>{t("usage_board.daily.pace", { value: formatMetric("share", pace) })}</span>
            </span>
          )}
        </div>
      </div>
      {paged ? (
        <DataGridPagination
          {...pagination}
          pageSizeOptions={[PAGE_SIZE, 30, 50]}
          className="mt-3"
        />
      ) : null}
    </div>
  );
}

/** 深浅按 0.7 次方拉开：一两个大户在时，其余的也还分得出高低。 */
const shade = (value: number, peak: number): number => (peak > 0 ? (value / peak) ** 0.7 : 0);

const MatrixRow = memo(function MatrixRow({
  row,
  index,
  name,
  metric,
  peak,
  text,
  selected,
  selectedDay,
  known,
  onToggle,
}: {
  row: BoardRow;
  index: number;
  name: string;
  metric: BoardMetric;
  peak: number;
  text: boolean;
  selected: boolean;
  selectedDay: number | null;
  /** 占额度时合计按这么多天平均，其余指标是 1。 */
  known: number;
  onToggle: (row: string | null, day: number | null) => void;
}) {
  const { t } = useTranslation();
  const total = row.total / known;
  return (
    <tr data-selected={selected || undefined}>
      <th scope="row" data-row={row.id}>
        <button
          type="button"
          className="ub-row-name"
          aria-pressed={selected && selectedDay === null}
          onClick={() => onToggle(row.id, null)}
        >
          <RowIcon row={row} />
          <span className="min-w-0 truncate">
            {name}
            {row.window && row.id.includes("|") ? (
              <span className="text-sn-label3"> {windowName(t, row.window)}</span>
            ) : null}
          </span>
        </button>
      </th>
      {row.values.map((value, day) => (
        <td key={day} data-day={day} data-row={row.id} onClick={() => onToggle(row.id, day)}>
          <span
            className="ub-cell"
            data-none={value === null || undefined}
            data-zero={value === 0 || undefined}
            data-strong={value !== null && shade(value, peak) > 0.62 ? true : undefined}
            data-picked={selectedDay === day || undefined}
            style={
              {
                "--t": value === null ? 0 : shade(value, peak).toFixed(3),
                "--h": value === null || peak === 0 ? 0 : (value / peak).toFixed(3),
                "--ub-delay": `${Math.min(index, 10) * 18 + Math.round((day / row.values.length) * 200)}ms`,
              } as CSSProperties
            }
          >
            {text && value ? <span aria-hidden="true">{formatCell(metric, value)}</span> : null}
            {value === null ? null : <span className="sr-only">{formatMetric(metric, value)}</span>}
          </span>
        </td>
      ))}
      <td className="ub-total">{formatMetric(metric, total)}</td>
    </tr>
  );
});

export function RowIcon({ row }: { row: Pick<BoardRow, "kind" | "provider" | "id"> }) {
  if (row.kind === "account" && row.provider)
    return <VendorIcon modelId={row.provider} size={14} />;
  const Icon = row.kind === "other" ? Layers : row.id.startsWith("key:") ? KeyRound : UserRound;
  return <Icon size={14} aria-hidden="true" className="shrink-0 text-sn-label3" />;
}
