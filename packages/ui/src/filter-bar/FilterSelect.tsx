import { useCallback, useMemo, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { formatInteger } from "@code-proxy/domain";
import { SearchableCheckboxMultiSelect } from "../primitives/SearchableCheckboxMultiSelect";
import { SearchableSelect } from "../primitives/SearchableSelect";
import { Select } from "../primitives/Select";
import "./filterBar.css";

export interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
  /** 选了它能看到多少条，写在选项右边。 */
  count?: number;
  /** 搜索时额外匹配的文字。 */
  searchText?: string;
}

interface FilterBase {
  /** 筛的是什么：「服务商」「状态」。没筛时按钮上就写它。 */
  label: string;
  options: readonly FilterOption[];
  /** 宽度档位；筛与不筛宽度不变，后面的按钮不会被挤着跳。 */
  width?: "sm" | "md" | "lg";
  /** 撑满一行、名字已经写在上面：没筛时按钮上写「全部」而不是名字。 */
  full?: boolean;
}

export interface FilterSelectProps extends FilterBase {
  value: string;
  onChange: (value: string) => void;
  /** 代表「不筛」的值。 */
  emptyValue?: string;
  /** 菜单里「不筛」那一项怎么写；默认「全部」。 */
  allLabel?: string;
  /** 「不筛」时一共有多少条，写在那一项右边。 */
  allCount?: number;
}

export interface FilterMultiSelectProps extends FilterBase {
  values: string[];
  onChange: (values: string[]) => void;
}

/** 选项多到要找的时候才给搜索框；再少，搜索框只是多占一行。 */
const SEARCH_FROM = 9;

/**
 * 筛选按钮：没筛时写「服务商 ▾」，筛了以后写选中的那一项、底色变深，箭头换成 ×，点 × 就不筛了。
 * 选中的内容直接写在按钮上，不用另外一行芯片重复一遍。
 */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  emptyValue = "",
  allLabel,
  allCount,
  width = "md",
  full = false,
}: FilterSelectProps) {
  const { t } = useTranslation();
  const filled = value !== emptyValue;
  const swapped = useChanged(value);
  const all = allLabel ?? t("filter_bar.all");
  const known = options.some((option) => option.value === value);
  const labelOf = useSeenLabels(options);
  const searchable = options.length >= SEARCH_FROM;

  const items = useMemo(() => {
    const face = (text: string, icon?: ReactNode) => (
      <span key={text} className="fb-value" data-swap={swapped || undefined}>
        {icon ? <span className="fb-icon">{icon}</span> : null}
        <span className="min-w-0 truncate">{text}</span>
      </span>
    );
    const listed = known || !filled ? options : [...options, { value, label: labelOf(value) }];
    return [
      {
        value: emptyValue,
        label: searchable ? all : <OptionRow option={{ value: emptyValue, label: all, count: allCount }} />,
        triggerLabel: face(full ? all : label),
        searchText: all,
        ...(searchable ? { trailing: <OptionCount count={allCount} /> } : null),
      },
      ...listed.map((option) => ({
        value: option.value,
        label: searchable ? option.label : <OptionRow option={option} />,
        triggerLabel: face(option.label, option.icon),
        searchText: `${option.label} ${option.searchText ?? ""}`,
        ...(searchable ? { icon: option.icon, trailing: <OptionCount count={option.count} /> } : null),
      })),
    ];
  }, [all, allCount, emptyValue, filled, full, known, label, labelOf, options, searchable, swapped, value]);

  return (
    <Pill
      label={label}
      filled={filled}
      width={width}
      full={full}
      onClear={() => onChange(emptyValue)}
    >
      {searchable ? (
        <SearchableSelect
          value={value}
          onChange={onChange}
          options={items}
          aria-label={label}
          searchPlaceholder={t("filter_bar.search_in", { name: label })}
        />
      ) : (
        <Select value={value} onChange={onChange} options={items} aria-label={label} />
      )}
    </Pill>
  );
}

