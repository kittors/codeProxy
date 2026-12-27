import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UsageBoardWindow } from "@code-proxy/api-client";
import { Button, SegmentedControl, StatusTag } from "@code-proxy/ui";
import { formatCost, formatCount, formatShare, formatSuccess } from "../model/format";
import { periodBlock, projectedAllowance } from "../model/timeline";
import { windowName } from "./boardParts";
import { periodSpan } from "./PeriodBlockView";

/** 5 小时额度九十天有四百多个周期：先列最近这些，要看再往下加。 */
const PAGE = 12;

const HEAD =
  "px-2 py-2 text-right font-medium whitespace-nowrap first:pl-3 first:text-left last:pr-3";
const CELL =
  "px-2 py-2 text-right tabular-nums whitespace-nowrap first:pl-3 first:text-left last:pr-3";

/** 一个账号每个周期的明细，最近的在最上面；有几种额度时可以切换。 */
export function PeriodTable({ windows, nowMs }: { windows: UsageBoardWindow[]; nowMs: number }) {
  const { t, i18n } = useTranslation();
  const [picked, setPicked] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const window = windows.find((w) => w.key === picked) ?? windows[0];
  const blocks = useMemo(
    () => (window?.periods ?? []).map((period) => periodBlock(period, nowMs)).reverse(),
    [window, nowMs],
  );
  if (!window) return null;

  return (
    <div className="space-y-2 pt-1 pb-3">
      {windows.length > 1 ? (
        <div className="overflow-x-auto pb-1">
          <SegmentedControl
            size="sm"
            ariaLabel={t("usage_board.window_aria")}
            value={window.key}
            onChange={(key) => {
              setPicked(key);
              setLimit(PAGE);
            }}
            options={windows.map((w) => ({ value: w.key, label: windowName(t, w) }))}
          />
        </div>
      ) : null}
      {blocks.length === 0 ? (
        <p className="px-3 py-4 text-sm text-sn-label3">{t("usage_board.no_periods")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg bg-sn-sunken">
          <table className="w-full min-w-160 text-xs text-sn-label2">
            <thead className="text-sn-label3">
              <tr>
                <th scope="col" className={HEAD}>
                  {t("usage_board.period")}
                </th>
                <th scope="col" className={HEAD}>
                  {t("usage_board.used")}
                </th>
                <th scope="col" className={HEAD}>
                  {t("usage_board.metric.cost")}
                </th>
                <th scope="col" className={HEAD}>
                  {t("usage_board.metric.requests")}
                </th>
                <th scope="col" className={HEAD}>
                  {t("usage_board.success_rate")}
                </th>
                <th scope="col" className={HEAD}>
                  {t("usage_board.metric.tokens")}
                </th>
                <th scope="col" className={HEAD}>
                  {t("usage_board.whole_period")}
                </th>
              </tr>
            </thead>
            <tbody>
              {blocks.slice(0, limit).map((block) => {
                const usage = block.usage;
                const whole = projectedAllowance(block);
                return (
                  <tr key={block.id} className="border-t border-sn-line">
                    <th scope="row" className={`${CELL} font-normal text-sn-label`}>
                      <span className="inline-flex items-center gap-2">
                        {periodSpan(block, i18n.language)}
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
                      {usage && usage.requests > 0
                        ? formatSuccess(usage.requests, usage.failures)
                        : null}
                    </td>
                    <td className={CELL}>{usage ? formatCount(usage.tokens) : null}</td>
                    <td className={CELL}>{whole === null ? null : `≈ ${formatCost(whole)}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {blocks.length > limit ? (
        <Button size="sm" variant="ghost" onClick={() => setLimit((value) => value + PAGE * 2)}>
          {t("usage_board.more_periods", { count: blocks.length - limit })}
        </Button>
      ) : null}
    </div>
  );
}
