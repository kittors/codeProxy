import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  quotaGrantsApi,
  type QuotaGrantStanding,
  type QuotaGrantSubject,
  type QuotaMetric,
} from "@code-proxy/api-client";
import { formatUsd } from "@code-proxy/domain";
import { Button, Callout, Modal, NumberFlow, SegmentedControl, Skeleton, TextInput, cn, useToast } from "@code-proxy/ui";
import { ArrowRight } from "@code-proxy/ui/icons";
import { formatDraftValue, parseQuotaInput } from "../model/policyDraft";
import { formatAccessPolicyError } from "../model/policyErrors";
import { quotaInputIssue } from "../model/policyValidation";
import { grantOutlook, periodCells, urgentMetric, type GrantBalance } from "../model/quotaGrant";
import { USAGE_BAR_FILL, formatQuotaAmount, usageTone } from "../model/quotaFormat";
import { MetricGlyph } from "./metricMeta";
import { useIssueText } from "./useIssueText";

/** 要加额度的那个用户，或那把 Key。 */
export interface QuotaGrantTarget extends QuotaGrantSubject {
  name: string;
}

const METRICS: readonly QuotaMetric[] = ["cost", "requests", "tokens"];

/** 常给的数额，点一下就选好。 */
const AMOUNTS: Record<QuotaMetric, readonly number[]> = {
  cost: [10, 20, 50, 100, 200],
  requests: [100, 500, 1_000, 5_000, 10_000],
  tokens: [1_000_000, 5_000_000, 10_000_000, 50_000_000, 100_000_000],
};

/** 带零头的钱写到分，整数不带小数：$50、$129.50。 */
const amountOf = (metric: QuotaMetric, value: number) =>
  metric === "cost" ? formatUsd(value, { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }) : formatQuotaAmount(metric, value);

/**
 * 加额度：再给多少，点一下、确认一下，立即生效。
 *
 * 只问「加多少」，不让人自己算上限；上面一直写着现在还能用多少、加完还能用多少。加到谁身上也替人想好：
 * Key 用的是账号的总额度时就加给账号，Key 自己有上限时两边一起加。加了也不管用的情形（今天的额度用完、
 * 已经超出很多）当场说明，不让人加完才发现。
 */
