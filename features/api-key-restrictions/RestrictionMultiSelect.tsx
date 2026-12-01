import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "@code-proxy/ui/icons";
import {
  cn,
  getSelectTriggerBase,
  resolvePortalContainer,
  searchableSelectPanel,
  selectCheckboxBox,
  selectEmptyState,
  selectOptionBase,
  selectOptionIdle,
  selectOptionSelected,
  selectSearchInput,
  selectSearchRow,
  selectTextAction,
  selectTriggerState,
  useSatinFloatingLayer,
  type MultiSelectOption,
  ScrollFade,
} from "@code-proxy/ui";

interface RestrictionMultiSelectProps {
  options: MultiSelectOption[];
  value: string[];
  onChange: (selected: string[]) => void;
  placeholder?: string;
  unrestrictedLabel: string;
  selectedCountLabel: (count: number) => string;
  searchPlaceholder: string;
  selectFilteredLabel: string;
  clearRestrictionLabel: string;
  noResultsLabel: string;
  disabled?: boolean;
  className?: string;
  /** 由 FormField 注入：标签点得到触发器，读屏能把标签和说明读出来。 */
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}

function normalizeSelection(options: MultiSelectOption[], selected: string[]): string[] {
  if (selected.length === 0) return [];

  const allowed = new Set(options.map((option) => option.value));
  const next = selected.filter(
    (item, index) => allowed.has(item) && selected.indexOf(item) === index,
  );
  if (next.length === 0 || (options.length > 1 && next.length === options.length)) {
    return [];
  }
  return next;
}

