import { useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  EmptyState,
  NumberFlow,
  SegmentedControl,
  useScrollFade,
} from "@code-proxy/ui";
import { Gauge, RotateCcw, X } from "@code-proxy/ui/icons";
import {
  BOARD_METRICS,
  accountBoard,
  breakdown,
  consumerBoard,
  laneWindows,
  successRate,
  summarize,
  type BoardDimension,
  type BoardMetric,
  type BoardRow,
  type BoardSelection,
  type BreakdownItem,
  type MetricSummary,
  type OpenBook,
} from "../model/board";
import { dayFacts, rangeFacts } from "../model/facts";
import {
  dayTitle,
  formatCost,
  formatCount,
  formatMetric,
  formatShare,
  formatSuccess,
} from "../model/format";
import { TipFacts, hueStyle, metricHue, useTip, windowName, type TipRow } from "./boardParts";
import { DayMatrix, RowIcon } from "./DayMatrix";
import { MetricStrip } from "./MetricStrip";

const NOTHING: BoardSelection = { row: null, day: null };
const WEEK_SECONDS = 604_800;

/** 每天用了多少：四个指标、按账号或按用户、点开看另一头是谁。 */
export function DailyCard({
  book,
  isDark,
  canSeeConsumers,
  nameOf,
  onOpen,
  resetKey,
}: {
  book: OpenBook;
  isDark: boolean;
  canSeeConsumers: boolean;
  nameOf: (name: string) => string;
  /** 打开单个账号的详情。 */
  onOpen: (subject: string) => void;
  /** 筛选变了就回到第一页。 */
  resetKey: string;
}) {
  const { t, i18n } = useTranslation();
  const tip = useTip();
  const boards = useMemo(
    () =>
      Object.fromEntries(BOARD_METRICS.map((key) => [key, accountBoard(book, key)])) as Record<
        BoardMetric,
        ReturnType<typeof accountBoard>
      >,
    [book],
  );
  const summaries = useMemo(
    () =>
      Object.fromEntries(BOARD_METRICS.map((key) => [key, summarize(boards[key], key)])) as Record<
        BoardMetric,
        MetricSummary
      >,
    [boards],
  );
  const [pickedMetric, setPickedMetric] = useState<BoardMetric | null>(null);
  // 刚升级、还没读到过额度时先看费用，不拿一张空图迎接人。
  const metric = pickedMetric ?? (summaries.share.value === null ? "cost" : "share");
  const [pickedDimension, setDimension] = useState<BoardDimension>("accounts");
  const dimension = canSeeConsumers ? pickedDimension : "accounts";
  const [selection, setSelection] = useState<BoardSelection>(NOTHING);

  const board = useMemo(
    () => (dimension === "accounts" ? boards[metric] : consumerBoard(book, metric)),
    [boards, book, dimension, metric],
  );
  // 换了服务商或指标后，选中的那一行可能已经不在：回到「全部」，不留一个看不见的筛选。
  const row = board.rows.find((item) => item.id === selection.row) ?? null;
  const picked: BoardSelection = {
    row: row?.id ?? null,
    day: selection.day !== null && selection.day < board.days.length ? selection.day : null,
  };
  const items = useMemo(
    () => breakdown(book, dimension, metric, { row: picked.row, day: picked.day }),
    [book, dimension, metric, picked.row, picked.day],
  );

  const labelOf = (item: Pick<BoardRow, "kind" | "label" | "id">) =>
    item.kind === "other"
      ? dimension === "accounts"
        ? t("usage_board.other_channels")
        : t("usage_board.unnamed_caller")
      : nameOf(item.label);
  const labelOfItem = (item: BreakdownItem) =>
    item.kind === "other"
      ? dimension === "accounts"
        ? t("usage_board.unnamed_caller")
        : t("usage_board.other_channels")
      : nameOf(item.label);

  // 匀速线只在大家的主额度都是一周一轮时才有意义。
  const weekly =
    book.accounts.length > 0 &&
    book.accounts.every((account) =>
      laneWindows(account).every((window) => window.window_seconds === WEEK_SECONDS),
    );
  const hue = metricHue(metric, isDark);

  const describe = (target: BoardRow | null, day: number | null) => {
    const facts =
      day !== null
        ? dayFacts(book, dimension, target, day)
        : target
          ? rangeFacts(book, dimension, target)
          : null;
    if (!facts) return null;
    const rows: TipRow[] = [];
    if (facts.share !== null) {
      rows.push({
        label:
          target === null || dimension === "consumers"
            ? t("usage_board.share_of_pool")
            : t("usage_board.share_of_account"),
        value: formatShare(facts.share),
      });
    }
    rows.push(
      { label: t("usage_board.metric.cost"), value: formatCost(facts.cost) },
      { label: t("usage_board.metric.requests"), value: formatCount(facts.requests) },
    );
    if (facts.requests > 0) {
      rows.push({
        label: t("usage_board.success_rate"),
        value: formatSuccess(facts.requests, facts.failures),
      });
    }
    rows.push({ label: t("usage_board.metric.tokens"), value: formatCount(facts.tokens) });
    const date =
      day === null
        ? t("usage_board.breakdown.last_days", { count: board.days.length })
        : dayTitle(board.days[day], i18n.language);
    const several = target?.window && target.id.includes("|") ? windowName(t, target.window) : null;
    return (
      <TipFacts
        title={target ? labelOf(target) : date}
        subtitle={target ? [several, date].filter(Boolean).join(", ") : undefined}
        rows={rows}
        note={
          facts.share === null && facts.requests > 0 && target?.kind !== "other"
            ? t(day === null ? "usage_board.no_reading" : "usage_board.no_reading_note")
            : dimension === "consumers" && target
              ? t("usage_board.estimate_note")
              : undefined
        }
      />
    );
  };

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="min-w-0 flex-1 basis-72 text-sm text-sn-label3">
          {t(
            dimension === "accounts"
              ? "usage_board.daily.desc_accounts"
              : "usage_board.daily.desc_consumers",
          )}
        </p>
        {canSeeConsumers ? (
          <SegmentedControl
            size="sm"
            ariaLabel={t("usage_board.dimension_aria")}
            value={dimension}
            onChange={(value) => {
              setDimension(value);
              setSelection(NOTHING);
            }}
            options={[
              { value: "accounts", label: t("usage_board.by_account") },
              { value: "consumers", label: t("usage_board.by_consumer") },
            ]}
          />
        ) : null}
      </div>
      <MetricStrip
        summaries={summaries}
        metric={metric}
        onMetric={setPickedMetric}
        successRate={successRate(book.accounts)}
        isDark={isDark}
      />
      {board.rows.length === 0 ? (
        <EmptyState
          icon={<Gauge size={20} aria-hidden="true" />}
          title={t("usage_board.daily.empty")}
          description={t("usage_board.daily.empty_desc")}
        />
      ) : (
        <div className={canSeeConsumers ? "ub-daily" : undefined} style={hueStyle(hue)}>
          <DayMatrix
            board={board}
            metric={metric}
            pace={metric === "share" && weekly ? 100 / 7 : null}
            selection={picked}
            onSelect={setSelection}
            describe={describe}
            onPoint={tip.show}
            onLeave={tip.hide}
            nameOf={labelOf}
            resetKey={`${resetKey}|${dimension}|${metric}`}
          />
          {canSeeConsumers ? (
            <Breakdown
              items={items}
              metric={metric}
              title={t(
                dimension === "accounts"
                  ? "usage_board.breakdown.consumers"
                  : "usage_board.breakdown.accounts",
              )}
              scope={[
                row
                  ? labelOf(row)
                  : t(
                      dimension === "accounts"
                        ? "usage_board.breakdown.all_accounts"
                        : "usage_board.breakdown.all_consumers",
                    ),
                picked.day === null
                  ? t("usage_board.breakdown.last_days", { count: board.days.length })
                  : dayTitle(board.days[picked.day], i18n.language),
              ]}
              unit={
                metric !== "share"
                  ? undefined
                  : picked.day === null
                    ? t("usage_board.breakdown.share_per_day")
                    : t("usage_board.metric.share")
              }
              nameOf={labelOfItem}
              onOpen={
                dimension === "accounts" && row?.kind === "account"
                  ? () => onOpen(row.id.split("|")[0])
                  : undefined
              }
              onClear={
                picked.row !== null || picked.day !== null ? () => setSelection(NOTHING) : undefined
              }
            />
          ) : null}
        </div>
      )}
      {tip.bubble}
    </Card>
  );
}

