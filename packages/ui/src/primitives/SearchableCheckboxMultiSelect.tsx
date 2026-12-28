import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "satin-ui/react";
import {
  cn,
  getSelectTriggerBase,
  searchableSelectPanel,
  selectCheckboxBox,
  selectChevron,
  selectEmptyState,
  selectOptionBase,
  selectOptionIdle,
  selectOptionSelected,
  selectSearchInput,
  selectSearchRow,
  selectTextAction,
  selectTriggerState,
} from "../utils/selectStyles";
import type { ControlSize } from "../utils/controlStyles";
import { resolvePortalContainer } from "../overlays/portalContainer";
import { useSatinFloatingLayer } from "../overlays/useSatinFloatingLayer";
import { ScrollArea } from "./ScrollArea";

export interface SearchableCheckboxMultiSelectOption {
  value: string;
  label: ReactNode;
  searchText?: string;
  /** Full text shown by the native tooltip when the rendered label is truncated. */
  title?: string;
  /** 选中后写在触发器上的文字；label 不是纯文字时要给，否则写的是 searchText。 */
  summary?: string;
  /** Optional fixed trailing content, such as a request count. */
  trailing?: ReactNode;
}

export interface SearchableCheckboxMultiSelectProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: SearchableCheckboxMultiSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  selectFilteredLabel: string;
  deselectFilteredLabel: string;
  selectedCountLabel: (count: number) => string;
  noResultsLabel: string;
  disabled?: boolean;
  "aria-label"?: string;
  /**
   * 由 FormField 注入：`<label htmlFor>` 指到触发器；出错时描边变红、读屏读到错误，
   * 提交校验也能把焦点送过来（`focusFirstInvalid` 找的就是 aria-invalid）。
   */
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  className?: string;
  size?: ControlSize;
  clearLabel?: string;
  onClear?: () => void;
  showClearButton?: boolean;
  maxSummaryItems?: number;
  mobileBreakpoint?: number;
  emptyValueMeansAllSelected?: boolean;
  showFilteredToggleWithoutQuery?: boolean;
  applyMode?: "immediate" | "manual";
  applyLabel?: string;
  cancelLabel?: string;
  selectAllLabel?: string;
  deselectAllLabel?: string;
  emptySelectionLabel?: string;
  emptyValueRepresentsAllSelected?: boolean;
  /** Render the implicit all state as an unrestricted filter with no checked rows. */
  neutralAllSelection?: boolean;
  allSelectionLabel?: string;
  selectionHint?: string;
  /** 触发器右边的「已选 N 项」；触发器窄、摘要里已经写了「+N」时关掉。 */
  showCountBadge?: boolean;
}

function optionText(option: SearchableCheckboxMultiSelectOption): string {
  if (option.summary) return option.summary;
  if (typeof option.label === "string") return option.label;
  return option.searchText ?? option.value;
}

function selectionsEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

