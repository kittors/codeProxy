import {
  FilterBar,
  GridViewMenu,
  Tabs,
  TabsList,
  TabsTrigger,
  setGridFilter,
  type DataGridColumn,
  type FilterField,
  type GridFilterOption,
  type GridFilters,
  type UseGridPreferencesResult,
} from "@code-proxy/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { isRequestLogFacetRank, type RequestLogFacetRank } from "./requestLogFacetRank";
import { guardFilterChoices, isGuardFilterValue, type GuardFilterValue } from "./requestLogGuard";
import type { RequestLogsRow } from "./requestLogsRow";

type StatusTab = "all" | "success" | "failed";

const optionsOf = (filters: GridFilters, columnId: string): string[] => {
  const value = filters[columnId];
  return value?.type === "options" ? [...value.values] : [];
};

function statusTabOf(filters: GridFilters): StatusTab {
  const values = optionsOf(filters, "status");
  return values.length === 1 && (values[0] === "success" || values[0] === "failed")
    ? values[0]
    : "all";
}

export interface RequestLogFacet {
  columnId: "identity" | "model" | "channel" | "agent";
  label: string;
  options: readonly GridFilterOption[];
}

/**
 * 请求日志的筛选条：状态页签、各项筛选（用户 / Key、模型、渠道、Agent、循环保护）、视图菜单，一行。
 * 选了什么直接写在按钮上，表头漏斗选的也一样，所以没有另外一行芯片，表格不会被顶得上下跳。
 */
export function RequestLogFilterBar({
  columns,
  filters,
  onFiltersChange,
  onClear,
  facets,
  rank,
  guard,
  prefs,
  end,
}: {
  columns: readonly DataGridColumn<RequestLogsRow>[];
  filters: GridFilters;
  onFiltersChange: (filters: GridFilters) => void;
  /** 一次清掉全部筛选（含循环保护）。 */
  onClear: () => void;
  facets: readonly RequestLogFacet[];
  /** 选项右边写请求数还是费用；后端没给每一项的费用就不传。 */
  rank?: { value: RequestLogFacetRank; onChange: (value: RequestLogFacetRank) => void };
  /** 循环保护的筛选；后端不支持或没有可筛的就不传（见 guardFilterVisible）。 */
  guard?: { value: GuardFilterValue; kinds: readonly string[]; onChange: (value: GuardFilterValue) => void };
  prefs: UseGridPreferencesResult;
  end?: ReactNode;
}) {
  const { t } = useTranslation();
  const pick = (columnId: string, values: string[]) =>
    onFiltersChange(
      setGridFilter(filters, columnId, values.length ? { type: "options", values } : undefined),
    );
  const fields: FilterField[] = facets.map((facet) => ({
    id: facet.columnId,
    label: facet.label,
    values: optionsOf(filters, facet.columnId),
    onChange: (values) => pick(facet.columnId, values),
    ranked: true,
    options: facet.options.map((option) => ({
      value: option.value,
      label: option.label,
      count: option.count,
      countLabel: option.countLabel,
      icon: option.icon,
    })),
  }));
  if (guard) {
    fields.push({
      id: "guard",
      label: t("request_logs.guard_filter_label"),
      allLabel: t("request_logs.guard_filter_all"),
      value: guard.value,
      emptyValue: "all",
      onChange: (value) => {
        if (isGuardFilterValue(value)) guard.onChange(value);
      },
      options: guardFilterChoices(guard.kinds, guard.value)
        .filter((choice) => choice !== "all")
        .map((choice) => ({ value: choice, label: t(`request_logs.guard_filter_${choice}`) })),
    });
  }

  return (
    <FilterBar
      onClear={onClear}
      leading={
        <Tabs
          value={statusTabOf(filters)}
          onValueChange={(next) => pick("status", next === "all" ? [] : [next])}
        >
          <TabsList aria-label={t("request_logs.filter_status")}>
            <TabsTrigger value="all">{t("request_logs.status_all")}</TabsTrigger>
            <TabsTrigger value="success">{t("request_logs.status_success")}</TabsTrigger>
            <TabsTrigger value="failed">{t("request_logs.status_failed")}</TabsTrigger>
          </TabsList>
        </Tabs>
      }
      filters={fields}
      rank={
        rank && {
          label: t("request_logs.rank_label"),
          value: rank.value,
          onChange: (value) => {
            if (isRequestLogFacetRank(value)) rank.onChange(value);
          },
          options: [
            { value: "requests", label: t("request_logs.rank_requests") },
            { value: "cost", label: t("request_logs.rank_cost") },
          ],
        }
      }
      end={
        <>
          {end}
          <GridViewMenu
            columns={columns}
            density={prefs.density}
            onDensityChange={prefs.setDensity}
            lines={prefs.lines}
            onLinesChange={prefs.setLines}
            hiddenColumnIds={prefs.hiddenColumnIds}
            onHiddenColumnIdsChange={prefs.setHiddenColumnIds}
            onReset={prefs.resetView}
          />
        </>
      }
    />
  );
}
