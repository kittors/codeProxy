import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { UsageBoardAccount } from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { Button, GridSearchInput, Select } from "@code-proxy/ui";
import { X } from "@code-proxy/ui/icons";
import { providerDisplayName } from "@features/pool-capacity";
import { filterOptions, type BoardFilter } from "../model/filter";

/** 找账号：按名字搜，按服务商、套餐、眼下的状态分类。只有一种可选的那类不出现。 */
export function BoardFilters({
  accounts,
  filter,
  active,
  onChange,
}: {
  accounts: readonly UsageBoardAccount[];
  filter: BoardFilter;
  active: boolean;
  onChange: (patch: Partial<BoardFilter>) => void;
}) {
  const { t } = useTranslation();
  const { providers, plans, states } = useMemo(
    () => filterOptions(accounts, filter.provider),
    [accounts, filter.provider],
  );
  const counted = (label: string, count: number) => (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-xs text-sn-label3 tabular-nums">{count}</span>
    </span>
  );
  return (
    <div role="search" className="flex min-w-0 flex-wrap items-center gap-2">
      <GridSearchInput
        value={filter.query}
        onChange={(query) => onChange({ query })}
        placeholder={t("usage_board.filter.search")}
        className="w-64 max-sm:w-full"
      />
      {providers.length > 1 ? (
        <Select
          fullWidth={false}
          className="min-w-32 max-w-48"
          value={filter.provider}
          onChange={(provider) => onChange({ provider, plan: "" })}
          aria-label={t("usage_board.provider_aria")}
          options={[
            { value: "", label: t("usage_board.all_providers") },
            ...providers.map(({ value, count }) => ({
              value,
              label: (
                <span className="flex min-w-0 items-center gap-2">
                  <VendorIcon modelId={value} size={14} />
                  {counted(providerDisplayName(value), count)}
                </span>
              ),
              triggerLabel: providerDisplayName(value),
            })),
          ]}
        />
      ) : null}
      {plans.length > 1 || filter.plan ? (
        <Select
          fullWidth={false}
          className="min-w-32 max-w-48"
          value={filter.plan}
          onChange={(plan) => onChange({ plan })}
          aria-label={t("usage_board.filter.plan_aria")}
          options={[
            { value: "", label: t("usage_board.filter.all_plans") },
            ...plans.map(({ value, count }) => ({
              value,
              label: counted(value, count),
              triggerLabel: value,
            })),
          ]}
        />
      ) : null}
      {states.length > 1 || filter.state ? (
        <Select
          fullWidth={false}
          className="min-w-32 max-w-48"
          value={filter.state}
          onChange={(state) => onChange({ state: state as BoardFilter["state"] })}
          aria-label={t("usage_board.filter.state_aria")}
          options={[
            { value: "", label: t("usage_board.filter.all_states") },
            ...states.map(({ value, count }) => ({
              value,
              label: counted(t(`usage_board.filter.state.${value}`), count),
              triggerLabel: t(`usage_board.filter.state.${value}`),
            })),
          ]}
        />
      ) : null}
      {active ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange({ query: "", provider: "", plan: "", state: "" })}
        >
          <X size={14} aria-hidden="true" />
          {t("usage_board.filter.clear")}
        </Button>
      ) : null}
    </div>
  );
}