export function QuotaGrantModal({
  target,
  onClose,
  onGranted,
  onReset,
}: {
  target: QuotaGrantTarget | null;
  onClose: () => void;
  onGranted: () => void;
  /** 去重置按周期算的额度（今天的、本周的）。没有就只说明，不给入口。 */
  onReset?: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const issueText = useIssueText();
  const id = useId();
  const [standing, setStanding] = useState<QuotaGrantStanding | null>(null);
  const [metric, setMetric] = useState<QuotaMetric>("cost");
  const [raw, setRaw] = useState("");
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const kind = target?.kind;
  const targetId = target?.id;

  const load = useCallback(() => {
    if (!kind || !targetId) return undefined;
    let cancelled = false;
    setStanding(null);
    setLoadError("");
    quotaGrantsApi
      .get({ kind, id: targetId })
      .then((next) => {
        if (cancelled) return;
        setStanding(next);
        setMetric(urgentMetric(next));
      })
      .catch((reason: unknown) => {
        if (!cancelled) setLoadError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [kind, targetId]);
  useEffect(() => {
    setRaw("");
    setError("");
    return load();
  }, [load]);

  const amount = (value: number) => amountOf(metric, value);
  const parsed = parseQuotaInput(metric, raw);
  const add = parsed.value ?? 0;
  const outlook = standing ? grantOutlook(standing, metric, add) : null;
  const accountName = standing?.account?.name ?? "";

  const confirm = async () => {
    if (!target || !outlook || add <= 0 || busy) return;
    const to: QuotaGrantSubject =
      outlook.target === "account" && standing?.account
        ? { kind: "account", id: standing.account.id }
        : { kind: target.kind, id: target.id };
    setBusy(true);
    setError("");
    try {
      await quotaGrantsApi.add(to, { [metric]: add });
      notify({
        type: "success",
        message: t("quota_grant.done", {
          name: outlook.target === "account" ? accountName : target.name,
          amount: amount(add),
          left: amount(Math.max(0, outlook.after.left ?? 0)),
        }),
      });
      onGranted();
      onClose();
    } catch (reason) {
      setError(formatAccessPolicyError(reason, t) ?? (reason instanceof Error ? reason.message : String(reason)));
    } finally {
      setBusy(false);
    }
  };

  const notes: ReactNode[] = [];
  if (standing && outlook) {
    const periods = periodCells(standing, metric);
    const usedUp = periods.filter((cell) => cell.used >= cell.limit);
    const windowOf = (cell: (typeof periods)[number]) =>
      t(`quota_grant.window.${cell.window as "5h" | "day" | "week" | "month"}`);
    for (const cell of usedUp) {
      const mine = cell.owner === "self";
      notes.push(
        <Callout
          key={`${cell.owner}-${cell.window}`}
          tone="warning"
          actions={
            mine && onReset ? (
              <Button size="xs" onClick={onReset}>
                {t("quota_grant.go_reset")}
              </Button>
            ) : undefined
          }
        >
          {t(mine ? "quota_grant.period_used_up" : "quota_grant.period_used_up_account", {
            window: windowOf(cell),
            used: amount(cell.used),
            limit: amount(cell.limit),
            name: accountName,
          })}
        </Callout>,
      );
    }
    if (outlook.target === "account") {
      notes.push(<p key="account">{t("quota_grant.uses_account", { name: accountName })}</p>);
    } else if (outlook.withAccount && add > 0) {
      notes.push(<p key="both">{t("quota_grant.with_account", { name: accountName, amount: amount(add) })}</p>);
    }
    if (outlook.before.left === null) {
      const only = periods.filter((cell) => !usedUp.includes(cell));
      notes.push(
        <p key="unlimited">
          {only.length > 0
            ? t("quota_grant.unlimited_with_periods", {
                cells: only.map((cell) => `${windowOf(cell)} ${amount(cell.limit)}`).join(t("quota_grant.separator")),
              })
            : t("quota_grant.unlimited_note")}
        </p>,
      );
    } else if (add > 0 && (outlook.after.left ?? 0) <= 0) {
      notes.push(
        <p key="short" className="text-rose-600 dark:text-rose-400">
          {t("quota_grant.still_short", { over: amount(-(outlook.after.left ?? 0)) })}
        </p>,
      );
    }
  }

  const invalid = Boolean(parsed.issue);
  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      size="sm"
      title={t("quota_grant.title", { name: target?.name ?? "" })}
      initialFocus="panel"
      onSubmitShortcut={() => void confirm()}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!outlook || add <= 0 || invalid}
            onClick={() => void confirm()}
          >
            {add > 0 ? t("quota_grant.confirm", { amount: amount(add) }) : t("quota_grant.action")}
          </Button>
        </>
      }
    >
      {loadError ? (
        <Callout
          tone="danger"
          role="alert"
          actions={
            <Button size="sm" onClick={() => load()}>
              {t("common.retry")}
            </Button>
          }
        >
          {loadError}
        </Callout>
      ) : (
        <div className="space-y-4" aria-busy={!standing || undefined}>
          <SegmentedControl
            ariaLabel={t("quota_grant.what")}
            className="w-full"
            value={metric}
            onChange={(next) => {
              setMetric(next);
              setRaw("");
              setError("");
            }}
            options={METRICS.map((value) => ({
              value,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <MetricGlyph metric={value} size={14} />
                  {t(`access_policy.metric_short.${value}`)}
                </span>
              ),
            }))}
          />
          <div>
            <label htmlFor={`${id}-amount`} className="mb-2 block text-xs font-medium text-sn-label2">
              {t("quota_grant.how_much")}
            </label>
            <TextInput
              id={`${id}-amount`}
              size="xl"
              inputMode={metric === "cost" ? "decimal" : "text"}
              autoComplete="off"
              spellCheck={false}
              value={raw}
              placeholder="0"
              disabled={busy}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${id}-issue` : undefined}
              startAdornment={
                <span className="text-lg font-semibold text-sn-label3">{metric === "cost" ? "+$" : "+"}</span>
              }
              className="text-xl font-semibold tabular-nums"
              onChange={(event) => {
                setError("");
                setRaw(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) void confirm();
              }}
            />
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {AMOUNTS[metric].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={add === value}
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setRaw(add === value ? "" : formatDraftValue(metric, value));
                  }}
                  className={cn(
                    "h-8 rounded-full text-xs font-medium tabular-nums transition-[background-color,color,scale] duration-150 active:scale-95 motion-reduce:transition-none",
                    add === value
                      ? "bg-sn-accent text-sn-on-primary"
                      : "bg-sn-label/[0.05] text-sn-label2 hover:bg-sn-label/[0.1] hover:text-sn-label dark:bg-white/[0.07] dark:hover:bg-white/[0.13]",
                  )}
                >
                  {amountOf(metric, value)}
                </button>
              ))}
            </div>
            {parsed.issue ? (
              <p id={`${id}-issue`} className="mt-2 text-xs leading-5 text-rose-600 dark:text-rose-400">
                {issueText(quotaInputIssue(metric, parsed.issue))}
              </p>
            ) : null}
          </div>
          <Balance metric={metric} add={add} before={outlook?.before} after={outlook?.after} />
          {notes.length > 0 ? (
            <div className="space-y-2 text-xs leading-5 text-pretty text-sn-label2">{notes}</div>
          ) : null}
          {error ? (
            <Callout tone="danger" role="alert">
              {error}
            </Callout>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

/** 从「现在还能用」到「加完还能用」；条子从左到右是用掉的、剩下的、这次加的。 */
function Balance({
  metric,
  add,
  before,
  after,
}: {
  metric: QuotaMetric;
  add: number;
  before?: GrantBalance;
  after?: GrantBalance;
}) {
  const { t } = useTranslation();
  const amount = (value: number) => amountOf(metric, Math.max(0, value));
  const kept = Math.max(0, before?.left ?? 0);
  const total = after?.limit ?? 0;
  const share = (value: number) => `${total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0}%`;
  const fill = USAGE_BAR_FILL[usageTone(after && total > 0 ? after.used / total : 0)];
  const grows = add > 0 && (after?.left ?? 0) > kept;

  return (
    <div className="rounded-2xl bg-sn-subtle px-4 py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3">
        <div className="min-w-0">
          <p className="text-xs text-sn-label3">{t("quota_grant.left_now")}</p>
          <p
            className={cn(
              "flex h-8 items-center text-lg font-semibold tabular-nums transition-colors duration-200",
              add > 0 ? "text-sn-label3" : "text-sn-label",
            )}
          >
            {before ? (
              before.left === null ? (
                <span className="text-sm">{t("quota_grant.unlimited")}</span>
              ) : (
                amount(before.left)
              )
            ) : (
              <Skeleton className="block h-5 w-20" rounded="lg" />
            )}
          </p>
        </div>
        <ArrowRight
          size={16}
          aria-hidden="true"
          className={cn("mb-2 transition-colors duration-200", add > 0 ? "text-sn-label2" : "text-sn-label3 opacity-40")}
        />
        <div className="min-w-0 text-right" aria-live="polite">
          <p className="text-xs text-sn-label3">{t("quota_grant.left_after")}</p>
          <p className="flex h-8 items-center justify-end">
            {add > 0 && after ? (
              <NumberFlow
                key={metric}
                value={Math.max(0, after.left ?? 0)}
                format={amount}
                className={cn(
                  "text-2xl font-semibold tracking-tight tabular-nums",
                  (after.left ?? 0) > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400",
                )}
              />
            ) : (
              <span className="text-lg font-semibold text-sn-label-off">–</span>
            )}
          </p>
        </div>
      </div>
      {after && total > 0 ? (
        <>
          <div className="mt-2 flex h-1.5 gap-px overflow-hidden rounded-full bg-sn-label/[0.06] dark:bg-white/10" aria-hidden="true">
            <span
              className="h-full shrink-0 bg-sn-label/20 transition-[width] duration-300 ease-out motion-reduce:transition-none dark:bg-white/25"
              style={{ width: share(after.used) }}
            />
            <span
              className={cn("h-full shrink-0 transition-[width] duration-300 ease-out motion-reduce:transition-none", fill)}
              style={{ width: share(Math.min(kept, Math.max(0, after.left ?? 0))) }}
            />
            {grows ? <span className={cn("h-full flex-1 opacity-50", fill)} /> : null}
          </div>
          <p className="mt-1.5 flex justify-between gap-3 text-xs text-sn-label3 tabular-nums">
            <span>{t("quota_grant.used", { amount: amount(after.used) })}</span>
            <span>{t("quota_grant.total", { amount: amount(total) })}</span>
          </p>
        </>
      ) : null}
    </div>
  );
}
