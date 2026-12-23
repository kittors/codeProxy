import { useLayoutEffect, useRef, useState } from "react";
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
import { HoverTooltip, Tag, cn } from "@code-proxy/ui";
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

/** 窄于该容器像素宽度时退为「每行一条、进度条在同一行右侧」；宽列两列并排。 */
const WIDE_TWO_COL_MIN_WIDTH = 264;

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
      <span className="inline-flex h-4 items-center gap-1 text-xs leading-4 text-sn-label2">
        <InfinityIcon size={12} aria-hidden="true" className="shrink-0 text-sn-label3" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <Tag className="colorful:bg-emerald-50 colorful:text-emerald-700 colorful:dark:bg-emerald-500/10 colorful:dark:text-emerald-300">
      <InfinityIcon size={14} aria-hidden="true" className="text-sn-label3 colorful:text-current" />
      {label}
    </Tag>
  );
}

function QuotaBar({
  cell,
  className,
  positioned = false,
}: {
  cell: CellUsage;
  className?: string;
  positioned?: boolean;
}) {
  const tone = usageTone(cell.ratio);
  return (
    <div className={cn(positioned ? undefined : "relative", "h-1 overflow-hidden rounded-full", USAGE_BAR_TRACK[tone], className)}>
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
  );
}

function QuotaText({ cell }: { cell: CellUsage }) {
  const { t } = useTranslation();
  const tone = usageTone(cell.ratio);
  const hasUsage = typeof cell.used === "number";
  const label = `${t(`access_policy.window_short.${cell.window}`)}`;
  return (
    <>
      <MetricGlyph metric={cell.metric} size={12} />
      <span className="shrink-0 font-semibold text-sn-label2">{label}</span>
      <span className={cn("min-w-0 truncate tabular-nums", hasUsage ? USAGE_TEXT[tone] : "text-sn-label2")}>
        {hasUsage
          ? `${formatQuotaAmount(cell.metric, cell.used, { compact: true })} / ${formatQuotaAmount(cell.metric, cell.limit, { compact: true })}`
          : formatQuotaAmount(cell.metric, cell.limit, { compact: true })}
      </span>
    </>
  );
}

function MoreCellsTag({
  ordered,
  hidden,
  describe,
}: {
  ordered: readonly CellUsage[];
  hidden: number;
  describe: (cell: CellUsage) => string;
}) {
  const { t } = useTranslation();
  return (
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
      <Tag
        size="compact"
        aria-label={t("access_policy.more_cells", { count: hidden })}
        onClick={() => undefined}
        className="text-sn-label2 hover:bg-sn-label/[0.08] dark:hover:bg-white/[0.1]"
      >
        +{hidden}
      </Tag>
    </HoverTooltip>
  );
}

