import { useMemo, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type {
  UsageBoardAccount,
  UsageBoardResponse,
  UsageBoardWindow,
} from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { Card, DataGridPagination, NumberFlow, Select, StatusTag, Tag } from "@code-proxy/ui";
import { RotateCcw } from "@code-proxy/ui/icons";
import { formatRelativeTime } from "@features/pool-capacity";
import { usePaged } from "../hooks/usePaged";
import { laneWindows } from "../model/board";
import { LANE_SORTS, sortAccounts, type LaneSort } from "../model/filter";
import { dayLabel, formatCost, formatCount, formatShare } from "../model/format";
import {
  axisPercent,
  axisTicks,
  buildAxis,
  dayStartMs,
  periodBlock,
  projectedAllowance,
  type PeriodBlock,
  type TimeAxis,
} from "../model/timeline";
import { hueStyle, useTip, windowName } from "./boardParts";
import { PeriodBlockView, TodayLine } from "./PeriodBlockView";

const PAGE_SIZE = 10;

/**
 * 每个重置周期用了多少额度：一个账号一行，左边是正在跑的周期，右边是共用时间轴上的各个周期。
 * 所有账号对着同一条时间轴，哪天谁重置、谁把额度提前烧完，上下一比就看得出来。点进去看单个账号。
 */
export function PeriodsCard({
  board,
  accounts,
  nowMs,
  hue,
  nameOf,
  sort,
  onSort,
  onOpen,
  resetKey,
}: {
  board: UsageBoardResponse;
  accounts: UsageBoardAccount[];
  nowMs: number;
  hue: string;
  nameOf: (name: string) => string;
  sort: LaneSort;
  onSort: (sort: LaneSort) => void;
  onOpen: (subject: string, period?: string) => void;
  /** 筛选变了就回到第一页。 */
  resetKey: string;
}) {
  const { t, i18n } = useTranslation();
  const tip = useTip();
  const sorted = useMemo(() => sortAccounts(accounts, sort), [accounts, sort]);
  const { shown, paged, pagination } = usePaged(sorted, PAGE_SIZE, `${resetKey}|${sort}`);
  // 时间轴按全部账号定，翻页时刻度不跟着变。
  const axis = useMemo(
    () => buildAxis(board.days, accounts.flatMap(laneWindows), nowMs),
    [accounts, board.days, nowMs],
  );
  const ticks = axisTicks(axis, board.days);

  return (
    <Card bodyClassName="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="min-w-0 flex-1 basis-72 text-sm text-sn-label3">
          {t("usage_board.periods.desc")}
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
          <Legend />
          <Select
            fullWidth={false}
            className="min-w-40"
            value={sort}
            onChange={(value) => onSort(value as LaneSort)}
            aria-label={t("usage_board.sort_aria")}
            options={LANE_SORTS.map((value) => ({ value, label: t(`usage_board.sort.${value}`) }))}
          />
        </div>
      </div>
      <div className="ub-periods" style={hueStyle(hue)}>
        <div className="ub-lane ub-axis" aria-hidden="true">
          <div className="ub-timeline">
            {ticks.map((day, index) => {
              const today = index === ticks.length - 1;
              const left = axisPercent(axis, today ? axis.nowMs : dayStartMs(day));
              return (
                <span
                  key={day}
                  className="ub-tick"
                  data-today={today || undefined}
                  data-edge={left < 2 || undefined}
                  style={{ left: `${left}%` }}
                >
                  {today ? t("usage_board.today") : dayLabel(day, i18n.language)}
                </span>
              );
            })}
          </div>
        </div>
        {shown.map((account, index) => (
          <AccountLanes
            key={account.subject}
            account={account}
            index={index}
            axis={axis}
            name={nameOf(account.name)}
            onOpen={onOpen}
            onPoint={tip.show}
            onLeave={tip.hide}
          />
        ))}
      </div>
      {paged ? <DataGridPagination {...pagination} pageSizeOptions={[10, 20, 50]} /> : null}
      {tip.bubble}
    </Card>
  );
}

function Legend() {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sn-label3">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="ub-key-now" />
        {t("usage_board.periods.legend_now")}
      </li>
      <li className="flex items-center gap-1.5">
        <RotateCcw size={12} aria-hidden="true" />
        {t("usage_board.early")}
      </li>
    </ul>
  );
}

