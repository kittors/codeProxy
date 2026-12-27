import { useRef } from "react";
import { useThumb } from "./useThumb";

/** 二选一、几选一的小开关。按钮组而不是页签：它改的是同一块内容的口径，不切换面板。 */
export function SegSwitch<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useThumb(ref, '[aria-pressed="true"]', value);
  return (
    <div ref={ref} className="dk-seg-switch" role="group" aria-label={label}>
      <span className="dk-thumb" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
