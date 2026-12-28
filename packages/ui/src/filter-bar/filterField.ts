import type { ReactNode } from "react";

export interface FilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
  /** 选了它能看到多少条，写在选项右边。 */
  count?: number;
  /** 搜索时额外匹配的文字。 */
  searchText?: string;
}

interface FieldBase {
  id: string;
  /** 筛的是什么：「服务商」「状态」。 */
  label: string;
  options: readonly FilterOption[];
}

/** 只能选一项。 */
export interface SingleFilterField extends FieldBase {
  value: string;
  values?: undefined;
  onChange: (value: string) => void;
  /** 代表「不筛」的值，默认空字符串。 */
  emptyValue?: string;
  /** 「不筛」那一项怎么写；默认「全部」。 */
  allLabel?: string;
  /** 「不筛」时一共有多少条。 */
  allCount?: number;
}

/** 能同时选几项。 */
export interface MultiFilterField extends FieldBase {
  values: string[];
  value?: undefined;
  onChange: (values: string[]) => void;
}

export type FilterField = SingleFilterField | MultiFilterField;

export const selectedValues = (field: FilterField): readonly string[] =>
  field.values ?? (field.value === (field.emptyValue ?? "") ? [] : [field.value]);

export const writeValues = (field: FilterField, values: readonly string[]) => {
  if (field.values) field.onChange([...values]);
  else field.onChange(values[0] ?? field.emptyValue ?? "");
};

export const matchOption = (option: FilterOption, words: string): boolean =>
  `${option.label} ${option.value} ${option.searchText ?? ""}`.toLowerCase().includes(words);
