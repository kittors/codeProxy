import type { UsageLogsFacetTotal } from "@code-proxy/api-client/endpoints/usageLogsFacetTotals";
import { formatUsd } from "@code-proxy/domain";
import type { GridFilterOption } from "@code-proxy/ui";

/** 筛选列表右边写什么、按什么从多到少排。 */
export type RequestLogFacetRank = "requests" | "cost";

export const REQUEST_LOG_FACET_RANK_KEY = "request-logs.facet-rank.v1";

export const isRequestLogFacetRank = (value: unknown): value is RequestLogFacetRank =>
  value === "requests" || value === "cost";

/** 旧后端不给每一项的请求数和费用，原样返回。 */
export function rankFacetOptions(
  options: GridFilterOption[],
  totals: Readonly<Record<string, UsageLogsFacetTotal>> | undefined,
  rank: RequestLogFacetRank,
): GridFilterOption[] {
  if (!totals) return options;
  return options
    .map((option) => {
      const count = totals[option.value]?.[rank] ?? 0;
      return { ...option, count, countLabel: rank === "cost" ? formatUsd(count) : undefined };
    })
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}
