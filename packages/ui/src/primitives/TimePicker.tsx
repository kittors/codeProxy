import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Icon } from "satin-ui/react";
import { resolvePortalContainer } from "../overlays/portalContainer";
import { useSatinFloatingLayer } from "../overlays/useSatinFloatingLayer";
import { cn } from "../utils/selectStyles";
import { TextInput, type TextInputSize } from "./Input";

export interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: TextInputSize;
  className?: string;
}

const POPOVER_WIDTH = 224;
// 使用字面量常量数组避免 Rollup 判定模块存在顶层副作用而无法从主入口 tree-shake。
const HOURS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
] as const;
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

const pad2 = (value: number): string => String(value).padStart(2, "0");

function parseClockTime(raw: string): { hour: number; minute: number } | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

/**
 * Satin 风格纯时间选择器（`HH:mm`）：
 * 替代浏览器原生 `<input type="time">`，支持直接键入与弹层点选，自动挂载进弹窗 Top Layer 宿主。
 */
export function TimePicker({
  value,
  onChange,
  id,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  placeholder = "HH:mm",
  disabled = false,
  size = "default",
  className,
}: TimePickerProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const parsed = useMemo(() => parseClockTime(value), [value]);
  const activeHourRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      activeHourRef.current?.scrollIntoView?.({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const floating = useSatinFloatingLayer({
    open,
    anchorRef: rootRef,
    panelRef,
    placement: "bottom",
    align: "start",
    gap: 8,
    margin: 12,
    onClose: () => setOpen(false),
  });

  const selectPart = useCallback(
    (nextHour: number, nextMinute: number) => {
      onChange(`${pad2(nextHour)}:${pad2(nextMinute)}`);
    },
    [onChange],
  );

  const hourLabel = t("auth_files.subscription_date_picker_hour", { defaultValue: "小时" });
  const minuteLabel = t("auth_files.subscription_date_picker_minute", { defaultValue: "分钟" });
  const openLabel = t("common.select_time", { defaultValue: "选择时间" });

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <TextInput
        type="text"
        inputMode="numeric"
        size={size}
        disabled={disabled}
        value={value}
        onFocus={() => {
          if (!disabled) setOpen(true);
        }}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        onChange={(event) => onChange(event.currentTarget.value)}
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        placeholder={placeholder}
        className="font-medium tabular-nums"
        endAdornment={
          <button
            type="button"
            disabled={disabled}
            aria-label={openLabel}
            onClick={() => {
              if (!disabled) setOpen((prev) => !prev);
            }}
            className="sn-eye"
          >
            <Icon name="clock" size={15} />
          </button>
        }
      />

      {floating.mounted
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-hidden={floating.isOpen ? undefined : true}
              aria-label={openLabel}
              data-placement={floating.side}
              data-side={floating.side}
              data-state={floating.isOpen ? "open" : "closed"}
              className={cn(
                "sn-pop !z-[9999] overflow-hidden !p-3 focus-visible:outline-2 focus-visible:outline-[var(--sn-focus)]",
                floating.isOpen ? "sn-open" : null,
                floating.up ? "sn-up" : null,
              )}
              style={{
                top: floating.top,
                left: floating.left,
                width: `min(${POPOVER_WIDTH}px, calc(100vw - 24px))`,
                transformOrigin: floating.origin,
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <div className="mb-1.5 px-1 text-2xs font-medium text-[var(--sn-label3)]">
                    {hourLabel}
                  </div>
                  <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1">
                    {HOURS.map((hour) => {
                      const active = parsed?.hour === hour;
                      return (
                        <button
                          key={hour}
                          ref={active ? activeHourRef : undefined}
                          type="button"
                          onClick={() => selectPart(hour, parsed?.minute ?? 0)}
                          className={cn(
                            "flex h-7 w-full items-center justify-center rounded-[var(--sn-r-sm)] text-xs font-medium tabular-nums transition-colors",
                            active
                              ? "bg-[var(--sn-accent)] text-[var(--sn-on-primary)]"
                              : "text-[var(--sn-label)] hover:bg-[var(--sn-b-ghost-hover)]",
                          )}
                        >
                          {pad2(hour)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="mb-1.5 px-1 text-2xs font-medium text-[var(--sn-label3)]">
                    {minuteLabel}
                  </div>
                  <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1">
                    {MINUTES.map((minute) => {
                      const active = parsed?.minute === minute;
                      return (
                        <button
                          key={minute}
                          type="button"
                          onClick={() => {
                            selectPart(parsed?.hour ?? 0, minute);
                            setOpen(false);
                          }}
                          className={cn(
                            "flex h-7 w-full items-center justify-center rounded-[var(--sn-r-sm)] text-xs font-medium tabular-nums transition-colors",
                            active
                              ? "bg-[var(--sn-accent)] text-[var(--sn-on-primary)]"
                              : "text-[var(--sn-label)] hover:bg-[var(--sn-b-ghost-hover)]",
                          )}
                        >
                          {pad2(minute)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>,
            resolvePortalContainer(rootRef.current),
          )
        : null}
    </div>
  );
}
