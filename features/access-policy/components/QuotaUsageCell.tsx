import { useTranslation } from "react-i18next";
import { Infinity as InfinityIcon } from "@code-proxy/ui/icons";
import {
  QUOTA_METRICS,
  QUOTA_WINDOWS,
  type InFlightUsage,
  type QuotaMatrix,
  type QuotaMetric,
  type QuotaWindow,
} from "@code-proxy/api-client";
import { HoverTooltip, cn } from "@code-proxy/ui";
import {
  USAGE_BAR_FILL,
  USAGE_BAR_TRACK,
  USAGE_TEXT,
  formatQuotaAmount,
  inFlightAmount,
  showsInFlight,
  usageRatio,
  usageTone,
} from "../model/quotaFormat";
import { MetricGlyph } from "./metricMeta";

interface CellUsage {
  metric: QuotaMetric;
  window: QuotaWindow;
  limit: number;
  used?: number;
  /** 在途预留：准入检查在已用之外还计入的部分。 */
  held: number;
  /** (已用 + 在途) / 上限：准入检查比的就是这个和。 */
  ratio: number;
}

const collectCells = (limits: QuotaMatrix, usage?: QuotaMatrix, inFlight?: InFlightUsage): CellUsage[] =>
  QUOTA_METRICS.flatMap((metric) =>
    QUOTA_WINDOWS.flatMap((window): CellUsage[] => {
      const limit = limits[metric][window];
      if (limit <= 0) return [];
      const used = usage?.[metric][window];
      const held = inFlightAmount(inFlight, metric);
      // 没有用量（模板列表）就没有占比，在途也不算。
      const ratio = usageRatio(typeof used === "number" ? used + held : used, limit);
      return [{ metric, window, limit, used, held, ratio }];
    }),
  );

/** 进度条宽度（%）：有一点用量也至少露出 4%，免得看起来像没用过。 */
const barPercent = (ratio: number): number => Math.min(100, Math.max(ratio > 0 ? 4 : 0, ratio * 100));

