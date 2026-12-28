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
import { useTranslation } from "react-i18next";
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
  selectTriggerState,
} from "../utils/selectStyles";
import type { ControlSize } from "../utils/controlStyles";
import { useScrollFade } from "../hooks/useScrollFade";
import { resolvePortalContainer } from "../overlays/portalContainer";
import { useSatinFloatingLayer } from "../overlays/useSatinFloatingLayer";
import { useVirtualSelectList } from "./useVirtualSelectList";

export interface MultiSelectOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  value: string[];
  onChange: (selected: string[]) => void;
  placeholder?: string;
  emptyLabel?: string;
  selectAllLabel?: string;
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  size?: ControlSize;
  "aria-label"?: string;
  /**
   * 由 FormField 注入：`<label htmlFor>` 指到触发器；出错时描边变红、读屏读到错误，
   * 提交校验也能把焦点送过来（`focusFirstInvalid` 找的就是 aria-invalid）。
   */
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder: _placeholder = "",
  emptyLabel,
  selectAllLabel,
  searchable = true,
  disabled = false,
  className = "",
  size = "default",
  "aria-label": ariaLabel,
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const listboxId = useId();
  const resolvedEmptyLabel = emptyLabel ?? t("ui.select_all_label");
  const [open, setOpen] = useState(false);
  const isOpen = open && !disabled;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const listFade = useScrollFade<HTMLDivElement>({
    enabled: isOpen,
    size: 24,
    scroller: scrollContainerRef,
  });
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
    const q = search.toLowerCase();
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q),
    );
  }, [options, search]);

  const selectedSet = useMemo(() => new Set(value), [value]);

  const toggle = useCallback(
    (optValue: string) => {
      if (selectedSet.has(optValue)) {
        onChange(value.filter((v) => v !== optValue));
      } else {
        onChange([...value, optValue]);
      }
    },
    [selectedSet, value, onChange],
  );

  const removeTag = useCallback(
    (optValue: string, e: React.MouseEvent) => {
      e.stopPropagation();
      onChange(value.filter((v) => v !== optValue));
    },
    [value, onChange],
  );

  const selectAll = useCallback(() => {
    onChange([]);
  }, [onChange]);

  // Index 0 is the "Select all" item, followed by filteredOptions at 1..N.
  const totalNavigable = 1 + filteredOptions.length;

  const virtualList = useVirtualSelectList({
    enabled: isOpen,
    count: filteredOptions.length,
    scrollRef: scrollContainerRef,
    estimateSize: 34,
    activeIndex: activeIndex > 0 ? activeIndex - 1 : -1,
  });

  useEffect(() => {
    if (!isOpen) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex(search.trim() && filteredOptions.length > 0 ? 1 : 0);
  }, [filteredOptions.length, isOpen, search]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    if (virtualList.virtualized && activeIndex > 0) return;
    const target = dropdownRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, isOpen, virtualList.virtualized]);

  const handlePanelKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((current) => (current < 0 ? 0 : (current + 1) % totalNavigable));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((current) =>
          current <= 0 ? totalNavigable - 1 : (current - 1) % totalNavigable,
        );
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        setActiveIndex(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        setActiveIndex(totalNavigable - 1);
        return;
      }
      if (event.key === "Enter" && activeIndex >= 0 && activeIndex < totalNavigable) {
        event.preventDefault();
        if (activeIndex === 0) {
          selectAll();
        } else {
          const targetOpt = filteredOptions[activeIndex - 1];
          if (targetOpt) toggle(targetOpt.value);
        }
      }
    },
    [activeIndex, filteredOptions, selectAll, toggle, totalNavigable],
  );

  const labelMap = useMemo(() => {
    const map = new Map<string, string>();
    options.forEach((o) => map.set(o.value, o.label));
    return map;
  }, [options]);

  const desiredMinWidth = Math.max(floating.anchorWidth, 220);
  const resolvedMaxWidthNumber =
    floating.maxWidth > 0
      ? Math.min(Math.max(420, floating.anchorWidth), floating.maxWidth)
      : 0;
  const resolvedMinWidth =
    resolvedMaxWidthNumber > 0
      ? Math.min(desiredMinWidth, resolvedMaxWidthNumber)
      : desiredMinWidth;
  const resolvedMaxWidth =
    resolvedMaxWidthNumber > 0
      ? `${resolvedMaxWidthNumber}px`
      : "min(420px, calc(100vw - 16px))";

  const renderMultiOption = (opt: MultiSelectOption, idx: number) => {
    const checked = selectedSet.has(opt.value);
    const navIndex = idx + 1;
    return (
      <button
        key={opt.value}
        id={`${listboxId}-opt-${navIndex}`}
        data-option-index={navIndex}
        type="button"
        role="option"
        aria-selected={checked}
        onMouseEnter={() => setActiveIndex(navIndex)}
        onClick={() => toggle(opt.value)}
        className={cn(
          selectOptionBase,
          checked ? selectOptionSelected : selectOptionIdle,
          activeIndex === navIndex ? "sn-hl" : null,
        )}
      >
        <span className={selectCheckboxBox(checked)} aria-hidden="true">
          {checked && <Icon name="check" size={12} />}
        </span>
        {opt.icon && (
          <span className="inline-flex flex-none shrink-0 items-center">{opt.icon}</span>
        )}
        <span className="min-w-0 flex-1 truncate text-left font-mono text-xs" title={opt.label}>
          {opt.label}
        </span>
      </button>
    );
  };

  const dropdown = floating.mounted && !disabled
    ? createPortal(
        <div
          ref={dropdownRef}
          aria-hidden={floating.isOpen ? undefined : true}
          data-side={floating.side}
          data-state={floating.isOpen ? "open" : "closed"}
          onKeyDown={searchable ? undefined : handlePanelKeyDown}
          style={{
            top: floating.top,
            left: floating.left,
            minWidth: resolvedMinWidth,
            maxWidth: resolvedMaxWidth,
            maxHeight: Math.min(280, floating.availableHeight),
            transformOrigin: floating.origin,
          }}
          className={cn(
            searchableSelectPanel,
            floating.isOpen ? "sn-open" : null,
            floating.up ? "sn-up" : null,
            floating.end ? "sn-end" : null,
          )}
        >
          {searchable && (
            <div className={cn(selectSearchRow, "shrink-0")}>
              <Icon name="search" size={14} className="shrink-0 text-[var(--sn-label3)]" />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handlePanelKeyDown}
                placeholder={t("ui.search_placeholder")}
                aria-label={t("ui.search_placeholder")}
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
            </div>
          )}
          <div
            ref={listFade.ref}
            id={listboxId}
            role="listbox"
            aria-multiselectable="true"
            aria-label={ariaLabel}
            className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-[var(--sn-menu-pad)]"
          >
            {/* Select All option */}
            <button
              type="button"
              id={`${listboxId}-opt-0`}
              data-option-index={0}
              role="option"
              aria-selected={value.length === 0}
              onMouseEnter={() => setActiveIndex(0)}
              onClick={selectAll}
              className={cn(
                selectOptionBase,
                value.length === 0 ? selectOptionSelected : selectOptionIdle,
                activeIndex === 0 ? "sn-hl" : null,
              )}
            >
              <span className={selectCheckboxBox(value.length === 0)} aria-hidden="true">
                {value.length === 0 && <Icon name="check" size={12} />}
              </span>
              <span className="min-w-0 flex-1 truncate text-left font-medium">
                {selectAllLabel || t("common.all_models")}
              </span>
            </button>

            <div className="mx-2 my-1 h-px bg-[var(--sn-line)]" />

            {filteredOptions.length === 0 ? (
              <div className={selectEmptyState}>{t("ui.no_match")}</div>
            ) : virtualList.virtualized ? (
              <div
                data-virtualized="true"
                style={{
                  height: `${virtualList.totalSize}px`,
                  width: "100%",
                  position: "relative",
                }}
              >
                {virtualList.virtualItems.map((virtualRow) => {
                  const opt = filteredOptions[virtualRow.index];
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
                      {renderMultiOption(opt, virtualRow.index)}
                    </div>
                  );
                })}
              </div>
            ) : (
              filteredOptions.map((opt, idx) => renderMultiOption(opt, idx))
            )}
          </div>
        </div>,
        resolvePortalContainer(triggerRef.current),
      )
    : null;

  return (
    <div className={cn("relative min-w-0 max-w-full", className)}>
      {/* Trigger */}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        // 与 Select 一样是「只能选、不能打字」的 combobox：名称来自字段标签，当前选择作为它的值
        // 被读出来；若还是普通 button，接上标签后读屏就只剩标签、听不到选了什么。
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        data-state={selectTriggerState(isOpen)}
        data-wrap=""
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isOpen) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          getSelectTriggerBase(size, "multiline"),
          "h-auto w-full justify-between py-[3px] text-left",
          size === "sm" ? "min-h-7" : size === "lg" ? "min-h-9" : "min-h-8",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {value.length === 0 ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[var(--sn-label3)]",
                size === "sm" ? "leading-4" : "leading-5",
              )}
            >
              {resolvedEmptyLabel}
            </span>
          ) : (
            value.slice(0, 5).map((v) => {
              const opt = options.find((o) => o.value === v);
              return (
                <span
                  key={v}
                  data-trigger-tag=""
                  className="inline-flex max-w-[180px] items-center gap-1 bg-[var(--sn-fill-subtle)] text-xs text-[var(--sn-label)]"
                >
                  {opt?.icon && <span className="flex-shrink-0">{opt.icon}</span>}
                  <span className="truncate">{labelMap.get(v) || v}</span>
                  {/* 触发器本身是按钮，里面不能再套按钮（无效 HTML，读屏也会读乱）。这个小叉只给
                      鼠标用户快捷移除；键盘与读屏用户展开列表取消勾选即可。 */}
                  {!disabled && (
                    <span
                      aria-hidden="true"
                      onClick={(e) => removeTag(v, e)}
                      className="-mr-1 flex-shrink-0 cursor-pointer rounded-full p-0.5 text-[var(--sn-label3)] hover:bg-[var(--sn-fill-hover)] hover:text-[var(--sn-label)]"
                    >
                      <Icon name="x" size={12} />
                    </span>
                  )}
                </span>
              );
            })
          )}
          {value.length > 5 && <span className="text-xs text-[var(--sn-label3)]">+{value.length - 5}</span>}
        </div>
        <Icon
          name="chevron-down"
          size={16}
          className={cn(selectChevron, "flex-shrink-0", isOpen && "rotate-180")}
        />
      </button>

      {dropdown}
    </div>
  );
}
