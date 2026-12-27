import { useCallback, useId, useState, type CSSProperties, type ReactNode } from "react";
import type { UsageBoardWindow } from "@code-proxy/api-client";
import { parseAdditionalQuotaWindowLabel } from "@code-proxy/domain";
import { TooltipBubble, chartPalette, chartUsesIdentityColors } from "@code-proxy/ui";
import { CircleDollarSign, Cpu, Gauge, Hash, type SatinIconComponent } from "@code-proxy/ui/icons";
import type { MonitorHue } from "@features/monitor-widgets/monitorVisuals";
import { translateQuotaText } from "@features/quota-preview/quotaText";
import type { BoardMetric } from "../model/board";

export type Translate = (key: string, options?: Record<string, unknown>) => string;

/** 指标的图标和图标块配色，与监控中心同一组：费用琥珀、请求蓝、Token 紫；占额度用额度条的绿。 */
export const METRIC_LOOK: Record<BoardMetric, { icon: SatinIconComponent; hue: MonitorHue }> = {
  share: { icon: Gauge, hue: "emerald" },
  cost: { icon: CircleDollarSign, hue: "amber" },
  requests: { icon: Hash, hue: "sky" },
  tokens: { icon: Cpu, hue: "violet" },
};

/** 图表着色跟随「外观」：多彩时每个指标有自己的颜色，选了强调色图表就都用强调色。 */
export function metricHue(metric: BoardMetric, isDark: boolean): string {
  const palette = chartPalette(isDark);
  if (!chartUsesIdentityColors()) return palette.primary;
  return metric === "share" ? palette.metric.cache : palette.metric[metric];
}

export const hueStyle = (hue: string): CSSProperties => ({ "--ub-hue": hue }) as CSSProperties;

function spanName(t: Translate, seconds: number): string {
  const days = seconds / 86_400;
  if (days === 7) return t("usage_board.window.week");
  if (days >= 28 && days <= 31) return t("usage_board.window.month");
  if (days >= 1) return t("usage_board.window.days", { count: Math.round(days) });
  return t("usage_board.window.hours", { count: Math.round(seconds / 3_600) });
}

/** 账号的总额度只说多久一个周期；只管一部分模型或产品的额度把名字带上。 */
const WHOLE_ACCOUNT = /^(code_week|code_5h|code_subscription_.*|seven_day|five_hour|weekly_limit)$/;

export function windowName(t: Translate, window: UsageBoardWindow): string {
  const span = spanName(t, window.window_seconds);
  if (WHOLE_ACCOUNT.test(window.key)) return span;
  // 上游把窗口写在名字后面（`GPT-5.3-Codex-Spark: Weekly`）：拆开，写法和别的额度一致。
  const extra = parseAdditionalQuotaWindowLabel(window.label ?? "");
  if (extra) return t("usage_board.window.of", { name: extra.name, span });
  const name = translateQuotaText(t, window.label || window.key);
  return window.key.startsWith("antigravity:") ? t("usage_board.window.of", { name, span }) : name;
}

export interface TipRow {
  label: string;
  value: string;
}

/** 悬停提示：标题（下面可带一行范围）、几行「名称 数值」，可再带一句说明。 */
export function TipFacts({
  title,
  subtitle,
  rows,
  note,
}: {
  title: string;
  subtitle?: string;
  rows: TipRow[];
  note?: ReactNode;
}) {
  return (
    <span className="block min-w-40 text-xs leading-5">
      <span className="block font-semibold">{title}</span>
      {subtitle ? <span className="mb-1 block leading-4 opacity-70">{subtitle}</span> : null}
      {rows.map((row) => (
        <span key={row.label} className="flex items-baseline justify-between gap-5">
          <span className="opacity-70">{row.label}</span>
          <span className="font-medium tabular-nums">{row.value}</span>
        </span>
      ))}
      {note ? <span className="mt-1 block max-w-56 leading-4 opacity-70">{note}</span> : null}
    </span>
  );
}

/** 一张卡只有一个提示气泡，跟着指针换锚点；几百个格子不必各挂一份监听和状态。 */
export function useTip(placement: "top" | "bottom" = "top") {
  const id = useId();
  const [shown, setShown] = useState<{ anchor: HTMLElement; content: ReactNode } | null>(null);
  const show = useCallback(
    (anchor: HTMLElement, content: ReactNode) => setShown({ anchor, content }),
    [],
  );
  const hide = useCallback(() => setShown(null), []);
  const bubble = (
    <TooltipBubble
      id={id}
      open={shown !== null}
      anchorElement={shown?.anchor ?? null}
      content={shown?.content ?? null}
      placement={placement}
    />
  );
  return { show, hide, bubble };
}

/** 高度从 0 展开；收起后仍占着 DOM 的内容对读屏和键盘隐藏。 */
export function Unfold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      className={[
        "grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--sn-ease-out)] motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      ].join(" ")}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