/** 「不限制」：简约风格是中性胶囊，多彩风格叠回绿色；plain 时改为纯文字与其它额度行对齐。 */
export function UnlimitedChip({ label, plain = false }: { label: string; plain?: boolean }) {
  if (plain) {
    return (
      <span className="inline-flex h-5 items-center gap-1 text-xs leading-4 text-sn-label2">
        <InfinityIcon size={12} aria-hidden="true" className="shrink-0 text-sn-label3" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded-full bg-sn-label/[0.05] px-2 text-xs font-medium leading-4 text-sn-label2 dark:bg-white/[0.07] colorful:bg-emerald-50 colorful:text-emerald-700 colorful:dark:bg-emerald-500/10 colorful:dark:text-emerald-300">
      <InfinityIcon size={14} aria-hidden="true" className="text-sn-label3 colorful:text-current" />
      {label}
    </span>
  );
}

function CellLine({
  cell,
  withBar,
  adaptive = false,
  index = 0,
}: {
  cell: CellUsage;
  withBar: boolean;
  adaptive?: boolean;
  index?: number;
}) {
  const { t } = useTranslation();
  const tone = usageTone(cell.ratio);
  const hasUsage = typeof cell.used === "number";
  const label = `${t(`access_policy.window_short.${cell.window}`)}`;
  // 自适应窄列（<236px）单列堆叠时与 GridTwoLineCell 对齐为 20px + 16px = 36px，进度条贴底边不撑高行。
  const stackLineClass = adaptive
    ? index === 0
      ? "h-5 @[236px]:h-5"
      : index === 1
        ? "h-4 @[236px]:h-5"
        : "mt-1 h-4 @[236px]:mt-0 @[236px]:h-5"
    : "h-5";
  const stackBarClass = adaptive
    ? index === 0
      ? "absolute inset-x-0 bottom-0 h-[2px] @[236px]:top-full @[236px]:bottom-auto @[236px]:h-1"
      : "absolute inset-x-0 top-full h-[2px] @[236px]:h-1"
    : "relative h-1";
  return (
    <div className={cn("min-w-0", adaptive ? "relative" : null)}>
      <div className={cn("flex min-w-0 items-center gap-1 text-xs leading-4", stackLineClass)}>
        <MetricGlyph metric={cell.metric} size={12} />
        <span className="shrink-0 font-semibold text-sn-label2">{label}</span>
        <span className={cn("min-w-0 truncate tabular-nums", hasUsage ? USAGE_TEXT[tone] : "text-sn-label2")}>
          {hasUsage
            ? `${formatQuotaAmount(cell.metric, cell.used, { compact: true })} / ${formatQuotaAmount(cell.metric, cell.limit, { compact: true })}`
            : formatQuotaAmount(cell.metric, cell.limit, { compact: true })}
        </span>
      </div>
      {withBar && hasUsage ? (
        <div className={cn("overflow-hidden rounded-full", stackBarClass, USAGE_BAR_TRACK[tone])}>
          {/* 在途预留画在已用后面、颜色更浅：条的总长就是准入检查看到的量。 */}
          {cell.held > 0 ? (
            <div
              data-testid="quota-bar-in-flight"
              className={cn("absolute inset-y-0 left-0 rounded-full opacity-40", USAGE_BAR_FILL[tone])}
              style={{ width: `${barPercent(cell.ratio)}%` }}
            />
          ) : null}
          <div
            className={cn("relative h-full rounded-full", USAGE_BAR_FILL[tone])}
            style={{ width: `${barPercent(usageRatio(cell.used, cell.limit))}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * 列表里的额度格：只列出配置了的格子，按用量占比从高到低排——最该关注的在最前面。
 * 两列网格，最多四格（两行，和账号名两行等高）；放不下的收进最后一格的「+N」，悬停看全部。
 * 没有任何限额时显示「不限制」。不传 usage 时只显示上限（模板列表）。
 * inFlight 是在途预留：进度条在已用之后用浅色接上，悬停写明「已用 / 在途预留 / 上限」。
 */
export function QuotaUsageCell({
  limits,
  usage,
  inFlight,
  max = 4,
  adaptiveColumns = false,
  plainUnlimited = false,
  className,
}: {
  limits: QuotaMatrix;
  usage?: QuotaMatrix;
  inFlight?: InFlightUsage;
  max?: number;
  /** 窄列下自动由两列收成单列上下堆叠，宽列保持两列并排。 */
  adaptiveColumns?: boolean;
  /** 「不限制」以纯文字展示（与模板卡片里其余纯文字额度对齐）。 */
  plainUnlimited?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const cells = collectCells(limits, usage, inFlight);
  if (cells.length === 0) return <UnlimitedChip label={t("access_policy.unlimited")} plain={plainUnlimited} />;
  const ordered = usage ? [...cells].sort((a, b) => b.ratio - a.ratio) : cells;
  // 超出时最后一格让给「+N」，总格数仍是 max。
  const visible = ordered.length > max ? ordered.slice(0, max - 1) : ordered;
  const hidden = ordered.length - visible.length;
  const withBar = Boolean(usage);
  const describe = (cell: CellUsage) => {
    if (typeof cell.used !== "number") {
      return `${t(`access_policy.metric.${cell.metric}`)} · ${t(`access_policy.window.${cell.window}`)}: ${formatQuotaAmount(cell.metric, cell.limit)}`;
    }
    const values = {
      metric: t(`access_policy.metric.${cell.metric}`),
      window: t(`access_policy.window.${cell.window}`),
      used: formatQuotaAmount(cell.metric, cell.used),
      limit: formatQuotaAmount(cell.metric, cell.limit),
    };
    return showsInFlight(cell.metric, cell.held)
      ? t("access_policy.cell_usage_detail_in_flight", { ...values, held: formatQuotaAmount(cell.metric, cell.held) })
      : t("access_policy.cell_usage_detail", values);
  };
  const grid = (
    <div
      className={cn(
        "grid min-w-0 items-start",
        adaptiveColumns
          ? "w-full grid-cols-1 gap-y-0 @[236px]:grid-cols-2 @[236px]:gap-x-2 @[236px]:gap-y-1"
          : "grid-cols-2 gap-x-2 gap-y-1",
        adaptiveColumns ? undefined : className,
      )}
    >
      {visible.map((cell, index) => (
        <div key={`${cell.metric}.${cell.window}`} className="min-w-0" title={describe(cell)}>
          <CellLine cell={cell} withBar={withBar} adaptive={adaptiveColumns} index={index} />
        </div>
      ))}
      {hidden > 0 ? (
        <HoverTooltip
          className="!flex"
          content={
            <ul className="space-y-0.5 text-xs">
              {ordered.map((cell) => (
                <li key={`${cell.metric}.${cell.window}`}>{describe(cell)}</li>
              ))}
            </ul>
          }
        >
          <button
            type="button"
            aria-label={t("access_policy.more_cells", { count: hidden })}
            className={cn(
              "inline-flex h-5 items-center rounded-full bg-sn-label/[0.05] px-2 text-xs font-medium tabular-nums text-sn-label2 hover:bg-sn-label/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.1]",
              adaptiveColumns ? "mt-1 @[236px]:mt-0" : null,
            )}
          >
            +{hidden}
          </button>
        </HoverTooltip>
      ) : null}
    </div>
  );
  return adaptiveColumns ? <div className={cn("@container min-w-0 w-full", className)}>{grid}</div> : grid;
}
