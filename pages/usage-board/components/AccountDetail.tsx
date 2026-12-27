import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UsageBoardAccount } from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { Modal, SegmentedControl, Skeleton, StatusTag, Tag, useScrollFade } from "@code-proxy/ui";
import { formatRelativeTime } from "@features/pool-capacity";
import { useAccountHistory } from "../hooks/useAccountHistory";
import { laneWindows } from "../model/board";
import { formatShare } from "../model/format";
import { periodBlock, type PeriodBlock } from "../model/timeline";
import { hueStyle, windowName } from "./boardParts";
import { HistoryTimeline } from "./HistoryTimeline";
import { periodFacts, periodSpan } from "./PeriodBlockView";
import { PeriodTable } from "./PeriodTable";

/** 地址栏里记的是「哪种额度|哪个周期」。 */
const splitPick = (pick: string): [string, string] => {
  const cut = pick.lastIndexOf("|");
  return cut < 0 ? ["", ""] : [pick.slice(0, cut), pick.slice(cut + 1)];
};

/**
 * 单个账号的全部周期：上面是选中的那个周期，中间是能横着滚的时间轴，下面是明细表。最近 90 天的
 * 历史另外取，取到之前先画列表里已有的这一段。
 */
export function AccountDetail({
  account,
  days,
  pick,
  stamp,
  nowMs,
  hue,
  nameOf,
  onClose,
}: {
  account: UsageBoardAccount | null;
  days: string[];
  /** 从哪一格点进来的；空是点账号名进来的，看正在跑的那个周期。 */
  pick: string;
  stamp: number;
  nowMs: number;
  hue: string;
  nameOf: (name: string) => string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // 收起动画那几百毫秒里还要画着它。
  const [last, setLast] = useState(account);
  if (account && account !== last) setLast(account);
  const shown = account ?? last;
  return (
    <Modal
      open={account !== null}
      onClose={onClose}
      size="xl"
      panelClassName="!max-w-[1120px]"
      initialFocus="panel"
      icon={shown ? <VendorIcon modelId={shown.provider} size={20} /> : undefined}
      title={shown ? nameOf(shown.name) : ""}
      titleAccessory={
        shown ? (
          <span className="flex items-center gap-1.5">
            {shown.plan ? <Tag size="compact">{shown.plan}</Tag> : null}
            {shown.disabled ? (
              <StatusTag tone="neutral">{t("usage_board.disabled")}</StatusTag>
            ) : null}
          </span>
        ) : undefined
      }
      description={t("usage_board.detail.desc")}
    >
      {shown ? (
        <Body
          key={shown.subject}
          account={shown}
          days={days}
          pick={pick}
          stamp={stamp}
          nowMs={nowMs}
          hue={hue}
          name={nameOf(shown.name)}
        />
      ) : null}
    </Modal>
  );
}

function Body({
  account,
  days,
  pick,
  stamp,
  nowMs,
  hue,
  name,
}: {
  account: UsageBoardAccount;
  days: string[];
  pick: string;
  stamp: number;
  nowMs: number;
  hue: string;
  name: string;
}) {
  const { t } = useTranslation();
  const { history, loading } = useAccountHistory(account.subject, stamp);
  const source = history?.account ?? account;
  const sourceDays = history?.days ?? days;
  const windows = source.windows;
  const [pickedKey, pickedPeriod] = splitPick(pick);
  const [key, setKey] = useState(pickedKey);
  const [chosen, setChosen] = useState<string | null>(pickedPeriod || null);
  const window =
    windows.find((item) => item.key === key) ?? laneWindows(source)[0] ?? windows[0] ?? null;
  const blocks = useMemo(
    () => (window?.periods ?? []).map((period) => periodBlock(period, nowMs)),
    [window, nowMs],
  );
  const newest = useMemo(() => [...blocks].reverse(), [blocks]);
  const block = blocks.find((item) => item.id === chosen) ?? blocks.at(-1) ?? null;
  const rows = useScrollFade<HTMLDivElement>({ size: 24 });

  return (
    <div className="ub-detail" style={hueStyle(hue)}>
      {windows.length > 1 && window ? (
        <div className="-m-1 overflow-x-auto p-1">
          <SegmentedControl
            size="sm"
            ariaLabel={t("usage_board.window_aria")}
            value={window.key}
            onChange={(next) => {
              setKey(next);
              setChosen(null);
            }}
            options={windows.map((item) => ({ value: item.key, label: windowName(t, item) }))}
          />
        </div>
      ) : null}
      {window && block ? (
        <>
          <ChosenPeriod block={block} nowMs={nowMs} />
          <HistoryTimeline
            key={window.key}
            days={sourceDays}
            daily={source.daily.cost}
            window={window}
            blocks={blocks}
            selected={block.id}
            onSelect={setChosen}
            nowMs={nowMs}
            name={name}
          />
          <div ref={rows.ref} className="ub-detail-rows" data-period-rows="">
            <PeriodTable blocks={newest} selected={block.id} onSelect={setChosen} />
          </div>
        </>
      ) : loading ? (
        <div className="space-y-4" aria-hidden="true">
          <Skeleton className="h-12" rounded="lg" />
          <Skeleton className="h-32" rounded="lg" />
          <Skeleton className="h-40" rounded="lg" />
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-sn-label3">{t("usage_board.no_periods")}</p>
      )}
    </div>
  );
}

/** 选中的周期：大字是用了多少，右边是花费、请求这些。 */
function ChosenPeriod({ block, nowMs }: { block: PeriodBlock; nowMs: number }) {
  const { t, i18n } = useTranslation();
  const facts = periodFacts(t, block).filter((fact) => fact.label !== t("usage_board.used"));
  return (
    <div className="ub-chosen" aria-live="polite">
      <div className="min-w-0">
        <p className="ub-chosen-share" data-tone={block.running ? block.tone : undefined}>
          {block.used === null ? t("usage_board.untracked") : formatShare(block.used)}
          {block.used === null ? null : (
            <span className="ml-2 text-sm font-normal text-sn-label3">{t("usage_board.used")}</span>
          )}
        </p>
        <p className="mt-1 text-xs text-sn-label3 tabular-nums">
          {periodSpan(block, i18n.language)}
          <span className="ml-3">
            {block.running
              ? t("usage_board.resets", {
                  when: formatRelativeTime(block.dueMs, nowMs, i18n.language),
                })
              : block.early
                ? t("usage_board.early")
                : null}
          </span>
        </p>
      </div>
      <dl className="ub-chosen-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-sn-label3">{fact.label}</dt>
            <dd className="text-sm font-semibold text-sn-label tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
