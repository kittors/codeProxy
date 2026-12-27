import { useRef, type ReactNode } from "react";
import { useThumb } from "./useThumb";

/** 二选一、几选一的小开关。按钮组而不是页签：它改的是同一块内容的口径，不切换面板。 */
export function SegSwitch<T extends string | number>({
  label,
  value,
  options,
  onChange,
  inMenu = false,
}: {
  label: string;
  value: T;
  /** 给了图标就只画图标，label 念给读屏。 */
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  /** 放在下拉菜单里时每一格是菜单的单选项，上下方向键才走得到。 */
  inMenu?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useThumb(ref, '[aria-pressed="true"], [aria-checked="true"]', [value, ...options.map((option) => option.value)].join());
  return (
    <div ref={ref} className="dk-seg-switch" role="group" aria-label={label}>
      <span className="dk-thumb" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          {...(inMenu
            ? { role: "menuitemradio", "aria-checked": option.value === value }
            : { "aria-pressed": option.value === value })}
          aria-label={option.icon ? option.label : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.icon ?? option.label}
        </button>
      ))}
    </div>
  );
}
