import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { UsageBoardAccount } from "@code-proxy/api-client";
import { VendorIcon } from "@code-proxy/assets";
import { FilterBar, type FilterField } from "@code-proxy/ui";
import { providerDisplayName } from "@features/pool-capacity";
import { filterOptions, type BoardFilter } from "../model/filter";

/** 找账号：按名字搜，按服务商、套餐、眼下的状态分类。只有一种可选的那类不出现。 */
export function BoardFilters({
  leading,
  accounts,
  filter,
  onChange,
}: {
  leading: ReactNode;
  /** 还没拿到或只有一个账号时不出筛选。 */
  accounts: readonly UsageBoardAccount[] | undefined;
  filter: BoardFilter;
  onChange: (patch: Partial<BoardFilter>) => void;
}) {
  const { t } = useTranslation();
  const { providers, plans, states } = useMemo(
    () => filterOptions(accounts ?? [], filter.provider),
    [accounts, filter.provider],
  );
  if (!accounts || accounts.length < 2) return <FilterBar leading={leading} />;

  const fields: FilterField[] = [];
  if (providers.length > 1) {
    fields.push({
      id: "provider",
      label: t("usage_board.provider_aria"),
      allLabel: t("usage_board.all_providers"),
      value: filter.provider,
      onChange: (provider) => onChange({ provider, plan: "" }),
      options: providers.map(({ value, count }) => ({
        value,
        count,
        label: providerDisplayName(value),
        icon: <VendorIcon modelId={value} size={14} />,
      })),
    });
  }
  if (plans.length > 1 || filter.plan) {
    fields.push({
      id: "plan",
      label: t("usage_board.filter.plan_aria"),
      allLabel: t("usage_board.filter.all_plans"),
      width: "sm",
      value: filter.plan,
      onChange: (plan) => onChange({ plan }),
      options: plans.map(({ value, count }) => ({ value, count, label: value })),
    });
  }
  if (states.length > 1 || filter.state) {
    fields.push({
      id: "state",
      label: t("usage_board.filter.state_aria"),
      allLabel: t("usage_board.filter.all_states"),
      width: "sm",
      value: filter.state,
      onChange: (state) => onChange({ state: state as BoardFilter["state"] }),
      options: states.map(({ value, count }) => ({
        value,
        count,
        label: t(`usage_board.filter.state.${value}`),
      })),
    });
  }
  return (
    <FilterBar
      leading={leading}
      search={{
        value: filter.query,
        onChange: (query) => onChange({ query }),
        placeholder: t("usage_board.filter.search"),
      }}
      filters={fields}
      onClear={() => onChange({ query: "", provider: "", plan: "", state: "" })}
    />
  );
}
