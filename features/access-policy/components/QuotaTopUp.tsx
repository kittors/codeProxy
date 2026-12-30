import { useTranslation } from "react-i18next";
import type { QuotaMetric } from "@code-proxy/api-client";
import { Button, TextInput } from "@code-proxy/ui";
import { parseQuotaInput } from "../model/policyDraft";
import { quotaInputIssue } from "../model/policyValidation";
import { formatQuotaAmount } from "../model/quotaFormat";
import { toppedUpLimit } from "../model/topUp";
import { useIssueText } from "./useIssueText";

/** 常给的数额，点一下就填好。 */
const PRESETS: Record<QuotaMetric, readonly string[]> = {
  cost: ["10", "50", "100"],
  requests: ["100", "1K", "10K"],
  tokens: ["1M", "10M", "100M"],
};

/**
 * 「再给多少」：累计上限填的是总数，直接改要自己拿计算器加。这里只填要加的数，上面那一格
 * 跟着算好（随表单一起保存），并写明加完还能用多少。撤销就回到打开时的样子。
 */
export function QuotaTopUp({
  id,
  metric,
  add,
  base,
  granted,
  used,
  ceiling,
  onAdd,
  onUndo,
  onDone,
}: {
  id: string;
  metric: QuotaMetric;
  /** 输入框里的原始文本。 */
  add: string;
  /** 打开时这一格的上限。 */
  base: number;
  granted: number;
  used: number;
  /** 账号同一格的上限，0 是没有。 */
  ceiling: number;
  onAdd: (add: string) => void;
  onUndo: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const issueText = useIssueText();
  const amount = (value: number) => formatQuotaAmount(metric, value);
  const parsed = parseQuotaInput(metric, add);
  const next = toppedUpLimit(metric, { limit: base, granted, used, add: parsed.value ?? 0 });
  const total = next + granted;
  const from = base + granted;
  const left = total - used;

  let bad = true;
  let preview: string;
  if (parsed.issue) {
    preview = issueText(quotaInputIssue(metric, parsed.issue));
  } else if (!parsed.value) {
    bad = false;
    preview =
      from > 0
        ? t("access_policy.top_up_now", { limit: amount(from), used: amount(used) })
        : t("access_policy.top_up_now_unlimited", { used: amount(used) });
  } else if (ceiling > 0 && next > ceiling) {
    preview = t("access_policy.top_up_over_ceiling", {
      limit: amount(total),
      ceiling: amount(ceiling),
    });
  } else if (left <= 0) {
    preview = t("access_policy.top_up_short", { limit: amount(total), used: amount(used) });
  } else {
    bad = false;
    preview = t("access_policy.top_up_result", {
      limit: amount(total),
      used: amount(used),
      left: amount(left),
    });
  }

  const label = t("access_policy.top_up_label", { metric: t(`access_policy.metric.${metric}`) });
  return (
    <div
      role="group"
      aria-label={label}
      className="rounded-2xl bg-sn-label/[0.04] p-3 dark:bg-white/[0.06]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-xs font-medium text-sn-label2">
          {label}
        </label>
        <TextInput
          id={id}
          size="sm"
          autoFocus
          inputMode={metric === "cost" ? "decimal" : "text"}
          value={add}
          placeholder={PRESETS[metric][1]}
          aria-invalid={parsed.issue ? true : undefined}
          aria-describedby={`${id}-preview`}
          autoComplete="off"
          spellCheck={false}
          className="w-24 text-center tabular-nums"
          onChange={(event) => onAdd(event.target.value)}
        />
        <div className="flex items-center gap-1">
          {PRESETS[metric].map((preset) => (
            <Button key={preset} size="xs" variant="ghost" onClick={() => onAdd(preset)}>
              {`+${metric === "cost" ? "$" : ""}${preset}`}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Button size="xs" variant="ghost" onClick={onUndo}>
            {t("access_policy.top_up_undo")}
          </Button>
          <Button size="xs" variant="secondary" onClick={onDone}>
            {t("access_policy.top_up_done")}
          </Button>
        </div>
      </div>
      <p
        id={`${id}-preview`}
        aria-live="polite"
        className={`mt-2 text-xs leading-5 ${bad ? "text-rose-600 dark:text-rose-400" : "text-sn-label2"}`}
      >
        {preview}
      </p>
    </div>
  );
}
