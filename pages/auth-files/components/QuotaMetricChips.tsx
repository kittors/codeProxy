import type { ReactNode } from "react";
import { Clock } from "@code-proxy/ui/icons";
import { Skeleton } from "@code-proxy/ui";
import { type QuotaItem } from "@features/quota-preview/quota-helpers";
import { useQuotaWindowSpendText } from "@features/quota-preview/quota-spend";
// Tone and bar live in the quota-preview feature so the AI accounts and AI
// providers cards render the same quota visual; re-exported here for the
// existing call sites on this page.
import { resolveQuotaVisualTone, type QuotaVisualTone } from "@features/quota-preview/QuotaBar";

export { resolveQuotaVisualTone };
export type { QuotaVisualTone };

/** Ring that mirrors the percent without spending a full progress-bar row. */
export function QuotaProgressRing({ percent }: { percent: number | null }) {
  const tone = resolveQuotaVisualTone(percent);
  const normalized = tone.normalized;
  const clamped = normalized === null ? 0 : Math.max(0, Math.min(100, normalized));
  const circumference = 2 * Math.PI * 6;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 14 14"
      className="h-3.5 w-3.5 shrink-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx={7}
        cy={7}
        r={6}
        fill="none"
        strokeWidth={2}
        stroke="rgba(148, 163, 184, 0.35)"
        className="dark:hidden"
      />
      <circle
        cx={7}
        cy={7}
        r={6}
        fill="none"
        strokeWidth={2}
        stroke="rgba(255, 255, 255, 0.14)"
        className="hidden dark:block"
      />
      {clamped > 0 ? (
        <circle
          cx={7}
          cy={7}
          r={6}
          fill="none"
          strokeWidth={2}
          stroke={tone.fillHex}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      ) : null}
    </svg>
  );
}

// Chips pack label, reset countdown and percent onto one line, so a half-width
// chip fits far less label text than the old stacked bar did.
const QUOTA_METRIC_WIDE_LABEL_UNITS = 16;

const getQuotaMetricDisplayUnits = (value: string | null | undefined): number =>
  Array.from(value ?? "").reduce(
    (total, char) => total + ((char.codePointAt(0) ?? 0) > 0xff ? 2 : 1),
    0,
  );

export const resolveQuotaMetricWideFlags = (
  metrics: { label: string; metaText: string | null }[],
): boolean[] => {
  const wideFlags = metrics.map(
    ({ label, metaText }) =>
      metrics.length === 1 ||
      // Money meta ("$1452.81 / $1500.00") never fits beside label + countdown.
      Boolean(metaText) ||
      getQuotaMetricDisplayUnits(label) > QUOTA_METRIC_WIDE_LABEL_UNITS,
  );

  let compactSegmentStart = 0;
  for (let index = 0; index <= wideFlags.length; index += 1) {
    if (index < wideFlags.length && !wideFlags[index]) continue;
    const compactSegmentLength = index - compactSegmentStart;
    if (compactSegmentLength % 2 === 1) {
      wideFlags[index - 1] = true;
    }
    compactSegmentStart = index + 1;
  }

  return wideFlags;
};

export type QuotaMetricSlot = { id: string; label: string; item: QuotaItem | null };

export interface QuotaMetricChipsProps {
  slots: QuotaMetricSlot[];
  /** Rendered above the chips when the last refresh failed but stale data remains. */
  errorBadge?: ReactNode;
  /** Money-style meta ("$40 / $50"); other meta is dropped by the caller. */
  resolveMetaText: (item: QuotaItem | null) => string | null;
  /** Two-unit countdown to the window reset ("2d19h"). */
  resolveResetText: (item: QuotaItem | null) => string | null;
  resolvePercentText: (item: QuotaItem | null, tone: QuotaVisualTone) => string;
}

/**
 * Quota metrics as inline chips: label, optional money meta, reset countdown and
 * percent all read directly in the row, so the grid needs no hover layer.
 */
