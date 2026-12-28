import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, EmptyState, SegmentedControl } from "@code-proxy/ui";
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
import { rangeFacts } from "../model/facts";
import { formatCost, formatCount, formatShare, formatSuccess, spanTitle } from "../model/format";
import { coarsen, daySpans } from "../model/spans";
import { whoTable } from "../model/whoTable";
import { TipFacts, hueStyle, metricHue, useTip, windowName, type TipRow } from "./boardParts";
import { DayMatrix } from "./DayMatrix";
import { MetricStrip } from "./MetricStrip";
import { WhoDialog } from "./WhoDialog";
import { WhoPanel } from "./WhoPanel";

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
  const [listing, setListing] = useState(false);

  const board = useMemo(
    () => (dimension === "accounts" ? boards[metric] : consumerBoard(book, metric)),
    [boards, book, dimension, metric],
  );
  const spans = useMemo(() => daySpans(board.days.length), [board.days.length]);
  const byWeek = spans.length < board.days.length;
  const chart = useMemo(() => coarsen(board, spans), [board, spans]);
  // 换了服务商或指标后，选中的那一行可能已经不在：回到「全部」，不留一个看不见的筛选。
  const row = board.rows.find((item) => item.id === selection.row) ?? null;
  const picked: BoardSelection = {
    row: row?.id ?? null,
    day: selection.day !== null && selection.day < spans.length ? selection.day : null,
  };
  const span = picked.day === null ? null : spans[picked.day];
  const items = useMemo(
    () => breakdown(book, dimension, metric, { row: picked.row, span }),
    [book, dimension, metric, picked.row, span],
  );
  const roster = useMemo(
    () => (listing ? whoTable(book, dimension, metric, { row: picked.row, span }) : []),
    [listing, book, dimension, metric, picked.row, span],
  );

  const labelOf = (item: Pick<BoardRow, "kind" | "label" | "id">) =>
    item.kind === "other"
      ? dimension === "accounts"
        ? t("usage_board.other_channels")
        : t("usage_board.unnamed_caller")
      : nameOf(item.label);
  const labelOfItem = useCallback(
    (item: Pick<BreakdownItem, "kind" | "label">) =>
      item.kind === "other"
        ? dimension === "accounts"
          ? t("usage_board.unnamed_caller")
          : t("usage_board.other_channels")
        : nameOf(item.label),
    [dimension, nameOf, t],
  );
  /** 从名单里点一个：换到它那一头，看它用了哪些账号（或谁在用它）。 */
  const pivot = (item: Pick<BreakdownItem, "id" | "kind">) => {
    if (item.kind === "other") return;
    const other = dimension === "accounts" ? "consumers" : "accounts";
    // 一个账号有几个周额度时，图上是几行：选它的第一行。
    const target =
      other === "consumers"
        ? item.id
        : boards[metric].rows.find((entry) => entry.id.split("|")[0] === item.id)?.id;
    setDimension(other);
    setSelection({ row: target ?? null, day: picked.day });
    setListing(false);
  };

  // 匀速线只在大家的主额度都是一周一轮时才有意义。
  const weekly =
    book.accounts.length > 0 &&
    book.accounts.every((account) =>
      laneWindows(account).every((window) => window.window_seconds === WEEK_SECONDS),
    );
  const hue = metricHue(metric, isDark);

  const describe = (target: BoardRow | null, day: number | null) => {
    if (!target && day === null) return null;
    // 图上的行可能是一周一格的平均，数字要从每天的那份里取。
    const source = target ? (board.rows.find((item) => item.id === target.id) ?? null) : null;
    const facts = rangeFacts(book, dimension, source, day === null ? null : spans[day]);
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
        : spanTitle(board.days, spans[day], i18n.language);
    const several = target?.window && target.id.includes("|") ? windowName(t, target.window) : null;
    return (
      <TipFacts
        title={target ? labelOf(target) : date}
        subtitle={target ? [several, date].filter(Boolean).join(", ") : undefined}
        rows={rows}
        note={
          facts.share === null && facts.requests > 0 && target?.kind !== "other"
            ? t(day === null || byWeek ? "usage_board.no_reading" : "usage_board.no_reading_note")
            : dimension === "consumers" && target
              ? t("usage_board.estimate_note")
              : undefined
        }
      />
    );
  };

  const who = t(
    dimension === "accounts" ? "usage_board.breakdown.consumers" : "usage_board.breakdown.accounts",
  );
  const scope = [
    row
      ? labelOf(row)
      : t(
          dimension === "accounts"
            ? "usage_board.breakdown.all_accounts"
            : "usage_board.breakdown.all_consumers",
        ),
    span
      ? spanTitle(board.days, span, i18n.language)
      : t("usage_board.breakdown.last_days", { count: board.days.length }),
  ];

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="min-w-0 flex-1 basis-72 text-sm text-sn-label3">
          {t(
            dimension === "accounts"
              ? "usage_board.daily.desc_accounts"
              : "usage_board.daily.desc_consumers",
          )}
          {byWeek ? <span>{t("usage_board.daily.by_week")}</span> : null}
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
          title={t("usage_board.daily.empty")}
          description={t("usage_board.daily.empty_desc")}
        />
      ) : (
        <div className={canSeeConsumers ? "ub-daily" : undefined} style={hueStyle(hue)}>
          <DayMatrix
            board={chart}
            spans={spans}
            days={board.days}
            countKnown={board.totals.filter((value) => value !== null).length}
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
            <WhoPanel
              items={items}
              metric={metric}
              title={who}
              scope={scope}
              unit={
                metric !== "share"
                  ? undefined
                  : span && span.from === span.to
                    ? t("usage_board.metric.share")
                    : t("usage_board.breakdown.share_per_day")
              }
              pickHint={t(
                dimension === "accounts"
                  ? "usage_board.breakdown.pick_consumer"
                  : "usage_board.breakdown.pick_account",
              )}
              nameOf={labelOfItem}
              onPick={pivot}
              onList={() => setListing(true)}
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
      <WhoDialog
        open={listing}
        onClose={() => setListing(false)}
        rows={roster}
        metric={metric}
        title={who}
        scope={scope.join(", ")}
        hue={hue}
        nameOf={labelOfItem}
        onPick={pivot}
      />
    </Card>
  );
}