/** 能同时选几项的筛选按钮：写第一项，后面跟「+2」。 */
export function FilterMultiSelect({
  label,
  values,
  onChange,
  options,
  width = "md",
  full = false,
}: FilterMultiSelectProps) {
  const { t } = useTranslation();
  const labelOf = useSeenLabels(options);
  const items = useMemo(() => {
    const known = new Set(options.map((option) => option.value));
    // 地址栏里选着、眼下却没有数据的值也要留在列表里，否则没法取消它。
    const missing = values
      .filter((item) => !known.has(item))
      .map<FilterOption>((item) => ({ value: item, label: labelOf(item) }));
    return [...options, ...missing].map((option) => ({
      value: option.value,
      label: (
        <span className="flex min-w-0 items-center gap-1.5">
          {option.icon ? <span className="fb-icon">{option.icon}</span> : null}
          <span className="min-w-0 truncate">{option.label}</span>
        </span>
      ),
      title: option.label,
      summary: option.label,
      searchText: option.label + (option.searchText ? ` ${option.searchText}` : ""),
      trailing: <OptionCount count={option.count} />,
    }));
  }, [labelOf, options, values]);
  return (
    <Pill
      label={label}
      filled={values.length > 0}
      width={width}
      full={full}
      onClear={() => onChange([])}
    >
      <SearchableCheckboxMultiSelect
        value={values}
        onChange={onChange}
        options={items}
        aria-label={label}
        placeholder={full ? t("filter_bar.all") : label}
        searchPlaceholder={t("filter_bar.search_in", { name: label })}
        selectFilteredLabel={t("filter_bar.select_found")}
        deselectFilteredLabel={t("filter_bar.deselect_found")}
        selectedCountLabel={(count) => t("filter_bar.selected", { count })}
        noResultsLabel={t("ui.no_match")}
        maxSummaryItems={1}
        showCountBadge={false}
        showFilteredToggleWithoutQuery={false}
        emptyValueMeansAllSelected
        emptyValueRepresentsAllSelected={values.length === 0}
        neutralAllSelection
        allSelectionLabel={t("filter_bar.all")}
        applyMode="manual"
        applyLabel={t("filter_bar.apply")}
        cancelLabel={t("common.cancel")}
      />
    </Pill>
  );
}

function Pill({
  label,
  filled,
  width,
  full,
  onClear,
  children,
}: {
  label: string;
  filled: boolean;
  width: "sm" | "md" | "lg";
  full: boolean;
  onClear: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      className="fb-pill"
      data-width={full ? "full" : width}
      data-filled={filled || undefined}
    >
      {children}
      <button
        type="button"
        className="fb-clear"
        tabIndex={filled ? undefined : -1}
        aria-hidden={filled ? undefined : true}
        disabled={!filled}
        aria-label={t("filter_bar.clear_one", { name: label })}
        onClick={onClear}
      >
        <Icon name="x" size={12} />
      </button>
    </div>
  );
}

function OptionRow({ option }: { option: FilterOption }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {option.icon ? <span className="fb-icon">{option.icon}</span> : null}
      <span className="min-w-0 flex-1 truncate">{option.label}</span>
      <OptionCount count={option.count} />
    </span>
  );
}

const OptionCount = ({ count }: { count?: number }) =>
  count === undefined ? null : (
    <span className="text-xs text-sn-label3 tabular-nums">
      {formatInteger(count)}
    </span>
  );

/** 选中的那一项在换了时间范围之后可能不在选项里了，按钮上照旧写它的名字，不退回一串 ID。 */
function useSeenLabels(options: readonly FilterOption[]): (value: string) => string {
  const seen = useRef(new Map<string, string>());
  for (const option of options) seen.current.set(option.value, option.label);
  return useCallback((value: string) => seen.current.get(value) ?? value, []);
}

/** 换过一次之后才播文字滑入：刚打开页面时不动。 */
function useChanged(value: string): boolean {
  const first = useRef(value);
  const changed = useRef(false);
  if (value !== first.current) changed.current = true;
  return changed.current;
}
