import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Network } from "@code-proxy/ui/icons";
import type { ProxyPoolEntry } from "@code-proxy/api-client/endpoints/proxies";
import { Select, type SelectOption } from "@code-proxy/ui";
import {
  proxyDisplayURL,
  proxyEndpoint,
  proxyLatencyTone,
  proxyProtocol,
  type ProxyCheckState,
  type ProxyLatencyTone,
} from "./proxy-utils";

interface ProxyPoolSelectProps {
  value: string;
  onChange: (value: string) => void;
  entries: ProxyPoolEntry[];
  label?: string;
  hint?: string;
  ariaLabel?: string;
  noneLabel?: string;
  checkState?: ProxyCheckState;
  showDetails?: boolean;
}

/**
 * 与代理池页同一套分档。简约风格：快是绿、慢是琥珀、失败是红；中等延迟（300ms–1s）属于正常范围，
 * 中性标签 + 数字就够了。多彩风格下中等叠回琥珀、慢叠回橙色，每一档都有自己的颜色。
 */
const latencyToneClasses: Record<ProxyLatencyTone, string> = {
  none: "bg-sn-label/[0.05] text-sn-label3 dark:bg-white/[0.07]",
  fast: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  medium:
    "bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07] colorful:bg-amber-50 colorful:text-amber-700 colorful:dark:bg-amber-950/30 colorful:dark:text-amber-200",
  slow: "bg-amber-500/10 text-amber-700 dark:text-amber-300 colorful:bg-orange-50 colorful:text-orange-700 colorful:dark:bg-orange-950/30 colorful:dark:text-orange-200",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

/** 平台共享的代理：说明性质的天蓝淡底标签，和代理池页、账号页的共享徽标同色。 */
const SHARED_TAG_CLASS =
  "shrink-0 rounded-md bg-sky-500/10 px-1.5 py-0.5 text-2xs font-semibold text-sky-700 dark:text-sky-300";

export function ProxyPoolSelect({
  value,
  onChange,
  entries,
  label,
  hint,
  ariaLabel,
  noneLabel,
  checkState = {},
  showDetails = false,
}: ProxyPoolSelectProps) {
  const { t } = useTranslation();

  const options = useMemo<SelectOption[]>(() => {
    const normalizedValue = value.trim();
    const seen = new Set<string>();
    const base: SelectOption[] = [{ value: "", label: noneLabel ?? t("proxies.select_none") }];

    entries.forEach((entry) => {
      const id = entry.id.trim();
      if (!id || seen.has(id)) return;
      seen.add(id);
      const result = checkState[id];
      const tone = proxyLatencyTone(result);
      // 平台共享的条目没有 url，只有打码后的 maskedUrl（协议 + 主机），协议也从它读。
      const protocol = proxyProtocol(proxyDisplayURL(entry));
      const endpoint = proxyEndpoint(entry);
      const sharedTag = entry.shared ? (
        <span className={SHARED_TAG_CLASS}>{t("proxies.shared_tag")}</span>
      ) : null;
      const disabledTag = !entry.enabled ? (
        <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-2xs font-semibold text-amber-700 dark:text-amber-300">
          {t("proxies.disabled")}
        </span>
      ) : null;
      const displayName = entry.name || id;
      const latencyText =
        typeof result?.latencyMs === "number"
          ? `${result.latencyMs} ms`
          : result?.checking
            ? t("common.loading_ellipsis")
            : "";
      const statusText =
        typeof result?.ok === "boolean"
          ? result.ok
            ? t("proxies.check_ok")
            : t("proxies.check_failed")
          : t("proxies.check_pending");
      const checkSummary = latencyText ? `${statusText} · ${latencyText}` : statusText;
      const errorMessage = result?.message && result.ok === false ? result.message : "";
      base.push({
        value: id,
        triggerLabel: showDetails ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <Network size={14} className="shrink-0 text-sn-label3" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{displayName}</span>
            {sharedTag}
            <span className="shrink-0 pr-1.5 text-xs font-medium text-sn-label3">
              {protocol} · {endpoint}
            </span>
          </span>
        ) : undefined,
        label: showDetails ? (
          <span data-option-multiline="" className="flex min-w-0 items-start gap-2">
            <Network size={14} className="mt-0.5 shrink-0 text-sn-label3" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 flex-1 truncate leading-snug">
                  <span className="font-medium text-sn-label">{displayName}</span>
                  <span className="ml-1 text-xs font-normal text-sn-label3">({id})</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {sharedTag}
                  {disabledTag}
                  <span
                    data-latency-tone={tone}
                    className={[
                      "shrink-0 rounded-full px-2 py-0.5 text-2xs font-semibold leading-none",
                      latencyToneClasses[tone],
                    ].join(" ")}
                    title={result?.message}
                  >
                    {checkSummary}
                  </span>
                </span>
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug text-sn-label3">
                <span className="shrink-0 font-semibold text-sn-label2">{protocol}</span>
                <span className="shrink-0 font-mono">{endpoint}</span>
                {entry.description ? (
                  <span className="min-w-0 truncate">{entry.description}</span>
                ) : null}
              </span>
              {errorMessage ? (
                <span
                  data-testid="proxy-pool-option-error"
                  title={errorMessage}
                  className="block whitespace-normal break-words text-xs leading-snug text-rose-600 dark:text-rose-300"
                >
                  {errorMessage}
                </span>
              ) : null}
            </span>
          </span>
        ) : (
          <span className="flex min-w-0 items-center gap-2">
            <Network size={14} className="shrink-0 text-sn-label3" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">
              {displayName}
              <span className="ml-1 text-xs text-sn-label3">({id})</span>
            </span>
            {sharedTag}
            {disabledTag}
          </span>
        ),
      });
    });

    if (normalizedValue && !seen.has(normalizedValue)) {
      base.push({
        value: normalizedValue,
        label: t("proxies.select_missing", { id: normalizedValue }),
      });
    }

    return base;
  }, [checkState, entries, noneLabel, showDetails, t, value]);

  return (
    <div className="space-y-2">
      {label ? (
        <p className="text-xs font-semibold text-sn-label2">{label}</p>
      ) : null}
      <Select
        value={value.trim()}
        onChange={onChange}
        options={options}
        placeholder={t("proxies.select_placeholder")}
        aria-label={ariaLabel ?? label ?? t("proxies.select_label")}
        className="w-full"
      />
      {hint ? <p className="text-xs text-sn-label3">{hint}</p> : null}
    </div>
  );
}