export function QuotaMetricChips({
  slots,
  errorBadge,
  resolveMetaText,
  resolveResetText,
  resolvePercentText,
}: QuotaMetricChipsProps) {
  const metaTexts = slots.map((slot) => resolveMetaText(slot.item));
  const wideFlags = resolveQuotaMetricWideFlags(
    slots.map((slot, index) => ({ label: slot.label, metaText: metaTexts[index] ?? null })),
  );
  // Half-width chips have no room for another figure, so the window's spend is
  // on hover here; the card view prints it on the bar's line.
  const describeSpend = useQuotaWindowSpendText();

  return (
    <div
      className="grid w-full min-w-0 grid-cols-2 gap-1.5 py-0.5"
      data-testid="auth-file-quota-grid"
    >
      {errorBadge ? <div className="col-span-2">{errorBadge}</div> : null}
      {slots.map((slot, index) => {
        const tone = resolveQuotaVisualTone(slot.item?.percent);
        const metaText = metaTexts[index] ?? null;
        const resetText = resolveResetText(slot.item);
        const wide = wideFlags[index] ?? false;
        const spend = describeSpend(slot.item);
        const chipTitle = spend ? `${slot.label} · ${spend.title}` : undefined;

        return (
          <div
            key={slot.id}
            title={chipTitle}
            className={[
              "flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1",
              tone.chipClass,
              wide ? "col-span-2" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            data-layout={wide ? "wide" : "compact"}
            data-testid="auth-file-quota-metric"
          >
            <QuotaProgressRing percent={slot.item?.percent ?? null} />
            <span
              title={chipTitle ?? slot.label}
              className={["min-w-0 flex-1 truncate text-2xs font-semibold", tone.chipLabelClass].join(
                " ",
              )}
            >
              {slot.label}
            </span>
            {metaText ? (
              <span className="shrink-0 whitespace-nowrap text-2xs tabular-nums text-slate-500 dark:text-white/45">
                {metaText}
              </span>
            ) : null}
            {resetText ? (
              <span
                data-testid="auth-file-quota-reset"
                className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-2xs tabular-nums text-slate-500 dark:text-white/45"
              >
                <Clock size={12} className="shrink-0 opacity-70" aria-hidden />
                {resetText}
              </span>
            ) : null}
            {(() => {
              const rawPercent = resolvePercentText(slot.item, tone);
              if (!rawPercent || rawPercent === "--" || rawPercent === "—") return null;
              return (
                <span
                  className={[
                    "shrink-0 whitespace-nowrap text-2xs font-semibold tabular-nums",
                    tone.percentClass,
                  ].join(" ")}
                >
                  {rawPercent}
                </span>
              );
            })()}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Chip placeholders for a row whose first quota probe is still running.
 *
 * The table cell used to print "--" while probing, which is the same thing it
 * prints for an account that reports no quota at all — the reader could not
 * tell "nothing to show" from "not here yet". Placeholders in the chips' own
 * grid say which one it is, and hold the cell's height so the row does not
 * jump when the numbers arrive.
 */
export function QuotaMetricChipsSkeleton({ chips = 2 }: { chips?: number }) {
  const safeChips = Math.max(1, Math.min(6, Math.round(chips)));
  // The neutral tone's own chip surface, so a placeholder chip is the same box
  // as the "percentage unknown" chip it becomes.
  const { chipClass } = resolveQuotaVisualTone(null);
  return (
    <div
      className="grid w-full min-w-0 grid-cols-2 gap-1.5 py-0.5"
      data-testid="auth-file-quota-grid-skeleton"
      aria-busy="true"
    >
      {Array.from({ length: safeChips }, (_, index) => (
        <div
          key={index}
          className={["flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1", chipClass].join(
            " ",
          )}
        >
          <Skeleton className="h-3.5 w-3.5 shrink-0" rounded="full" />
          <Skeleton className="h-2.5 min-w-0 flex-1" rounded="full" />
          <Skeleton className="h-2.5 w-6 shrink-0" rounded="full" />
        </div>
      ))}
    </div>
  );
}
