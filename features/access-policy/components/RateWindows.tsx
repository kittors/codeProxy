import { useTranslation } from "react-i18next";
import { billingClockZone } from "@code-proxy/api-client";
import { Button, Select, TimePicker, cn } from "@code-proxy/ui";
import { Plus, Trash2 } from "@code-proxy/ui/icons";
import { MAX_RATE_WINDOWS, draftToSchedule, emptyRateWindowDraft, type RateWindowDraft } from "../model/pricingDraft";
import { PRESET_DAYS, WEEKDAYS, dayPresetOf, type DayPreset } from "../model/rateSchedule";
import type { PolicyIssues } from "../model/policyValidation";
import { RateInput } from "./RateInput";
import { RateWeek } from "./RateWeek";
import { useIssueText } from "./useIssueText";

const PRESETS: readonly DayPreset[] = ["every", "workdays", "weekend", "some"];

/**
 * 一个倍率的几段特别时间：哪几天、几点到几点、按几倍。下面跟着一张一周的图，加一段就看得到效果，
 * 不用在心里拼。
 */
export function RateWindows({
  usual,
  value,
  onChange,
  issues,
  issuePrefix,
  idPrefix,
}: {
  /** 其余时间的倍率；还没填好就先按 1 画。 */
  usual: number;
  value: readonly RateWindowDraft[];
  onChange: (next: RateWindowDraft[]) => void;
  issues: PolicyIssues;
  issuePrefix: string;
  idPrefix: string;
}) {
  const { t } = useTranslation();
  const issueText = useIssueText();
  if (value.length === 0) return null;
  const patch = (key: string, change: Partial<RateWindowDraft>) =>
    onChange(value.map((item) => (item.key === key ? { ...item, ...change } : item)));
  const toggleDay = (item: RateWindowDraft, day: number) => {
    const days = item.days.includes(day) ? item.days.filter((other) => other !== day) : [...item.days, day];
    // 一天都不剩就是没选，留着最后一天。
    if (days.length > 0) patch(item.key, { days: days.sort((a, b) => a - b) });
  };

  return (
    <div className="mt-3 rounded-xl bg-sn-subtle p-3">
      <ol className="space-y-2.5">
        {value.map((item, index) => {
          const position = index + 1;
          const issue = issues[`${issuePrefix}.windows.${item.key}`];
          const issueId = `${idPrefix}-window-${index}-issue`;
          const preset = item.picking ? "some" : dayPresetOf(item.days);
          return (
            <li key={item.key} aria-label={t("billing_rate.window", { index: position })}>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  size="sm"
                  fullWidth={false}
                  className="w-28"
                  aria-label={t("billing_rate.window_days", { index: position })}
                  value={preset}
                  onChange={(next) =>
                    patch(
                      item.key,
                      next === "some"
                        ? { picking: true, days: item.days.length > 0 ? item.days : [1] }
                        : { picking: false, days: PRESET_DAYS[next as keyof typeof PRESET_DAYS] },
                    )
                  }
                  options={PRESETS.map((name) => ({ value: name, label: t(`billing_rate.days.${name}`) }))}
                />
                <TimePicker
                  size="sm"
                  className="w-24"
                  aria-label={t("billing_rate.window_from", { index: position })}
                  aria-invalid={issue ? true : undefined}
                  aria-describedby={issue ? issueId : undefined}
                  value={item.from}
                  onChange={(from) => patch(item.key, { from })}
                />
                <span className="text-xs text-sn-label3">{t("billing_rate.window_until")}</span>
                <TimePicker
                  size="sm"
                  className="w-24"
                  aria-label={t("billing_rate.window_to", { index: position })}
                  aria-invalid={issue ? true : undefined}
                  aria-describedby={issue ? issueId : undefined}
                  value={item.to}
                  onChange={(to) => patch(item.key, { to })}
                />
                <RateInput
                  id={`${idPrefix}-window-${index}`}
                  value={item.rate}
                  label={t("billing_rate.window_rate", { index: position })}
                  invalid={Boolean(issue)}
                  describedBy={issue ? issueId : undefined}
                  onChange={(rate) => patch(item.key, { rate })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  aria-label={t("billing_rate.window_remove", { index: position })}
                  onClick={() => onChange(value.filter((other) => other.key !== item.key))}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
              {preset === "some" ? (
                <div role="group" aria-label={t("billing_rate.window_days", { index: position })} className="mt-1.5 flex flex-wrap gap-1">
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={item.days.includes(day)}
                      onClick={() => toggleDay(item, day)}
                      className={cn(
                        "h-6 min-w-8 rounded-full px-2 text-xs transition-colors",
                        item.days.includes(day)
                          ? "bg-sn-accent text-sn-on-primary"
                          : "bg-sn-label/[0.06] text-sn-label2 hover:bg-sn-label/[0.1] dark:bg-white/[0.08]",
                      )}
                    >
                      {t(`billing_rate.day_short.${day}`)}
                    </button>
                  ))}
                </div>
              ) : null}
              {issue ? (
                <p id={issueId} className="mt-1 text-2xs leading-5 text-rose-600 dark:text-rose-400">
                  {issueText(issue)}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <Button
          size="xs"
          variant="ghost"
          className="-ml-1.5"
          disabled={value.length >= MAX_RATE_WINDOWS}
          onClick={() => onChange([...value, emptyRateWindowDraft(value.at(-1))])}
        >
          <Plus size={12} />
          {t("billing_rate.window_add")}
        </Button>
        <span className="text-2xs text-sn-label3">{t("billing_rate.window_zone", { zone: billingClockZone() })}</span>
      </div>
      <RateWeek rate={usual} schedule={draftToSchedule(value)} />
    </div>
  );
}