function AccountLanes({
  account,
  index,
  axis,
  name,
  onOpen,
  onPoint,
  onLeave,
}: {
  account: UsageBoardAccount;
  index: number;
  axis: TimeAxis;
  name: string;
  onOpen: (subject: string, period?: string) => void;
  onPoint: (anchor: HTMLElement, content: ReactNode) => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const windows = laneWindows(account);
  // 没有任何额度窗口的账号也留一行：它在用，只是上游没报过额度。
  const lanes: Array<UsageBoardWindow | null> = windows.length > 0 ? windows : [null];
  return (
    <section className="ub-account" aria-label={name}>
      {lanes.map((window, line) => {
        const blocks = (window?.periods ?? []).map((period) => periodBlock(period, axis.nowMs));
        return (
          <div key={window?.key ?? "none"} className="ub-lane">
            <div className="ub-lane-name">
              {line === 0 ? (
                <button
                  type="button"
                  className="ub-lane-open"
                  aria-haspopup="dialog"
                  onClick={() => onOpen(account.subject)}
                >
                  <VendorIcon modelId={account.provider} size={16} />
                  <span className="min-w-0 truncate text-sm font-medium">{name}</span>
                </button>
              ) : null}
              <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 pl-6 text-xs leading-4 text-sn-label3">
                {window ? <span className="line-clamp-2">{windowName(t, window)}</span> : null}
                {line === 0 && account.plan ? <Tag size="compact">{account.plan}</Tag> : null}
                {line === 0 && account.disabled ? (
                  <StatusTag tone="neutral">{t("usage_board.disabled")}</StatusTag>
                ) : null}
              </span>
            </div>
            <RunningPeriod block={blocks.at(-1)} nowMs={axis.nowMs} />
            <div className="ub-timeline" data-testid="usage-timeline">
              {blocks.map((block, at) => (
                <PeriodBlockView
                  key={block.id}
                  block={block}
                  axis={axis}
                  accountName={name}
                  delayMs={Math.min(index, 8) * 45 + at * 70}
                  onPoint={onPoint}
                  onLeave={onLeave}
                  onOpen={() => onOpen(account.subject, `${window?.key}|${block.id}`)}
                />
              ))}
              <TodayLine axis={axis} />
            </div>
          </div>
        );
      })}
    </section>
  );
}

/** 正在跑的周期：用了几成、折合多少钱、还有多久重置。竖线是时间走到了哪，填充超过它就是用得偏快。 */
function RunningPeriod({ block, nowMs }: { block: PeriodBlock | undefined; nowMs: number }) {
  const { t, i18n } = useTranslation();
  if (!block || !block.running || block.used === null) {
    return <p className="ub-running text-xs text-sn-label3">{t("usage_board.no_running")}</p>;
  }
  const elapsed = Math.min(1, Math.max(0, (nowMs - block.startMs) / (block.dueMs - block.startMs)));
  const whole = projectedAllowance(block);
  return (
    <div className="ub-running">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="ub-running-share" data-tone={block.tone}>
            <NumberFlow value={block.used} format={formatShare} />
          </span>
          <span className="truncate text-xs text-sn-label3">{t("usage_board.used")}</span>
        </span>
        <span className="shrink-0 text-xs text-sn-label3">
          {t("usage_board.resets", { when: formatRelativeTime(block.dueMs, nowMs, i18n.language) })}
        </span>
      </div>
      <div
        className="ub-gauge"
        data-tone={block.tone}
        role="img"
        aria-label={t("usage_board.pace_aria", {
          used: formatShare(block.used),
          elapsed: formatShare(elapsed * 100),
        })}
        style={{ "--ub-elapsed": `${elapsed * 100}%` } as CSSProperties}
      >
        <span style={{ width: `${block.used}%` }} />
      </div>
      <div className="flex items-baseline justify-between gap-3 text-xs text-sn-label2 tabular-nums">
        <span className="truncate">
          {block.usage
            ? t("usage_board.cost_and_requests", {
                cost: formatCost(block.usage.cost),
                requests: formatCount(block.usage.requests),
              })
            : null}
        </span>
        {whole === null ? null : (
          <span className="shrink-0 text-sn-label3">
            {t("usage_board.whole_about", { cost: formatCost(whole) })}
          </span>
        )}
      </div>
    </div>
  );
}
