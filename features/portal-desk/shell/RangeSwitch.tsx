import { useTranslation } from "react-i18next";
import { SegSwitch } from "./SegSwitch";

export const DESK_RANGES = [1, 7, 14, 30] as const;
export type DeskRange = (typeof DESK_RANGES)[number];

export function RangeSwitch({ value, onChange }: { value: DeskRange; onChange: (value: DeskRange) => void }) {
  const { t } = useTranslation();
  return (
    <SegSwitch
      label={t("portal_desk.range_label")}
      value={value}
      onChange={onChange}
      options={DESK_RANGES.map((days) => ({
        value: days,
        label: days === 1 ? t("portal_desk.range_today") : t("portal_desk.range_days", { days }),
      }))}
    />
  );
}