export function RestrictionMultiSelect({
  options,
  value,
  onChange,
  placeholder = "",
  unrestrictedLabel,
  selectedCountLabel,
  searchPlaceholder,
  selectFilteredLabel,
  clearRestrictionLabel,
  noResultsLabel,
  disabled = false,
  className = "",
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: RestrictionMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const isOpen = open && !disabled;
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selectedValues = useMemo(() => normalizeSelection(options, value), [options, value]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const floating = useSatinFloatingLayer({
    open: isOpen,
    anchorRef: triggerRef,
    panelRef: dropdownRef,
    placement: "bottom",
    align: "start",
    gap: 6,
    margin: 8,
    onClose: (_reason, refocus) => {
      setOpen(false);
      setSearch("");
      if (refocus) triggerRef.current?.focus({ preventScroll: true });
    },
  });

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    if (!search) return options;
    const keyword = search.toLowerCase();
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(keyword) ||
        option.value.toLowerCase().includes(keyword),
    );
  }, [options, search]);

  const labelMap = useMemo(() => {
    const map = new Map<string, { label: string; icon?: ReactNode }>();
    options.forEach((option) => map.set(option.value, { label: option.label, icon: option.icon }));
    return map;
  }, [options]);

  const commitSelection = useCallback(
    (next: string[]) => {
      onChange(normalizeSelection(options, next));
    },
    [onChange, options],
  );

  const toggle = useCallback(
    (optionValue: string) => {
      if (selectedSet.has(optionValue)) {
        commitSelection(selectedValues.filter((valueItem) => valueItem !== optionValue));
        return;
      }
      commitSelection([...selectedValues, optionValue]);
    },
    [commitSelection, selectedSet, selectedValues],
  );

  const selectFiltered = useCallback(() => {
    const visibleValues = filteredOptions.map((option) => option.value);
    if (visibleValues.length === 0) return;
    commitSelection([...selectedValues, ...visibleValues]);
  }, [commitSelection, filteredOptions, selectedValues]);

  const clearRestriction = useCallback(() => {
    onChange([]);
  }, [onChange]);

  useEffect(() => {
    if (!isOpen) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex(filteredOptions.length > 0 ? 0 : -1);
  }, [filteredOptions.length, isOpen, search]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const target = dropdownRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, isOpen]);

  const handleSearchKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.nativeEvent.isComposing) return;
      const count = filteredOptions.length;
      if (event.key === "ArrowDown") {
        if (count === 0) return;
        event.preventDefault();
        setActiveIndex((current) => (current < 0 ? 0 : (current + 1) % count));
        return;
      }
      if (event.key === "ArrowUp") {
        if (count === 0) return;
        event.preventDefault();
        setActiveIndex((current) => (current <= 0 ? count - 1 : (current - 1) % count));
        return;
      }
      if (event.key === "Home") {
        if (count === 0) return;
        event.preventDefault();
        setActiveIndex(0);
        return;
      }
      if (event.key === "End") {
        if (count === 0) return;
        event.preventDefault();
        setActiveIndex(count - 1);
        return;
      }
      if (event.key === "Enter" && activeIndex >= 0 && activeIndex < count) {
        event.preventDefault();
        toggle(filteredOptions[activeIndex].value);
      }
    },
    [activeIndex, filteredOptions, toggle],
  );

  const triggerSummary = useMemo(() => {
    if (selectedValues.length === 0) {
      return (
        // 「不限制」：简约风格是中性淡底；多彩风格是绿色胶囊，勾跟随胶囊的字色。
        <span className="inline-flex items-center gap-1 rounded-full bg-sn-label/[0.05] px-2 py-0.5 text-xs font-medium text-sn-label2 dark:bg-white/[0.07] colorful:bg-emerald-50 colorful:text-emerald-700 colorful:dark:bg-emerald-500/15 colorful:dark:text-emerald-300">
          <Check size={12} className="text-sn-label3 colorful:text-current" />
          {unrestrictedLabel}
        </span>
      );
    }

    return (
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex rounded-full bg-sn-label/[0.05] px-2 py-0.5 text-xs font-medium text-sn-label dark:bg-white/[0.07]">
          {selectedCountLabel(selectedValues.length)}
        </span>
        <span className="min-w-0 truncate text-xs font-normal text-sn-label3">
          {selectedValues
            .slice(0, 2)
            .map((item) => labelMap.get(item)?.label || item)
            .join(", ")}
          {selectedValues.length > 2 ? ` +${selectedValues.length - 2}` : ""}
        </span>
      </div>
    );
  }, [labelMap, selectedCountLabel, selectedValues, unrestrictedLabel]);

  const dropdown = floating.mounted && !disabled
    ? createPortal(
        <div
          ref={dropdownRef}
          aria-hidden={floating.isOpen ? undefined : true}
          style={{
            top: floating.top,
            left: floating.left,
            minWidth: Math.max(floating.anchorWidth, 240),
            maxWidth: "min(420px, calc(100vw - 16px))",
            maxHeight: Math.min(320, floating.availableHeight),
            transformOrigin: floating.origin,
          }}
          data-state={floating.isOpen ? "open" : "closed"}
          data-side={floating.side}
          className={cn(
            searchableSelectPanel,
            floating.isOpen ? "sn-open" : null,
            floating.up ? "sn-up" : null,
            floating.end ? "sn-end" : null,
          )}
        >
          <div className={cn(selectSearchRow, "shrink-0")}>
            <Search size={14} className="shrink-0 text-[var(--sn-label3)]" aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder}
              className={selectSearchInput}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-[var(--sn-line)] py-2 pr-2 pl-3.5">
            <span
              className={`text-xs font-medium text-[var(--sn-label3)] ${
                selectedValues.length === 0 ? "colorful:text-emerald-600 colorful:dark:text-emerald-300" : ""
              }`}
            >
              {selectedValues.length === 0
                ? unrestrictedLabel
                : selectedCountLabel(selectedValues.length)}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={selectFiltered}
                disabled={filteredOptions.length === 0}
                className={selectTextAction}
              >
                {selectFilteredLabel}
              </button>
              <button
                type="button"
                onClick={clearRestriction}
                className={selectTextAction}
              >
                {clearRestrictionLabel}
              </button>
            </div>
          </div>
          <ScrollFade className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
            {filteredOptions.length === 0 ? (
              <div className={selectEmptyState}>{noResultsLabel}</div>
            ) : (
              filteredOptions.map((option, index) => {
                const checked = selectedSet.has(option.value);
                return (
                  <button
                    key={option.value}
                    data-option-index={index}
                    type="button"
                    aria-pressed={checked}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => toggle(option.value)}
                    className={cn(
                      selectOptionBase,
                      checked ? selectOptionSelected : selectOptionIdle,
                      activeIndex === index ? "sn-hl" : null,
                    )}
                  >
                    <span className={selectCheckboxBox(checked)} aria-hidden="true">
                      {checked && <Check size={12} />}
                    </span>
                    {option.icon && (
                      <span className="inline-flex flex-none shrink-0 items-center">{option.icon}</span>
                    )}
                    <span
                      className="min-w-0 flex-1 truncate text-left font-mono text-xs"
                      title={option.label}
                    >
                      {option.label}
                    </span>
                  </button>
                );
              })
            )}
          </ScrollFade>
        </div>,
        resolvePortalContainer(triggerRef.current),
      )
    : null;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        // 与 Select 一样是「只能选、不能打字」的 combobox：名称来自字段标签，当前选择作为它的值
        // 被读出来；若还是普通 button，接上标签后读屏就只剩标签、听不到选了什么。
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        data-state={selectTriggerState(isOpen)}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`${getSelectTriggerBase()} w-full text-left`}
      >
        <div className="min-w-0 flex-1">
          {options.length === 0 ? (
            <span className="font-normal text-[var(--sn-label3)]">{placeholder}</span>
          ) : (
            triggerSummary
          )}
        </div>
        <ChevronDown
          size={16}
          className={`flex-shrink-0 text-[var(--sn-label3)] transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {dropdown}
    </div>
  );
}
