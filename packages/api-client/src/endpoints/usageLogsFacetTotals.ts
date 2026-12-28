/** What the requests behind one filter value come to, under the other filters. */
export interface UsageLogsFacetTotal {
  requests: number;
  cost: number;
}

type FacetTotals = Record<string, UsageLogsFacetTotal>;

/** Keyed by the value the matching query parameter takes. */
export interface UsageLogsFacetTotals {
  api_key_ids: FacetTotals;
  models: FacetTotals;
  channels: FacetTotals;
  client_names: FacetTotals;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const readTotals = (value: unknown): FacetTotals =>
  Object.fromEntries(
    Object.entries(isObject(value) ? value : {}).flatMap(([key, total]) =>
      isObject(total)
        ? [[key, { requests: Number(total.requests) || 0, cost: Number(total.cost) || 0 }]]
        : [],
    ),
  );

/** undefined: the backend predates the totals, so its filters cannot be ranked by cost. */
export const readUsageLogsFacetTotals = (value: unknown): UsageLogsFacetTotals | undefined =>
  isObject(value)
    ? {
        api_key_ids: readTotals(value.api_key_ids),
        models: readTotals(value.models),
        channels: readTotals(value.channels),
        client_names: readTotals(value.client_names),
      }
    : undefined;
