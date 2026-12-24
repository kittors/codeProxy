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
  selectChevron,
  selectEmptyState,
  selectOptionBase,
  selectOptionIdle,
  selectOptionSelected,
  selectSearchInput,
  selectSearchRow,
  selectTriggerGhost,
  selectTriggerState,
} from "../utils/selectStyles";
import type { ControlSize } from "../utils/controlStyles";
import { useTranslation } from "react-i18next";
import { useScrollFade } from "../hooks/useScrollFade";
import { resolvePortalContainer } from "../overlays/portalContainer";
import { useSatinFloatingLayer } from "../overlays/useSatinFloatingLayer";
import {
  SELECT_VIRTUALIZE_THRESHOLD,
  useVirtualSelectList,
} from "./useVirtualSelectList";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface SearchableSelectOption {
  value: string;
  label: ReactNode;
  triggerLabel?: ReactNode;
  /** searchable text (defaults to value if omitted) */
  searchText?: string;
  /** Optional leading icon shown before the label in the list and trigger. */
  icon?: ReactNode;
  /**
   * Optional trailing content (e.g. count pill) rendered immediately after the
   * label text. The selection checkmark always stays at the far right.
   */
  trailing?: ReactNode;
  action?: {
    label: string;
    icon: ReactNode;
    onClick: () => void;
    className?: string;
  };
}

export interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  allowCreate?: boolean;
  normalizeCreateValue?: (value: string) => string;
  createLabel?: (value: string) => ReactNode;
  onCreate?: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  "aria-label"?: string;
  /**
   * 由 FormField 注入：`<label htmlFor>` 指到触发器；出错时描边变红、读屏读到错误，
   * 提交校验也能把焦点送过来（`focusFirstInvalid` 找的就是 aria-invalid）。
   */
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  name?: string;
  className?: string;
  disabled?: boolean;
  size?: ControlSize;
  dropdownMinWidth?: number;
  /** Floating panel alignment relative to the trigger (defaults to "start"). */
  align?: "start" | "center" | "end";
  /**
   * `ghost`：无边框、无底色的胶囊，只在悬停 / 展开时铺浅灰叠层，放在顶栏这类不想显得
   * 「这里有个表单控件」的位置（如切换租户）。默认是带细描边的标准触发器。
   */
  variant?: "default" | "ghost";
  /** 铺满父容器宽度（在 FormField 中推荐开启）。 */
  fullWidth?: boolean;
  /** 本地过滤或远程搜索模式（remote 模式下不做本地二次过滤，由调用方按 onSearchChange 返回 options）。 */
  filterMode?: "local" | "remote";
  /** 搜索关键词变化回调（包含展开重置与点击清空）。 */
  onSearchChange?: (query: string) => void;
  /** 下拉面板展开/收起回调，便于远程数据源按需懒加载。 */
  onOpenChange?: (open: boolean) => void;
  /** 首次加载或远程搜索中的加载态。 */
  loading?: boolean;
  /** 加载下一页中的状态。 */
  loadingMore?: boolean;
  /** 是否还有更多分页数据。 */
  hasMore?: boolean;
  /** 列表滚动接近底部或点击“加载更多”时触发。 */
  onLoadMore?: () => void;
  /** 远程匹配总数，用于底部展示“已显示 X / 共 Y 项”。 */
  totalCount?: number;
  /** 当当前选中值不在当前分页结果中时，用该兜底项保证触发器完整回显。 */
  selectedOptionFallback?: SearchableSelectOption | null;
  /** 自定义空结果提示文案。 */
  emptyMessage?: ReactNode;
  /** 虚拟滚动行高估算（默认 36px，双行富内容项建议传 54）。 */
  itemEstimateHeight?: number;
  /** 触发虚拟滚动的最小选项数（默认 40）。 */
  virtualizeThreshold?: number;
  /** 面板最大宽度上限（默认 460px，仍受弹窗与视口可用宽度夹紧）。 */
  panelMaxWidth?: number;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