/**
 * 列表里的额度格：只列出配置了的格子，按用量占比从高到低排——最该关注的在最前面。
 * 宽列两列网格（每条自带 4px 圆头进度条）；开启 adaptiveColumns 后在窄列（<264px）退为每行一条：
 * 图标和文字在左、进度条在同一行右侧占满剩余宽度，两行进度条左缘对齐，总高不超过 36px，多出的收进「+N」。
 * 没有任何限额时显示「不限制」。不传 usage 时只显示上限（模板列表）。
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
  /** 窄列下自动由两列收成「每行一条、右侧对齐进度条」，宽列保持两列并排。 */
  adaptiveColumns?: boolean;
  /** 「不限制」以纯文字展示（与模板卡片里其余纯文字额度对齐）。 */
  plainUnlimited?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [compactSingle, setCompactSingle] = useState(false);

  useLayoutEffect(() => {
    if (!adaptiveColumns) {
      setCompactSingle(false);
      return undefined;
    }
    const node = containerRef.current;
    if (!node) return undefined;
    const sync = () => {
      const width = node.clientWidth;
      if (width <= 0) return;
      setCompactSingle(width < WIDE_TWO_COL_MIN_WIDTH);
    };
    sync();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(sync);
    ro.observe(node);
    return () => ro.disconnect();
  }, [adaptiveColumns]);

  const cells = collectCells(limits, usage, inFlight);
  if (cells.length === 0) return <UnlimitedChip label={t("access_policy.unlimited")} plain={plainUnlimited} />;
  const ordered = usage ? [...cells].sort((a, b) => b.ratio - a.ratio) : cells;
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

  if (adaptiveColumns && compactSingle) {
    // 窄列严格限制两行（20px + 16px = 36px）：正好 2 条时两条各带右侧对齐条；3+ 条时第 1 条带条，第 2 行收起为「+N」。
    const visibleCount = ordered.length > 2 ? 1 : ordered.length;
    const visible = ordered.slice(0, visibleCount);
    const hidden = ordered.length - visible.length;
    return (
      <div
        ref={containerRef}
        className={cn(
          "grid w-full min-w-0 items-center gap-x-2 gap-y-0",
          withBar ? "grid-cols-[max-content_minmax(20px,1fr)]" : "grid-cols-1",
          className,
        )}
      >
        {visible.map((cell, index) => {
          const rowHeight = index === 0 ? "h-5" : "h-4";
          const hasUsage = typeof cell.used === "number";
          const detail = describe(cell);
          if (!withBar) {
            return (
              <div
                key={`${cell.metric}.${cell.window}`}
                title={detail}
                className={cn("flex min-w-0 items-center gap-1 text-xs leading-4", rowHeight)}
              >
                <QuotaText cell={cell} />
              </div>
            );
          }
          return (
            <div key={`${cell.metric}.${cell.window}`} className="contents">
              <div
                title={detail}
                className={cn("flex min-w-0 items-center gap-1 text-xs leading-4", rowHeight)}
              >
                <QuotaText cell={cell} />
              </div>
              <div title={detail} className={cn("flex min-w-0 items-center", rowHeight)}>
                {hasUsage ? <QuotaBar cell={cell} className="w-full" /> : null}
              </div>
            </div>
          );
        })}
        {hidden > 0 ? (
          <div className={cn("flex h-4 items-center", withBar ? "col-span-2" : null)}>
            <MoreCellsTag ordered={ordered} hidden={hidden} describe={describe} />
          </div>
        ) : null}
      </div>
    );
  }

  // 宽列且开启 adaptiveColumns 时固定一行两列（超过 2 条收进右侧 +N）：
  // 每格严格为流内 36px（第一行 h-5 文字，第二行 h-4 放 4px 进度条），避免绝对定位被 overflow-hidden 裁掉且与两行单元格基线对齐。
  if (adaptiveColumns) {
    const visible = ordered.length > 2 ? ordered.slice(0, 2) : ordered;
    const hidden = ordered.length - visible.length;
    return (
      <div
        ref={containerRef}
        className={cn(
          "grid w-full min-w-0 items-center gap-x-3 gap-y-0",
          hidden > 0 ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" : "grid-cols-2",
          className,
        )}
      >
        {visible.map((cell) => {
          const hasUsage = typeof cell.used === "number";
          return (
            <div key={`${cell.metric}.${cell.window}`} className="flex min-w-0 flex-col" title={describe(cell)}>
              <div className="flex h-5 min-w-0 items-center gap-1 text-xs leading-4">
                <QuotaText cell={cell} />
              </div>
              {withBar ? (
                <div className="flex h-4 min-w-0 items-center">
                  {hasUsage ? <QuotaBar cell={cell} className="w-full" /> : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {hidden > 0 ? (
          <div className={cn("flex items-center", withBar ? "h-5 self-start" : "h-5")}>
            <MoreCellsTag ordered={ordered} hidden={hidden} describe={describe} />
          </div>
        ) : null}
      </div>
    );
  }

  // 超出时最后一格让给「+N」，总格数仍是 max。
  const visible = ordered.length > max ? ordered.slice(0, max - 1) : ordered;
  const hidden = ordered.length - visible.length;
  const grid = (
    <div
      className={cn(
        "grid min-w-0 items-center grid-cols-2 gap-x-2 gap-y-1",
        className,
      )}
    >
      {visible.map((cell) => {
        const hasUsage = typeof cell.used === "number";
        return (
          <div key={`${cell.metric}.${cell.window}`} className="min-w-0" title={describe(cell)}>
            <div className="flex h-4 min-w-0 items-center gap-1 text-xs leading-4">
              <QuotaText cell={cell} />
            </div>
            {withBar && hasUsage ? <QuotaBar cell={cell} className="w-full" /> : null}
          </div>
        );
      })}
      {hidden > 0 ? <MoreCellsTag ordered={ordered} hidden={hidden} describe={describe} /> : null}
    </div>
  );
  return grid;
}