export function SearchableCheckboxMultiSelect({
  value,
  onChange,
  options,
  placeholder = "",
  searchPlaceholder = "",
  selectFilteredLabel,
  deselectFilteredLabel,
  selectedCountLabel,
  noResultsLabel,
  disabled = false,
  "aria-label": ariaLabel,
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  className,
  size = "default",
  clearLabel,
  onClear,
  showClearButton = false,
  maxSummaryItems = 2,
  mobileBreakpoint = 640,
  emptyValueMeansAllSelected = false,
  showFilteredToggleWithoutQuery = true,
  applyMode = "immediate",
  applyLabel = "",
  cancelLabel = "",
  selectAllLabel = "",
  deselectAllLabel = "",
  emptySelectionLabel,
  emptyValueRepresentsAllSelected,
  neutralAllSelection = false,
  allSelectionLabel = "",
  selectionHint = "",
  showCountBadge = true,
}: SearchableCheckboxMultiSelectProps) {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const isOpen = open && !disabled;
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const manualApply = applyMode === "manual";
  const committedEmptyMeansAllSelected =
    emptyValueMeansAllSelected &&
    (emptyValueRepresentsAllSelected ?? (value.length === 0 && options.length > 0));

  const sanitizedExplicitValue = useMemo(() => {
    const allowed = new Set(options.map((option) => option.value));
    return value.filter((item, index) => allowed.has(item) && value.indexOf(item) === index);
  }, [options, value]);

  const [draftExplicitValue, setDraftExplicitValue] = useState<string[]>(sanitizedExplicitValue);
  const [draftEmptyMeansAllSelected, setDraftEmptyMeansAllSelected] = useState(
    committedEmptyMeansAllSelected,
  );

  useEffect(() => {
    if (manualApply && isOpen) return;
    setDraftExplicitValue(sanitizedExplicitValue);
    setDraftEmptyMeansAllSelected(committedEmptyMeansAllSelected);
  }, [committedEmptyMeansAllSelected, isOpen, manualApply, sanitizedExplicitValue]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const activeExplicitValue = manualApply ? draftExplicitValue : sanitizedExplicitValue;
  const activeEmptyMeansAllSelected = manualApply
    ? draftEmptyMeansAllSelected
    : committedEmptyMeansAllSelected;

  const implicitAllSelected =
    emptyValueMeansAllSelected && activeEmptyMeansAllSelected && activeExplicitValue.length === 0;

  const effectiveValue = useMemo(
    () =>
      implicitAllSelected
        ? neutralAllSelection
          ? []
          : options.map((option) => option.value)
        : activeExplicitValue,
    [activeExplicitValue, implicitAllSelected, neutralAllSelection, options],
  );

  // 筛选用的多选（neutralAllSelection）里，「全部」只指一项都没勾；一项项勾满仍然是勾选，按钮照写选了什么。
  const allOptionsSelectedExplicitly =
    !neutralAllSelection &&
    !implicitAllSelected && options.length > 0 && activeExplicitValue.length === options.length;

  const showAllSelectionSummary = implicitAllSelected || allOptionsSelectedExplicitly;

  const selectedSet = useMemo(() => new Set(effectiveValue), [effectiveValue]);

  const filteredOptions = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return options;
    return options.filter((option) => {
      const searchText = (option.searchText ?? option.value).toLowerCase();
      const labelText = optionText(option).toLowerCase();
      return searchText.includes(keyword) || labelText.includes(keyword);
    });
  }, [options, query]);

  const visibleValues = useMemo(
    () => filteredOptions.map((option) => option.value),
    [filteredOptions],
  );

  const allVisibleSelected =
    visibleValues.length > 0 && visibleValues.every((optionValue) => selectedSet.has(optionValue));

  const hasQuery = query.trim().length > 0;
  const showFilteredToggle =
    hasQuery || (showFilteredToggleWithoutQuery && !showAllSelectionSummary);

  const closeDropdown = useCallback(
    (discardDraft: boolean) => {
      if (discardDraft && manualApply) {
        setDraftExplicitValue(sanitizedExplicitValue);
        setDraftEmptyMeansAllSelected(committedEmptyMeansAllSelected);
      }
      setOpen(false);
      setQuery("");
    },
    [committedEmptyMeansAllSelected, manualApply, sanitizedExplicitValue],
  );

  const floating = useSatinFloatingLayer({
    open: isOpen,
    anchorRef: triggerRef,
    panelRef: dropdownRef,
    placement: "bottom",
    align: "start",
    gap: 6,
    margin: 8,
    onClose: (_reason, refocus) => {
      closeDropdown(manualApply);
      if (refocus) triggerRef.current?.focus({ preventScroll: true });
    },
  });

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex(filteredOptions.length > 0 ? 0 : -1);
  }, [filteredOptions.length, isOpen, query]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const target = dropdownRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, isOpen]);

  const normalizeSelection = useCallback(
    (next: string[]) => {
      const allowed = new Set(options.map((option) => option.value));
      return next.filter((item, index) => allowed.has(item) && next.indexOf(item) === index);
    },
    [options],
  );

  const updateSelection = useCallback(
    (next: string[], nextEmptyMeansAllSelected = false) => {
      const unique = normalizeSelection(next);
      const representsAll =
        emptyValueMeansAllSelected &&
        (nextEmptyMeansAllSelected || (neutralAllSelection && unique.length === 0));
      if (manualApply) {
        setDraftExplicitValue(representsAll ? [] : unique);
        setDraftEmptyMeansAllSelected(representsAll);
        return;
      }
      onChange(
        representsAll && !neutralAllSelection ? options.map((option) => option.value) : unique,
      );
    },
    [
      emptyValueMeansAllSelected,
      manualApply,
      neutralAllSelection,
      normalizeSelection,
      onChange,
      options,
    ],
  );

  const toggleOption = useCallback(
    (optionValue: string) => {
      if (selectedSet.has(optionValue)) {
        updateSelection(effectiveValue.filter((item) => item !== optionValue));
        return;
      }
      // In neutral-all mode the unrestricted state has no checked rows, so the
      // first click directly selects that item instead of excluding it from all.
      updateSelection([...effectiveValue, optionValue]);
    },
    [effectiveValue, selectedSet, updateSelection],
  );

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
        toggleOption(filteredOptions[activeIndex].value);
      }
    },
    [activeIndex, filteredOptions, toggleOption],
  );

  const toggleFiltered = useCallback(() => {
    if (visibleValues.length === 0) return;
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleValues);
      updateSelection(effectiveValue.filter((item) => !visibleSet.has(item)));
      return;
    }
    updateSelection([...effectiveValue, ...visibleValues]);
  }, [allVisibleSelected, effectiveValue, updateSelection, visibleValues]);

  const selectAllOptions = useCallback(() => {
    if (options.length === 0 || allOptionsSelectedExplicitly || implicitAllSelected) return;
    updateSelection(options.map((option) => option.value));
  }, [allOptionsSelectedExplicitly, implicitAllSelected, options, updateSelection]);

  const deselectAllOptions = useCallback(() => {
    updateSelection([]);
  }, [updateSelection]);

  const applyDraftSelection = useCallback(() => {
    if (!manualApply) return;
    onChange(
      draftEmptyMeansAllSelected && !neutralAllSelection
        ? options.map((option) => option.value)
        : normalizeSelection(draftExplicitValue),
    );
    closeDropdown(false);
  }, [
    closeDropdown,
    draftEmptyMeansAllSelected,
    draftExplicitValue,
    manualApply,
    neutralAllSelection,
    normalizeSelection,
    onChange,
    options,
  ]);

  const hasPendingChanges =
    manualApply &&
    (!selectionsEqual(draftExplicitValue, sanitizedExplicitValue) ||
      draftEmptyMeansAllSelected !== committedEmptyMeansAllSelected);

  const selectedSummary = useMemo(() => {
    if (showAllSelectionSummary) return placeholder;
    if (activeExplicitValue.length === 0) {
      return emptySelectionLabel ?? selectedCountLabel(0);
    }
    const labels = activeExplicitValue
      .slice(0, maxSummaryItems)
      .map((item) =>
        optionText(options.find((option) => option.value === item) ?? { value: item, label: item }),
      )
      .join(", ");
    return activeExplicitValue.length > maxSummaryItems
      ? `${labels} +${activeExplicitValue.length - maxSummaryItems}`
      : labels;
  }, [
    activeExplicitValue,
    maxSummaryItems,
    emptySelectionLabel,
    options,
    placeholder,
    showAllSelectionSummary,
  ]);

  const showSelectionBadge =
    showCountBadge && activeExplicitValue.length > 0 && !showAllSelectionSummary;

  const handleClear = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (onClear) {
        if (manualApply) {
          setDraftExplicitValue([]);
          setDraftEmptyMeansAllSelected(emptyValueMeansAllSelected);
        }
        onClear();
        closeDropdown(false);
        return;
      }
      updateSelection([]);
      setQuery("");
    },
    [closeDropdown, emptyValueMeansAllSelected, manualApply, onClear, updateSelection],
  );

  const isNarrow = typeof window !== "undefined" && window.innerWidth < mobileBreakpoint;
  const maxPanelHeight = Math.min(isNarrow ? 420 : 360, floating.availableHeight);
  const listChromeHeight = (manualApply ? 132 : 84) + (selectionHint ? 14 : 0);
  const listMaxHeight = Math.max(96, maxPanelHeight - listChromeHeight);
  const desktopMinWidth = Math.max(
    floating.anchorWidth,
    options.some((option) => option.trailing) ? 300 : 260,
  );

  return (
    <>
      <div className={cn("group/multi-select relative", className)}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          data-state={selectTriggerState(isOpen)}
          onClick={() => {
            if (!open && manualApply) {
              setDraftExplicitValue(sanitizedExplicitValue);
              setDraftEmptyMeansAllSelected(committedEmptyMeansAllSelected);
            }
            setOpen((current) => !current);
          }}
          onKeyDown={(event) => {
            if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen) {
              event.preventDefault();
              if (manualApply) {
                setDraftExplicitValue(sanitizedExplicitValue);
                setDraftEmptyMeansAllSelected(committedEmptyMeansAllSelected);
              }
              setOpen(true);
            }
          }}
          className={cn(getSelectTriggerBase(size), "w-full justify-between text-left")}
        >
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-left",
              size === "sm" ? "leading-4" : "leading-5",
              (activeExplicitValue.length === 0 || showAllSelectionSummary) &&
                "text-[var(--sn-label3)]",
            )}
          >
            {selectedSummary}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {showSelectionBadge ? (
              <span className="rounded-full bg-[var(--sn-fill-subtle)] px-2 py-0.5 text-xs leading-4 font-medium text-[var(--sn-label)]">
                {selectedCountLabel(activeExplicitValue.length)}
              </span>
            ) : null}
            <Icon
              name="chevron-down"
              size={16}
              className={cn(
                selectChevron,
                showSelectionBadge &&
                  showClearButton &&
                  "group-hover/multi-select:opacity-0 group-focus-within/multi-select:opacity-0",
                isOpen && "rotate-180",
              )}
            />
          </span>
        </button>
        {value.length > 0 && showClearButton && !disabled ? (
          <button
            type="button"
            aria-label={clearLabel}
            onClick={handleClear}
            className={cn(
              "sn-btn sn-ghost sn-xs sn-ibtn absolute top-1/2 right-3 z-10 !h-5 !w-5 -translate-y-1/2",
              "pointer-events-none opacity-0",
              "group-hover/multi-select:pointer-events-auto group-hover/multi-select:opacity-100",
              "group-focus-within/multi-select:pointer-events-auto group-focus-within/multi-select:opacity-100",
            )}
          >
            <Icon name="x" size={12} />
          </button>
        ) : null}
      </div>

      {floating.mounted && !disabled
        ? createPortal(
            <div
              ref={dropdownRef}
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={ariaLabel}
              aria-hidden={floating.isOpen ? undefined : true}
              data-side={floating.side}
              data-state={floating.isOpen ? "open" : "closed"}
              style={
                isNarrow
                  ? {
                      top: floating.top,
                      left: 12,
                      right: 12,
                      width: "auto",
                      maxHeight: maxPanelHeight,
                      transformOrigin: floating.origin,
                    }
                  : {
                      top: floating.top,
                      left: floating.left,
                      minWidth:
                        floating.maxWidth > 0
                          ? Math.min(desktopMinWidth, Math.min(Math.max(420, floating.anchorWidth), floating.maxWidth))
                          : desktopMinWidth,
                      maxWidth:
                        floating.maxWidth > 0
                          ? `${Math.min(Math.max(420, floating.anchorWidth), floating.maxWidth)}px`
                          : "min(420px, calc(100vw - 16px))",
                      maxHeight: maxPanelHeight,
                      transformOrigin: floating.origin,
                    }
              }
              className={cn(
                searchableSelectPanel,
                floating.isOpen ? "sn-open" : null,
                floating.up ? "sn-up" : null,
                floating.end ? "sn-end" : null,
              )}
            >
              <div className={cn(selectSearchRow, "shrink-0")}>
                <Icon name="search" size={14} className="shrink-0 text-[var(--sn-label3)]" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={searchPlaceholder}
                  aria-controls={listboxId}
                  aria-activedescendant={
                    activeIndex >= 0 && activeIndex < filteredOptions.length
                      ? `${listboxId}-opt-${activeIndex}`
                      : undefined
                  }
                  className={selectSearchInput}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              {selectAllLabel || neutralAllSelection || showFilteredToggle || selectionHint ? (
                <div className="flex items-center justify-between gap-2 border-b border-[var(--sn-line)] py-2 pr-2 pl-3">
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block text-xs font-medium",
                        // 「全部」是当前生效的选择：简约风格用强调色，多彩风格沿用绿色。
                        showAllSelectionSummary
                          ? "text-sn-accent-ink colorful:text-emerald-600 colorful:dark:text-emerald-300"
                          : "text-[var(--sn-label2)]",
                      )}
                    >
                      {showAllSelectionSummary
                        ? placeholder
                        : selectedCountLabel(effectiveValue.length)}
                    </span>
                    {selectionHint ? (
                      <span className="mt-0.5 block truncate text-2xs text-[var(--sn-label3)]">
                        {selectionHint}
                      </span>
                    ) : null}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {neutralAllSelection ? (
                      <button
                        type="button"
                        onClick={() => updateSelection([], true)}
                        disabled={options.length === 0 || showAllSelectionSummary}
                        className={cn(selectTextAction, "disabled:cursor-default")}
                      >
                        {allSelectionLabel || placeholder}
                      </button>
                    ) : selectAllLabel ? (
                      <button
                        type="button"
                        onClick={showAllSelectionSummary ? deselectAllOptions : selectAllOptions}
                        disabled={
                          options.length === 0 ||
                          (!deselectAllLabel &&
                            (allOptionsSelectedExplicitly || implicitAllSelected))
                        }
                        className={selectTextAction}
                      >
                        {showAllSelectionSummary && deselectAllLabel
                          ? deselectAllLabel
                          : selectAllLabel}
                      </button>
                    ) : null}
                    {showFilteredToggle ? (
                      <button
                        type="button"
                        onClick={toggleFiltered}
                        disabled={visibleValues.length === 0}
                        className={selectTextAction}
                      >
                        {allVisibleSelected ? deselectFilteredLabel : selectFilteredLabel}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <ScrollArea
                className="min-h-0 flex-1 [&_[data-scroll-area-scrollbar='y']]:right-1"
                viewportClassName="!h-auto"
                viewportStyle={{ maxHeight: listMaxHeight }}
                contentClassName="space-y-0.5 p-[var(--sn-menu-pad)]"
                scrollbarVisibility="always"
                scrollbarTrackInset={4}
                edgeFade={24}
              >
                {filteredOptions.length === 0 ? (
                  <div className={selectEmptyState}>{noResultsLabel}</div>
                ) : (
                  filteredOptions.map((option, index) => {
                    const checked = selectedSet.has(option.value);
                    return (
                      <button
                        key={option.value}
                        id={`${listboxId}-opt-${index}`}
                        data-option-index={index}
                        type="button"
                        role="option"
                        aria-selected={checked}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => toggleOption(option.value)}
                        className={cn(
                          selectOptionBase,
                          checked ? selectOptionSelected : selectOptionIdle,
                          activeIndex === index ? "sn-hl" : null,
                        )}
                      >
                        <span className={cn("sn-option-slot", selectCheckboxBox(checked))} aria-hidden="true">
                          {checked ? <Icon name="check" size={12} /> : null}
                        </span>
                        <span
                          className={cn(
                            "min-w-0 flex-1 text-left",
                            typeof option.label === "string" ? "truncate" : null,
                          )}
                          title={
                            option.title ??
                            (typeof option.label === "string" ? option.label : undefined)
                          }
                        >
                          {option.label}
                        </span>
                        {option.trailing ? (
                          <>
                            <span className="sr-only">, </span>
                            <span className="sn-option-slot inline-flex flex-none shrink-0 items-center">
                              {option.trailing}
                            </span>
                          </>
                        ) : null}
                      </button>
                    );
                  })
                )}
              </ScrollArea>
              {manualApply ? (
                <div className="flex items-center justify-end gap-2 border-t border-[var(--sn-line)] px-3 py-2">
                  <button
                    type="button"
                    onClick={() => closeDropdown(true)}
                    className={selectTextAction}
                  >
                    {cancelLabel}
                  </button>
                  <button
                    type="button"
                    onClick={applyDraftSelection}
                    disabled={!hasPendingChanges}
                    className="sn-btn sn-primary sn-xs"
                  >
                    {applyLabel}
                  </button>
                </div>
              ) : null}
            </div>,
            resolvePortalContainer(triggerRef.current),
          )
        : null}
    </>
  );
}