function OptionContent({
  icon,
  label,
  trailing,
  selected,
}: {
  icon?: ReactNode;
  label: ReactNode;
  trailing?: ReactNode;
  selected: boolean;
}) {
  const title = typeof label === "string" ? label : undefined;
  return (
    <>
      {icon ? (
        <span className="sn-option-slot inline-flex flex-none shrink-0 items-center">{icon}</span>
      ) : null}
      <span
        className={cn("min-w-0 flex-1 text-left", typeof label === "string" ? "truncate" : null)}
        title={title}
      >
        {label}
      </span>
      {trailing ? (
        <span className="sn-option-slot inline-flex flex-none shrink-0 items-center">
          {trailing}
        </span>
      ) : null}
      <span className="sn-option-check ml-auto inline-flex h-4 w-4 flex-none shrink-0 items-center justify-center">
        {selected ? <Icon name="check" size={16} className="text-[var(--sn-label)]" /> : null}
      </span>
    </>
  );
}

export function SearchableSelect({
  value,
  onChange,
  options,
  allowCreate = false,
  normalizeCreateValue = (next) => next.trim(),
  createLabel,
  onCreate,
  placeholder = "",
  searchPlaceholder = "",
  "aria-label": ariaLabel,
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  name,
  className,
  disabled = false,
  size = "default",
  dropdownMinWidth = 0,
  align = "start",
  variant = "default",
  fullWidth = true,
  filterMode = "local",
  onSearchChange,
  onOpenChange,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  totalCount,
  selectedOptionFallback = null,
  emptyMessage,
  itemEstimateHeight = 36,
  virtualizeThreshold = SELECT_VIRTUALIZE_THRESHOLD,
  panelMaxWidth = 460,
}: SearchableSelectProps) {
  const { t } = useTranslation();
  const listboxId = useId();
  const [open, setOpenState] = useState(false);
  const isOpen = open && !disabled;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const listFade = useScrollFade<HTMLDivElement>({
    enabled: isOpen,
    size: 24,
    scroller: scrollContainerRef,
  });
  const [query, setQueryState] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onSearchChangeRef = useRef(onSearchChange);
  onSearchChangeRef.current = onSearchChange;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const setOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setOpenState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      if (resolved !== prev) {
        onOpenChangeRef.current?.(resolved);
      }
      return resolved;
    });
  }, []);

  const updateQuery = useCallback((nextQuery: string) => {
    setQueryState(nextQuery);
    onSearchChangeRef.current?.(nextQuery);
  }, []);

  const floating = useSatinFloatingLayer({
    open: isOpen,
    anchorRef: triggerRef,
    panelRef: listRef,
    placement: "bottom",
    align,
    gap: 6,
    margin: 8,
    onClose: (_reason, refocus) => {
      setOpen(false);
      if (refocus) triggerRef.current?.focus({ preventScroll: true });
    },
  });

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled, setOpen]);

  // Focus search input on open and reset stale search query.
  useEffect(() => {
    if (isOpen) {
      setQueryState("");
      onSearchChangeRef.current?.("");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const selectedOption = useMemo(() => {
    const match = options.find((o) => o.value === value);
    if (match) return match;
    if (selectedOptionFallback && selectedOptionFallback.value === value) {
      return selectedOptionFallback;
    }
    return null;
  }, [options, selectedOptionFallback, value]);

  const selectedLabel = useMemo(() => {
    if (!selectedOption) return null;
    if (selectedOption.triggerLabel != null) return selectedOption.triggerLabel;
    return (
      <span className="inline-flex max-w-full min-w-0 items-center gap-2">
        {selectedOption.icon ? (
          <span className="inline-flex flex-none shrink-0 items-center">{selectedOption.icon}</span>
        ) : null}
        <span className="min-w-0 truncate">{selectedOption.label}</span>
        {selectedOption.trailing ? (
          <span className="inline-flex flex-none shrink-0 items-center">
            {selectedOption.trailing}
          </span>
        ) : null}
      </span>
    );
  }, [selectedOption]);

  const filtered = useMemo(() => {
    if (filterMode === "remote") return options;
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    return options.filter((o) => {
      const haystack = `${o.searchText ?? o.value} ${typeof o.label === "string" ? o.label : ""}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [filterMode, options, query]);

  const createValue = query.trim();
  const canCreate = useMemo(() => {
    if (!allowCreate || !createValue) return false;
    const key = normalizeCreateValue(createValue).toLowerCase();
    if (!key) return false;
    return !options.some((option) => {
      const labelText = typeof option.label === "string" ? option.label : "";
      return (
        option.value.toLowerCase() === key ||
        (option.searchText ?? "").toLowerCase() === key ||
        labelText.toLowerCase() === key
      );
    });
  }, [allowCreate, createValue, normalizeCreateValue, options]);

  const handleSelect = useCallback(
    (v: string, refocus = false) => {
      onChange(v);
      setOpen(false);
      if (refocus) triggerRef.current?.focus({ preventScroll: true });
    },
    [onChange, setOpen],
  );

  const handleCreate = useCallback(
    (refocus = false) => {
      const next = normalizeCreateValue(createValue);
      if (!next) return;
      if (onCreate) onCreate(next);
      else onChange(next);
      setOpen(false);
      if (refocus) triggerRef.current?.focus({ preventScroll: true });
    },
    [createValue, normalizeCreateValue, onChange, onCreate, setOpen],
  );

  const totalNavigable = filtered.length + (canCreate ? 1 : 0);

  const virtualList = useVirtualSelectList({
    enabled: isOpen,
    count: filtered.length,
    scrollRef: scrollContainerRef,
    estimateSize: itemEstimateHeight,
    activeIndex: activeIndex < filtered.length ? activeIndex : -1,
    threshold: virtualizeThreshold,
    hasMore,
    loadingMore,
    onLoadMore,
  });

  // Sync keyboard highlight when opening or filtering options.
  useEffect(() => {
    if (!isOpen) {
      setActiveIndex(-1);
      return;
    }
    if (totalNavigable === 0) {
      setActiveIndex(-1);
      return;
    }
    if (query.trim()) {
      setActiveIndex(0);
      return;
    }
    const selectedIdx = filtered.findIndex((opt) => opt.value === value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [filtered, isOpen, query, totalNavigable, value]);

  // Keep the keyboard-highlighted option visible within non-virtualized lists.
  useEffect(() => {
    if (!isOpen || activeIndex < 0 || virtualList.virtualized) return;
    const target = listRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, isOpen, virtualList.virtualized]);

  useEffect(() => {
    if (!isOpen) return;
    listFade.measure();
  }, [filtered.length, isOpen, listFade, loading]);

  const handleSearchKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === "ArrowDown") {
        if (totalNavigable === 0) return;
        event.preventDefault();
        setActiveIndex((current) => (current < 0 ? 0 : (current + 1) % totalNavigable));
        return;
      }
      if (event.key === "ArrowUp") {
        if (totalNavigable === 0) return;
        event.preventDefault();
        setActiveIndex((current) =>
          current <= 0 ? totalNavigable - 1 : (current - 1) % totalNavigable,
        );
        return;
      }
      if (event.key === "Home") {
        if (totalNavigable === 0) return;
        event.preventDefault();
        setActiveIndex(0);
        return;
      }
      if (event.key === "End") {
        if (totalNavigable === 0) return;
        event.preventDefault();
        setActiveIndex(totalNavigable - 1);
        return;
      }
      if (event.key === "Enter" && activeIndex >= 0 && activeIndex < totalNavigable) {
        event.preventDefault();
        if (activeIndex < filtered.length) {
          handleSelect(filtered[activeIndex].value, true);
        } else if (canCreate) {
          handleCreate(true);
        }
      }
    },
    [activeIndex, canCreate, filtered, handleCreate, handleSelect, totalNavigable],
  );

  const triggerTitle =
    typeof selectedOption?.triggerLabel === "string"
      ? selectedOption.triggerLabel
      : typeof selectedOption?.label === "string"
        ? selectedOption.label
        : selectedOption?.searchText;

  const desiredMinWidth = Math.max(
    floating.anchorWidth,
    options.some((opt) => opt.trailing || opt.action) ? 280 : 240,
    dropdownMinWidth,
  );
  const resolvedMaxWidthNumber =
    floating.maxWidth > 0
      ? Math.min(Math.max(panelMaxWidth, floating.anchorWidth), floating.maxWidth)
      : 0;
  const resolvedMinWidth =
    resolvedMaxWidthNumber > 0
      ? Math.min(desiredMinWidth, resolvedMaxWidthNumber)
      : desiredMinWidth;
  const resolvedMaxWidth =
    resolvedMaxWidthNumber > 0
      ? `${resolvedMaxWidthNumber}px`
      : `min(${panelMaxWidth}px, calc(100vw - 16px))`;

  const renderOption = (opt: SearchableSelectOption, index: number) => {
    const selected = opt.value === value;
    const highlighted = activeIndex === index;
    const optionId = `${listboxId}-opt-${index}`;
    const optionClassName = cn(
      selectOptionBase,
      selected ? selectOptionSelected : selectOptionIdle,
      highlighted ? "sn-hl" : null,
    );
    if (opt.action) {
      return (
        <div
          key={opt.value}
          id={optionId}
          data-option-index={index}
          role="option"
          aria-selected={selected}
          onMouseEnter={() => setActiveIndex(index)}
          className={cn(optionClassName, "pr-1")}
        >
          <button
            type="button"
            onClick={() => handleSelect(opt.value)}
            className="sn-option-main flex min-w-0 flex-1 gap-2 text-left outline-none"
          >
            <OptionContent
              icon={opt.icon}
              label={opt.label}
              trailing={opt.trailing}
              selected={selected}
            />
          </button>
          <button
            type="button"
            aria-label={opt.action.label}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              opt.action?.onClick();
            }}
            className={cn(
              "sn-btn sn-ghost-danger sn-xs sn-ibtn shrink-0",
              opt.action.className,
            )}
          >
            {opt.action.icon}
          </button>
        </div>
      );
    }
    return (
      <button
        key={opt.value}
        id={optionId}
        data-option-index={index}
        type="button"
        role="option"
        aria-selected={selected}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => handleSelect(opt.value)}
        className={optionClassName}
      >
        <OptionContent
          icon={opt.icon}
          label={opt.label}
          trailing={opt.trailing}
          selected={selected}
        />
      </button>
    );
  };

  const showFooterBar =
    hasMore ||
    loadingMore ||
    (typeof totalCount === "number" && totalCount > 0 && (totalCount > filtered.length || filterMode === "remote"));

  return (
    <>
      {name ? <input type="hidden" name={name} value={value} /> : null}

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
        title={triggerTitle}
        disabled={disabled}
        data-state={selectTriggerState(isOpen)}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          variant === "ghost" ? selectTriggerGhost : getSelectTriggerBase(size),
          variant !== "ghost" && fullWidth ? "w-full" : null,
          className,
        )}
      >
        <span
          className={cn(
            "inline-flex min-w-0 flex-1 items-center text-left",
            size === "sm" || variant === "ghost" ? "leading-4" : "leading-5",
          )}
        >
          {selectedLabel ?? (
            <span className="min-w-0 truncate text-[var(--sn-label3)]">{placeholder}</span>
          )}
        </span>
        <Icon
          name="chevron-down"
          size={16}
          className={cn(selectChevron, isOpen && "rotate-180")}
        />
      </button>

      {floating.mounted && !disabled
        ? createPortal(
            <div
              ref={listRef}
              role="listbox"
              aria-hidden={floating.isOpen ? undefined : true}
              data-side={floating.side}
              data-state={floating.isOpen ? "open" : "closed"}
              aria-label={ariaLabel}
              className={cn(
                searchableSelectPanel,
                floating.isOpen ? "sn-open" : null,
                floating.up ? "sn-up" : null,
                floating.end ? "sn-end" : null,
              )}
              style={{
                top: floating.top,
                left: floating.left,
                minWidth: resolvedMinWidth,
                maxWidth: resolvedMaxWidth,
                maxHeight: Math.min(340, Math.max(180, floating.availableHeight)),
                transformOrigin: floating.origin,
              }}
            >
              {/* Search input */}
              <div className={cn(selectSearchRow, "shrink-0")}>
                <Icon name="search" size={14} className="shrink-0 text-[var(--sn-label3)]" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => updateQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={searchPlaceholder || t("ui.search_placeholder")}
                  aria-controls={listboxId}
                  aria-activedescendant={
                    activeIndex >= 0 && activeIndex < totalNavigable
                      ? `${listboxId}-opt-${activeIndex}`
                      : undefined
                  }
                  className={selectSearchInput}
                  autoComplete="off"
                  spellCheck={false}
                />
                {loading ? (
                  <Icon
                    name="loader-circle"
                    size={14}
                    className="shrink-0 animate-spin text-[var(--sn-label3)]"
                  />
                ) : query ? (
                  <button
                    type="button"
                    aria-label={t("ui.clear_search", { defaultValue: "清空搜索" })}
                    onClick={() => {
                      updateQuery("");
                      inputRef.current?.focus();
                    }}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--sn-label3)] transition-colors hover:bg-[var(--sn-fill-hover)] hover:text-[var(--sn-label)]"
                  >
                    <Icon name="x" size={12} />
                  </button>
                ) : null}
              </div>

              {/* Options list：选项多到要滚时上下渐隐，超出阈值自动开启虚拟滚动。 */}
              <div
                ref={listFade.ref}
                id={listboxId}
                onScroll={virtualList.handleScroll}
                data-virtualized={virtualList.virtualized ? "true" : undefined}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5"
              >
                {loading && filtered.length === 0 ? (
                  <div className={cn(selectEmptyState, "inline-flex w-full items-center justify-center gap-2")}>
                    <Icon name="loader-circle" size={14} className="animate-spin" />
                    <span>{t("ui.loading")}</span>
                  </div>
                ) : filtered.length === 0 && !canCreate ? (
                  <div className={selectEmptyState}>{emptyMessage ?? t("ui.no_match")}</div>
                ) : virtualList.virtualized ? (
                  <>
                    <div
                      style={{
                        height: `${virtualList.totalSize}px`,
                        width: "100%",
                        position: "relative",
                      }}
                    >
                      {virtualList.virtualItems.map((virtualRow) => {
                        const opt = filtered[virtualRow.index];
                        if (!opt) return null;
                        return (
                          <div
                            key={opt.value}
                            data-index={virtualRow.index}
                            ref={virtualList.virtualizer.measureElement}
                            style={{
                              position: "absolute",
                              top: 0,
                              left: 0,
                              width: "100%",
                              transform: `translateY(${virtualRow.start}px)`,
                            }}
                          >
                            {renderOption(opt, virtualRow.index)}
                          </div>
                        );
                      })}
                    </div>
                    {canCreate ? (
                      <button
                        type="button"
                        id={`${listboxId}-opt-${filtered.length}`}
                        data-option-index={filtered.length}
                        role="option"
                        aria-selected={false}
                        onMouseEnter={() => setActiveIndex(filtered.length)}
                        onClick={() => handleCreate()}
                        className={cn(
                          selectOptionBase,
                          "mt-0.5 font-medium text-[var(--sn-label)]",
                          activeIndex === filtered.length ? "sn-hl" : null,
                        )}
                      >
                        <Icon name="plus" size={14} className="shrink-0 text-[var(--sn-label2)]" />
                        <span className="min-w-0 flex-1 truncate text-left">
                          {createLabel ? createLabel(createValue) : createValue}
                        </span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <div className="space-y-0.5">
                    {filtered.map((opt, index) => renderOption(opt, index))}
                    {canCreate ? (
                      <button
                        type="button"
                        id={`${listboxId}-opt-${filtered.length}`}
                        data-option-index={filtered.length}
                        role="option"
                        aria-selected={false}
                        onMouseEnter={() => setActiveIndex(filtered.length)}
                        onClick={() => handleCreate()}
                        className={cn(
                          selectOptionBase,
                          "font-medium text-[var(--sn-label)]",
                          activeIndex === filtered.length ? "sn-hl" : null,
                        )}
                      >
                        <Icon name="plus" size={14} className="shrink-0 text-[var(--sn-label2)]" />
                        <span className="min-w-0 flex-1 truncate text-left">
                          {createLabel ? createLabel(createValue) : createValue}
                        </span>
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              {showFooterBar ? (
                <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--sn-line)] px-3 py-1.5 text-2xs text-[var(--sn-label3)]">
                  <span className="tabular-nums">
                    {typeof totalCount === "number"
                      ? t("ui.loaded_count", {
                          loaded: filtered.length,
                          total: totalCount,
                          defaultValue: `已显示 ${filtered.length} / 共 ${totalCount} 项`,
                        })
                      : null}
                  </span>
                  {loadingMore ? (
                    <span className="inline-flex items-center gap-1 text-[var(--sn-label2)]">
                      <Icon name="loader-circle" size={12} className="animate-spin" />
                      {t("ui.loading")}
                    </span>
                  ) : hasMore && onLoadMore ? (
                    <button
                      type="button"
                      onClick={onLoadMore}
                      className="font-medium text-[var(--sn-label2)] transition-colors hover:text-[var(--sn-label)]"
                    >
                      {t("ui.load_more")}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>,
            resolvePortalContainer(triggerRef.current),
          )
        : null}
    </>
  );
}
