import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatDurationMs } from "@code-proxy/domain";
import { Tag, type TagTone } from "@code-proxy/ui";
import { fetchPortalLogRoute, type PortalRouteAttempt, type PortalRouteTrace } from "@features/portal-desk/data/publicUsageApi";

const KNOWN_REASONS = new Set([
  "rate_limited",
  "overloaded",
  "timeout",
  "network",
  "auth",
  "quota",
  "invalid_request",
  "content_policy",
  "upstream_error",
  "unknown",
]);

const KNOWN_CHANGES = new Set(["first", "same_account", "switched_account", "switched_provider"]);

const KNOWN_OUTCOMES = new Set(["success", "failed", "cancelled"]);

const KNOWN_STOPPED = new Set([
  "succeeded",
  "exhausted",
  "not_retryable",
  "client_closed",
  "unknown",
]);

type RouteTone = Extract<TagTone, "neutral" | "info" | "warn" | "ok" | "bad">;

const DOT_TONE: Record<RouteTone, string> = {
  neutral: "bg-sn-label-off",
  info: "bg-sky-500",
  warn: "bg-amber-500",
  ok: "bg-emerald-500",
  bad: "bg-rose-500",
};

const STEP_ROW = "grid min-w-0 grid-cols-[4.5rem_0.5rem_minmax(0,1fr)] items-start gap-x-2 py-2";

type TFunction = ReturnType<typeof useTranslation>["t"];

function msBetween(from: string, to: string): number | null {
  const start = Date.parse(from);
  const end = Date.parse(to);
  return Number.isFinite(start) && Number.isFinite(end) ? end - start : null;
}

