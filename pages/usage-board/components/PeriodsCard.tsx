import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type {
  UsageBoardAccount,
  UsageBoardResponse,
  UsageBoardWindow,
} from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { Card, EmptyState, NumberFlow, StatusTag, Tag } from "@code-proxy/ui";
import { ChevronDown, Gauge, RotateCcw } from "@code-proxy/ui/icons";
import { formatRelativeTime } from "@features/pool-capacity";
import { laneWindows } from "../model/board";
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
import { Unfold, hueStyle, useTip, windowName } from "./boardParts";
import { PeriodBlockView } from "./PeriodBlockView";
import { PeriodTable } from "./PeriodTable";

/**
 * 每个重置周期用了多少额度：一个账号一行，左边是正在跑的周期，右边是共用时间轴上的各个周期。
 * 所有账号对着同一条时间轴，哪天谁重置、谁把额度提前烧完，上下一比就看得出来。
 */
export function PeriodsCard({
  board,
  accounts,
  nowMs,
  hue,
  nameOf,
}: {
  board: UsageBoardResponse;
  accounts: UsageBoardAccount[];
  nowMs: number;
  hue: string;
  nameOf: (name: string) => string;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const tip = useTip();
  const lanes = useMemo(
    () => accounts.map((account) => ({ account, windows: laneWindows(account) })),
    [accounts],
  );
  const axis = useMemo(
    () =>
      buildAxis(
        board.days,
        lanes.flatMap((lane) => lane.windows),
        nowMs,
      ),
    [board.days, lanes, nowMs],
  );
  const ticks = axisTicks(axis, board.days);

  return (
    <Card
      title={t("usage_board.periods.title")}
      description={t("usage_board.periods.desc")}
      actions={<Legend />}
    >
      {accounts.length === 0 ? (
        <EmptyState
          icon={<Gauge size={20} aria-hidden="true" />}
          title={t("usage_board.no_accounts")}
          description={t("usage_board.no_accounts_desc")}
        />
      ) : (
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
          {lanes.map(({ account, windows }, index) => (
            <AccountLanes
              key={account.subject}
              account={account}
              windows={windows}
              index={index}
              axis={axis}
              name={nameOf(account.name)}
              open={open === account.subject}
              onToggle={() => setOpen((now) => (now === account.subject ? null : account.subject))}
              onPoint={tip.show}
              onLeave={tip.hide}
            />
          ))}
        </div>
      )}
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
  windows,
  index,
  axis,
  name,
  open,
  onToggle,
  onPoint,
  onLeave,
}: {
  account: UsageBoardAccount;
  windows: UsageBoardWindow[];
  index: number;
  axis: TimeAxis;
  name: string;
  open: boolean;
  onToggle: () => void;
  onPoint: (anchor: HTMLElement, content: ReactNode) => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const detailId = `usage-periods-${account.subject}`;
  // 没有任何额度窗口的账号也留一行：它在用，只是上游没报过额度。
  const lanes: Array<UsageBoardWindow | null> = windows.length > 0 ? windows : [null];
  return (
    <section className="ub-account" data-open={open || undefined} aria-label={name}>
      {lanes.map((window, line) => {
        const blocks = (window?.periods ?? []).map((period) => periodBlock(period, axis.nowMs));
        return (
          <div key={window?.key ?? "none"} className="ub-lane">
            <div className="ub-lane-name">
              {line === 0 ? (
                <button
                  type="button"
                  className="ub-lane-toggle"
                  aria-expanded={open}
                  aria-controls={detailId}
                  onClick={onToggle}
                >
                  <VendorIcon modelId={account.provider} size={16} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-sn-label">
                    {name}
                  </span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`shrink-0 text-sn-label3 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                  />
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
              <span
                aria-hidden="true"
                className="ub-today"
                style={{ left: `${axisPercent(axis, axis.nowMs)}%` }}
              />
              {blocks.map((block, at) => (
                <PeriodBlockView
                  key={block.id}
                  block={block}
                  axis={axis}
                  accountName={name}
                  delayMs={Math.min(index, 8) * 45 + at * 70}
                  onPoint={onPoint}
                  onLeave={onLeave}
                  onOpen={onToggle}
                />
              ))}
            </div>
          </div>
        );
      })}
      <div id={detailId}>
        <Unfold open={open}>
          <PeriodTable windows={account.windows} nowMs={axis.nowMs} />
        </Unfold>
      </div>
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
