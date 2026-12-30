import { useTranslation } from "react-i18next";
import { TextInput } from "@code-proxy/ui";

/** 填一个倍率，后面跟着「倍」。 */
export function RateInput({
  id,
  value,
  placeholder,
  label,
  invalid,
  describedBy,
  onChange,
}: {
  id: string;
  value: string;
  placeholder?: string;
  label: string;
  invalid: boolean;
  describedBy?: string;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <TextInput
        id={id}
        size="sm"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        className="!w-24 text-center tabular-nums"
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="shrink-0 text-xs text-sn-label3">{t("billing_rate.unit")}</span>
    </div>
  );
}
