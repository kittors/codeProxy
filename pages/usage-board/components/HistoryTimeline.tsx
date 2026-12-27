import { useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { UsageBoardWindow } from "@code-proxy/api-client";
import { useScrollFade } from "@code-proxy/ui";
import { dayTitle, formatCost } from "../model/format";
import {
  axisPercent,
  buildDetailAxis,
  dayStartMs,
  detailTicks,
  type PeriodBlock,
} from "../model/timeline";
import { TipFacts, useTip } from "./boardParts";
import { PeriodBlockView, TodayLine } from "./PeriodBlockView";

const DAY_MS = 86_400_000;
/** 指针移过这么远才算在拖，不然点一下也会被当成拖动、选不中周期。 */
const DRAG_FROM = 4;

/** 一个账号的周期排成一长条，能横着滚、能按住拖；打开时停在今天。下面一排细柱是每天的费用。 */
export function HistoryTimeline({
  days,
  daily,
  window,
  blocks,
  selected,
  onSelect,
  nowMs,
  name,
}: {
  days: string[];
  daily: number[];
  window: UsageBoardWindow;
  blocks: PeriodBlock[];
  selected: string;
  onSelect: (id: string) => void;
  nowMs: number;
  name: string;
}) {
  const { t, i18n } = useTranslation();
  const tip = useTip();
  const fade = useScrollFade<HTMLDivElement>({ axis: "x", size: 48 });
  const { axis, width, perDay } = useMemo(
    () => buildDetailAxis(days, window, nowMs),
    [days, window, nowMs],
  );
  const ticks = useMemo(() => detailTicks(axis, perDay), [axis, perDay]);
  const top = Math.max(...daily, 0);
  // 5 小时额度一格还不到一天，每天的柱子对不上，不画。
  const withDays = window.window_seconds * 1000 >= DAY_MS && top > 0;

  // 选中的周期露在中间；完整历史到了、画布变宽时照样按它定位，眼前的内容不跳。
  const chosen = blocks.find((block) => block.id === selected);
  const centre = chosen
    ? axisPercent(axis, Math.min(nowMs, (chosen.startMs + chosen.endMs) / 2))
    : 100;
  const placed = useRef<number | null>(null);
  useLayoutEffect(() => {
    const node = fade.ref.current;
    if (!node || node.scrollWidth <= node.clientWidth) return;
    const goal = (node.scrollWidth * centre) / 100 - node.clientWidth / 2;
    const fresh = placed.current !== width;
    placed.current = width;
    if (fresh) node.scrollLeft = goal;
    else {
      const at = (node.scrollWidth * centre) / 100 - node.scrollLeft;
      // 已经看得见就不动，只有从表里点了远处的一行才滚过去。
      if (at < 60 || at > node.clientWidth - 60) node.scrollTo({ left: goal, behavior: "smooth" });
    }
  }, [centre, fade.ref, width]);

  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag.current = { x: event.clientX, from: event.currentTarget.scrollLeft, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const by = event.clientX - state.x;
    if (!state.moved) {
      if (Math.abs(by) < DRAG_FROM) return;
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "";
      tip.hide();
    }
    event.currentTarget.scrollLeft = state.from - by;
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    delete event.currentTarget.dataset.dragging;
    // 松手后紧跟着的那次 click 还要看它，等一拍再清。
    const state = drag.current;
    requestAnimationFrame(() => {
      if (drag.current === state) drag.current = null;
    });
  };

  return (
    <div
      ref={fade.ref}
      className="ub-history"
      role="group"
      aria-label={t("usage_board.detail.timeline_aria")}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={(event) => {
        if (drag.current?.moved) event.stopPropagation();
      }}
    >
      <div className="ub-history-canvas" style={{ width: `max(100%, ${Math.round(width)}px)` }}>
        <div className="ub-history-ticks" aria-hidden="true">
          {ticks.map((ms) => {
            const at = new Date(ms);
            const midnight = at.getHours() === 0;
            return (
              <span
                key={ms}
                className="ub-tick"
                data-edge=""
                style={{ left: `${axisPercent(axis, ms)}%` }}
              >
                {midnight
                  ? at.toLocaleDateString(i18n.language, { month: "numeric", day: "numeric" })
                  : at.toLocaleTimeString(i18n.language, {
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                    })}
              </span>
            );
          })}
        </div>
        <div className="ub-timeline">
          {blocks.map((block) => (
            <PeriodBlockView
              key={block.id}
              block={block}
              axis={axis}
              accountName={name}
              delayMs={null}
              selected={block.id === selected}
              onPoint={(anchor, content) => {
                if (!drag.current?.moved) tip.show(anchor, content);
              }}
              onLeave={tip.hide}
              onOpen={() => onSelect(block.id)}
            />
          ))}
          <TodayLine axis={axis} />
        </div>
        {withDays ? (
          <div className="ub-history-days">
            {days.map((day, index) => {
              const start = dayStartMs(day);
              const cost = daily[index] ?? 0;
              if (cost <= 0 || start < axis.startMs || start >= axis.endMs) return null;
              return (
                <span
                  key={day}
                  aria-hidden="true"
                  className="ub-history-day"
                  style={
                    {
                      left: `${axisPercent(axis, start)}%`,
                      width: `${axisPercent(axis, axis.startMs + DAY_MS)}%`,
                      "--h": cost / top,
                    } as CSSProperties
                  }
                  onPointerEnter={(event) => {
                    if (drag.current?.moved) return;
                    tip.show(
                      event.currentTarget,
                      <TipFacts
                        title={dayTitle(day, i18n.language)}
                        rows={[{ label: t("usage_board.metric.cost"), value: formatCost(cost) }]}
                      />,
                    );
                  }}
                  onPointerLeave={tip.hide}
                />
              );
            })}
          </div>
        ) : null}
      </div>
      {tip.bubble}
    </div>
  );
}