function formatClock(iso: string, reference: string, language?: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "—";
  const date = new Date(at);
  const ref = Date.parse(reference);
  const sameDay = Number.isFinite(ref) && new Date(ref).toDateString() === date.toDateString();
  try {
    return new Intl.DateTimeFormat(language || undefined, {
      ...(sameDay ? {} : { month: "2-digit", day: "2-digit" }),
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function outcomeTone(outcome: string): RouteTone {
  if (outcome === "success") return "ok";
  if (outcome === "failed") return "bad";
  if (outcome === "cancelled") return "neutral";
  return "info";
}

function outcomeLabel(t: TFunction, outcome: string): string {
  return KNOWN_OUTCOMES.has(outcome)
    ? t(`apikey_lookup.route_trace.outcome.${outcome}`)
    : t("apikey_lookup.route_trace.outcome.unknown");
}

function changeLabel(t: TFunction, change: string): string {
  return KNOWN_CHANGES.has(change)
    ? t(`apikey_lookup.route_trace.change.${change}`)
    : t("apikey_lookup.route_trace.change.unknown");
}

function reasonLabel(t: TFunction, reason: string): string {
  return KNOWN_REASONS.has(reason)
    ? t(`apikey_lookup.route_trace.reason.${reason}`)
    : t("apikey_lookup.route_trace.reason.unknown");
}

function stoppedLabel(t: TFunction, stopped: string): string {
  return KNOWN_STOPPED.has(stopped)
    ? t(`apikey_lookup.route_trace.stopped.${stopped}`)
    : t("apikey_lookup.route_trace.stopped.unknown");
}

function failureDetail(t: TFunction, attempt: PortalRouteAttempt): string {
  const hasReason = attempt.reason.length > 0;
  const reason = hasReason ? reasonLabel(t, attempt.reason) : "";
  if (reason && attempt.status > 0) {
    return t("apikey_lookup.route_trace.failure_with_status", {
      reason,
      status: attempt.status,
    });
  }
  if (reason) return reason;
  if (attempt.status > 0) return `HTTP ${attempt.status}`;
  return attempt.outcome === "failed" ? t("apikey_lookup.route_trace.reason.unknown") : "";
}

function isFirstTrySuccess(trace: PortalRouteTrace): boolean {
  return (
    trace.attempts.length === 1 &&
    trace.attempts[0].outcome === "success" &&
    trace.stopped === "succeeded" &&
    trace.omitted === 0
  );
}

function StepTime({
  attempt,
  first,
  language,
}: {
  attempt: PortalRouteAttempt;
  first: PortalRouteAttempt;
  language?: string;
}) {
  const offset = attempt === first ? null : msBetween(first.at, attempt.at);
  const clock = formatClock(attempt.at, first.at, language);
  return (
    <span className="pt-0.5 font-mono text-xs tabular-nums text-sn-label3" title={clock}>
      {offset === null ? clock : `+${formatDurationMs(Math.max(0, offset), { subMs: true })}`}
    </span>
  );
}

export function PortalRouteTimeline({ logId }: { logId: string }) {
  const { t, i18n } = useTranslation();
  const [trace, setTrace] = useState<PortalRouteTrace | null>(null);
  const numericId = Number(logId);
  const validId = Number.isInteger(numericId) && numericId > 0;

  useEffect(() => {
    setTrace(null);
    if (!validId) return undefined;
    const controller = new AbortController();
    let active = true;
    void fetchPortalLogRoute({ id: numericId, signal: controller.signal })
      .then((result) => {
        if (active) setTrace(result);
      })
      .catch(() => {
        if (active) setTrace(null);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [numericId, validId]);

  if (!trace || trace.attempts.length === 0) return null;

  if (isFirstTrySuccess(trace)) {
    const durationMs = trace.attempts[0].durationMs;
    return (
      <div
        data-testid="portal-route-first-try"
        className="flex flex-wrap items-center gap-2 border-t border-sn-line pt-3 text-xs text-sn-label2"
      >
        <span className={`size-2 shrink-0 rounded-full ${DOT_TONE.ok}`} aria-hidden="true" />
        <span>{t("apikey_lookup.route_trace.first_try_success")}</span>
        {durationMs > 0 ? (
          <span className="tabular-nums text-sn-label3">
            {formatDurationMs(durationMs, { subMs: true })}
          </span>
        ) : null}
      </div>
    );
  }

  const language = i18n.resolvedLanguage;
  const first = trace.attempts[0];
  const lastAttempt = trace.attempts[trace.attempts.length - 1];
  const totalAttempts =
    lastAttempt && Number.isFinite(lastAttempt.n) && lastAttempt.n > 0
      ? lastAttempt.n
      : trace.attempts.length;
  const omittedIndex =
    trace.omitted > 0
      ? (() => {
          const gap = trace.attempts.findIndex(
            (attempt, index) => index > 0 && attempt.n > trace.attempts[index - 1].n + 1,
          );
          if (gap >= 0) return gap;
          return first.n > 1 ? 0 : trace.attempts.length;
        })()
      : -1;
  // `omitted` counts every trace step the backend dropped, queueing included; the attempt numbers
  // around the gap tell how many attempts are really missing.
  const attemptAfterGap = trace.attempts[omittedIndex];
  const omittedAttempts = attemptAfterGap
    ? attemptAfterGap.n - (trace.attempts[omittedIndex - 1]?.n ?? 0) - 1
    : trace.omitted;
  const omittedRow =
    trace.omitted > 0 ? (
      <li className={STEP_ROW}>
        <span className="font-mono text-xs text-sn-label3" aria-hidden="true">
          ⋯
        </span>
        <span />
        <span className="text-xs text-sn-label3">
          {t("apikey_lookup.route_trace.omitted", { count: omittedAttempts })}
        </span>
      </li>
    ) : null;
  const lastTone =
    trace.stopped === "succeeded" ? "ok" : trace.stopped === "client_closed" ? "neutral" : "bad";

  return (
    <section
      data-testid="portal-route-timeline"
      className="space-y-3 border-t border-sn-line pt-3"
      aria-label={t("apikey_lookup.route_trace.title")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-2xs font-semibold tracking-wide text-sn-label3">
          {t("apikey_lookup.route_trace.title")}
        </h4>
        <Tag tone="neutral">
          {t("apikey_lookup.route_trace.attempts_badge", { count: totalAttempts })}
        </Tag>
      </div>

      <ol className="divide-y divide-sn-line" aria-label={t("apikey_lookup.route_trace.title")}>
        {trace.attempts.map((attempt, index) => {
          const tone = outcomeTone(attempt.outcome);
          const provider = attempt.provider || t("apikey_lookup.route_trace.other_upstream");
          const lines: ReactNode[] = [];
          const failure =
            attempt.outcome === "failed" || attempt.outcome === "cancelled"
              ? failureDetail(t, attempt)
              : "";
          if (failure) lines.push(failure);

          return (
            <Fragment key={`${attempt.n}-${attempt.at}-${index}`}>
              {omittedIndex === index ? omittedRow : null}
              <li className={STEP_ROW}>
                <StepTime attempt={attempt} first={first} language={language} />
                <span className={`mt-1.5 size-2 rounded-full ${DOT_TONE[tone]}`} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span className="text-sn-label2">
                      {t("apikey_lookup.route_trace.attempt_title", { n: attempt.n })}
                    </span>
                    <span className="min-w-0 break-all font-medium text-sn-label">
                      {provider}
                      {attempt.account > 0 ? (
                        <span className="font-normal text-sn-label3">
                          {" · "}
                          {t("apikey_lookup.route_trace.account_number", {
                            number: attempt.account,
                          })}
                        </span>
                      ) : null}
                    </span>
                    <Tag tone={tone}>{outcomeLabel(t, attempt.outcome)}</Tag>
                    {attempt.durationMs > 0 ? (
                      <span className="text-xs tabular-nums text-sn-label3">
                        {formatDurationMs(attempt.durationMs, { subMs: true })}
                      </span>
                    ) : null}
                    {(index > 0 || attempt.n > 1) && attempt.change && attempt.change !== "first" ? (
                      <Tag tone="neutral">{changeLabel(t, attempt.change)}</Tag>
                    ) : null}
                  </div>
                  {lines.length > 0 ? (
                    <div className="mt-1 space-y-0.5 text-xs leading-5 text-sn-label2">
                      {lines.map((line, lineIndex) => (
                        <div key={lineIndex} className="min-w-0 break-words">
                          {line}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            </Fragment>
          );
        })}

        {omittedIndex === trace.attempts.length ? omittedRow : null}
      </ol>

      <div
        data-testid="portal-route-stopped"
        className="flex items-center gap-2 text-xs text-sn-label2"
      >
        <span className={`size-2 shrink-0 rounded-full ${DOT_TONE[lastTone]}`} aria-hidden="true" />
        <span>{stoppedLabel(t, trace.stopped)}</span>
      </div>
    </section>
  );
}
