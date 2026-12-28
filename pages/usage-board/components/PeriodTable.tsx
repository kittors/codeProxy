import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { StatusTag } from "@code-proxy/ui";
import { formatCost, formatCount, formatShare, formatSuccess } from "../model/format";
import { projectedAllowance, type PeriodBlock } from "../model/timeline";
import { periodSpan } from "./PeriodBlockView";

const HEAD =
  "px-2 py-2 text-right font-medium whitespace-nowrap first:pl-3 first:text-left last:pr-3";
const CELL =
  "px-2 py-2 text-right tabular-nums whitespace-nowrap first:pl-3 first:text-left last:pr-3";

/** 周期明细，最近的在最上面。和上面的时间轴选的是同一个周期，点哪边另一边都跟着走。 */
export function PeriodTable({
  blocks,
  selected,
  onSelect,
}: {
  blocks: PeriodBlock[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const chosen = useRef<HTMLTableRowElement | null>(null);
  // 在时间轴上点了某一格：表里那一行要露出来，但不动外面的弹窗。
  useEffect(() => {
    const row = chosen.current;
    const box = row?.closest<HTMLElement>("[data-period-rows]");
    if (!row || !box) return;
    const above = row.offsetTop - box.scrollTop - 36;
    const below = row.offsetTop + row.offsetHeight - box.scrollTop - box.clientHeight;
    if (above < 0) box.scrollTop += above;
    else if (below > 0) box.scrollTop += below;
  }, [selected]);

  return (
    <table className="ub-table w-full min-w-160 text-xs text-sn-label2">
      <thead className="text-sn-label3">
        <tr>
          {[
            "usage_board.period",
            "usage_board.used",
            "usage_board.metric.cost",
            "usage_board.metric.requests",
            "usage_board.success_rate",
            "usage_board.metric.tokens",
            "usage_board.whole_period",
          ].map((key) => (
            <th key={key} scope="col" className={HEAD}>
              {t(key)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {blocks.map((block) => {
          const usage = block.usage;
          const whole = projectedAllowance(block);
          return (
            <tr
              key={block.id}
              ref={block.id === selected ? chosen : undefined}
              data-selected={block.id === selected || undefined}
              onClick={() => onSelect(block.id)}
            >
              <th scope="row" className={`${CELL} font-normal text-sn-label`}>
                <span className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={block.id === selected}
                    className="ub-table-pick"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(block.id);
                    }}
                  >
                    {periodSpan(block, i18n.language)}
                  </button>
                  {block.running ? (
                    <StatusTag tone="run">{t("usage_board.running")}</StatusTag>
                  ) : null}
                  {block.early ? (
                    <StatusTag tone="neutral">{t("usage_board.early")}</StatusTag>
                  ) : null}
                </span>
              </th>
              <td className={CELL}>
                {block.used === null ? (
                  <span className="text-sn-label3">{t("usage_board.untracked")}</span>
                ) : (
                  <span className="inline-flex items-center justify-end gap-2">
                    <span
                      aria-hidden="true"
                      className="ub-meter"
                      data-tone={block.running ? block.tone : undefined}
                    >
                      <span style={{ width: `${block.used}%` }} />
                    </span>
                    <span className="min-w-9 font-semibold text-sn-label">
                      {formatShare(block.used)}
                    </span>
                  </span>
                )}
              </td>
              <td className={CELL}>{usage ? formatCost(usage.cost) : null}</td>
              <td className={CELL}>{usage ? formatCount(usage.requests) : null}</td>
              <td className={CELL}>
                {usage && usage.requests > 0 ? formatSuccess(usage.requests, usage.failures) : null}
              </td>
              <td className={CELL}>{usage ? formatCount(usage.tokens) : null}</td>
              <td className={CELL}>{whole === null ? null : `≈ ${formatCost(whole)}`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
