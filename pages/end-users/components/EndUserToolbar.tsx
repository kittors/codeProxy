import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ApiKeyPermissionProfile, EndUser } from "@code-proxy/api-client";
import { FilterBar, type FilterField } from "@code-proxy/ui";

export type EndUserStatusFilter = "all" | "active" | "frozen";
/** "all"、"custom"（单独设置）或某个模板 id。 */
export type EndUserSourceFilter = string;

/** 一个账号符不符合列表上方选的条件。 */
export const matchesEndUserFilters = (
  user: EndUser,
  search: string,
  status: EndUserStatusFilter,
  source: EndUserSourceFilter,
): boolean => {
  if (status === "active" && user.status !== "active") return false;
  if (status === "frozen" && user.status === "active") return false;
  const profileId = user["permission-profile-id"]?.trim() ?? "";
  if (source === "custom" && profileId) return false;
  if (source !== "all" && source !== "custom" && profileId !== source) return false;
  const query = search.trim().toLowerCase();
  return (
    !query ||
    [user.username, user.display_name, user.id].some((value) => value.toLowerCase().includes(query))
  );
};

/** 列表上方的筛选：按名称搜索，按状态、按额度来源（某个模板 / 单独设置）筛选。 */
export function EndUserToolbar({
  leading,
  search,
  onSearchChange,
  status,
  onStatusChange,
  source,
  onSourceChange,
  profiles,
  onClearFilters,
}: {
  leading?: ReactNode;
  search: string;
  onSearchChange: (value: string) => void;
  status: EndUserStatusFilter;
  onStatusChange: (value: EndUserStatusFilter) => void;
  source: EndUserSourceFilter;
  onSourceChange: (value: EndUserSourceFilter) => void;
  profiles: ApiKeyPermissionProfile[];
  onClearFilters: () => void;
}) {
  const { t } = useTranslation();
  const filters: FilterField[] = [
    {
      id: "status",
      label: t("end_users.status"),
      allLabel: t("end_users.status_all"),
      value: status,
      emptyValue: "all",
      onChange: (value) => onStatusChange(value as EndUserStatusFilter),
      options: [
        { value: "active", label: t("end_users.status_active") },
        { value: "frozen", label: t("end_users.status_frozen") },
      ],
    },
  ];
  if (profiles.length > 0) {
    filters.push({
      id: "source",
      label: t("access_policy.col_source"),
      allLabel: t("access_policy.source_filter_all"),
      value: source,
      emptyValue: "all",
      onChange: onSourceChange,
      options: [
        { value: "custom", label: t("access_policy.source_custom_short") },
        ...profiles.map((profile) => ({ value: profile.id, label: profile.name })),
      ],
    });
  }
  return (
    <FilterBar
      className="mb-3 flex-shrink-0"
      leading={leading}
      search={{
        value: search,
        onChange: onSearchChange,
        placeholder: t("end_users.search_placeholder"),
      }}
      filters={filters}
      onClear={onClearFilters}
    />
  );
}