const TOP = 8;

/** 选中的账号（或日期）是谁用的；没选时是全部。条长按第一名归一，后面写数值和占比。 */
function Breakdown({
  items,
  metric,
  title,
  scope,
  unit,
  nameOf,
  onOpen,
  onClear,
}: {
  items: BreakdownItem[];
  metric: BoardMetric;
  title: string;
  scope: string[];
  /** 占额度时数字本身已经是百分比，写明是什么的百分比，后面不再跟一个占比。 */
  unit?: string;
  nameOf: (item: BreakdownItem) => string;
  /** 选中的是一个账号时，去看它每个重置周期用了多少。 */
  onOpen?: () => void;
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const list = useScrollFade<HTMLOListElement>({ enabled: all });
  const shown = all ? items : items.slice(0, TOP);
  const top = items[0]?.value ?? 0;
  return (
    <aside className="ub-breakdown" aria-live="polite">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-sn-label">{title}</h4>
        {onClear ? (
          <Button size="sm" variant="ghost" onClick={onClear}>
            <X size={14} aria-hidden="true" />
            {t("usage_board.breakdown.clear")}
          </Button>
        ) : null}
      </div>
      <p className="mb-3 flex flex-wrap gap-x-2 text-xs text-sn-label3">
        {scope.map((text) => (
          <span key={text} className="min-w-0 truncate">
            {text}
          </span>
        ))}
        {unit ? <span className="ml-auto">{unit}</span> : null}
      </p>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-sn-label3">
          {t("usage_board.breakdown.empty")}
        </p>
      ) : (
        <ol ref={list.ref} className={all ? "ub-share-list space-y-3" : "space-y-3"}>
          {shown.map((item) => (
            <li key={item.id} className="ub-share-row">
              <span className="flex items-center gap-2 text-xs">
                <RowIcon row={item} />
                <span className="min-w-0 flex-1 truncate text-sn-label" title={item.hint}>
                  {nameOf(item)}
                </span>
                <span className="font-semibold text-sn-label tabular-nums">
                  <NumberFlow value={item.value} format={(value) => formatMetric(metric, value)} />
                </span>
                {unit ? null : (
                  <span className="w-9 text-right text-sn-label3 tabular-nums">
                    {formatShare(item.fraction * 100)}
                  </span>
                )}
              </span>
              <span aria-hidden="true" className="ub-share-bar">
                <span style={{ "--w": top > 0 ? item.value / top : 0 } as CSSProperties} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {items.length > TOP || onOpen ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onOpen ? (
            <Button size="sm" variant="secondary" onClick={onOpen}>
              <RotateCcw size={14} aria-hidden="true" />
              {t("usage_board.open_periods")}
            </Button>
          ) : null}
          {items.length > TOP ? (
            <Button size="sm" variant="ghost" onClick={() => setAll((value) => !value)}>
              {all
                ? t("usage_board.daily.fewer")
                : t("usage_board.daily.all_rows", { count: items.length })}
            </Button>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
}
