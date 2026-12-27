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
import { HoverTooltip, Tag, cn, useAppearance } from "@code-proxy/ui";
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

/** 窄列额度文字默认上限（按最长如「日 $1,234.56 / $2,000」估算，px @ 1x）。 */
const DEFAULT_MAX_TEXT_WIDTH = 144;
/** 切双列时每格最小进度条宽度下限（px @ 1x）。 */
const WIDE_MIN_BAR_WIDTH = 48;
/** 双列网格固定开销：gap-x-3 × 2 (24px) + 右侧 +N 轨道 2rem (32px)。 */
const WIDE_TWO_COL_FIXED_WIDTH = 56;

export interface QuotaColumnSizing {
  /** 窄列单行模式下文字轨道宽度（px，已按当前缩放与文字大小计算，上限 144px * scale * textScale）。 */
  textWidth: number;
  /** 允许切到双列并排的最小容器宽度（px，已按当前缩放与文字大小计算）。 */
  twoColMinWidth: number;
}

export interface QuotaTypography {
  uiScale?: number | null;
  textScale?: number;
  weightShift?: number;
}

const readRootScale = (): number => {
  if (typeof document === "undefined") return 1;
  const fontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(fontSize) && fontSize > 0 ? fontSize / 16 : 1;
};

const readUiScale = (appearance?: QuotaTypography): number => {
  if (typeof appearance?.uiScale === "number" && Number.isFinite(appearance.uiScale) && appearance.uiScale > 0) {
    return appearance.uiScale;
  }
  const rootScale = readRootScale();
  if (appearance && appearance.uiScale === null && typeof document !== "undefined") {
    // Provider 刚把 uiScale 切回 null 时，useLayoutEffect 还没移除旧变量，先按旧值还原浏览器基准缩放。
    const applied = Number.parseFloat(document.documentElement.style.getPropertyValue("--sn-pref-ui-scale"));
    if (Number.isFinite(applied) && applied > 0) return rootScale / applied;
  }
  return rootScale;
};

const readTextScale = (appearance?: QuotaTypography): number => {
  if (typeof appearance?.textScale === "number" && Number.isFinite(appearance.textScale) && appearance.textScale > 0) {
    return appearance.textScale;
  }
  if (typeof document === "undefined") return 1;
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sn-pref-text-scale"));
  return Number.isFinite(value) && value > 0 ? value : 1;
};

const readWeightShift = (appearance?: QuotaTypography): number => {
  if (typeof appearance?.weightShift === "number" && Number.isFinite(appearance.weightShift)) {
    return appearance.weightShift;
  }
  if (typeof document === "undefined") return 0;
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sn-pref-weight-shift"));
  return Number.isFinite(value) ? value : 0;
};

const clampWeight = (base: number, shift: number): number => Math.min(900, Math.max(100, Math.round(base + shift)));

const defaultQuotaColumnSizing = (scale = readRootScale(), textScale = readTextScale()): QuotaColumnSizing => {
  const maxTextWidth = Math.ceil(DEFAULT_MAX_TEXT_WIDTH * scale * textScale);
  return {
    textWidth: maxTextWidth,
    twoColMinWidth: 2 * Math.max(maxTextWidth, Math.ceil(WIDE_MIN_BAR_WIDTH * scale)) + Math.ceil(WIDE_TWO_COL_FIXED_WIDTH * scale),
  };
};

let measureContext: CanvasRenderingContext2D | null | undefined;
const getMeasureContext = (): CanvasRenderingContext2D | null => {
  if (measureContext !== undefined) return measureContext;
  if (typeof document === "undefined" || (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent))) {
    measureContext = null;
    return null;
  }
  try {
    measureContext = document.createElement("canvas").getContext("2d");
  } catch {
    measureContext = null;
  }
  return measureContext;
};

const formatQuotaCellValue = (cell: CellUsage): string =>
  typeof cell.used === "number"
    ? `${formatQuotaAmount(cell.metric, cell.used, { compact: true })} / ${formatQuotaAmount(cell.metric, cell.limit, { compact: true })}`
    : formatQuotaAmount(cell.metric, cell.limit, { compact: true });

/** 按当前页实际显示的额度文字测出统一轨道宽度与双列门槛，避免首帧固定占满 144px 或俄文在双列裁字。 */
export function measureQuotaColumnWidths(
  rows: ReadonlyArray<{ limits: QuotaMatrix; usage?: QuotaMatrix; inFlight?: InFlightUsage }>,
  t: (key: string, options?: Record<string, unknown>) => string,
  appearance?: QuotaTypography,
): QuotaColumnSizing {
  const scale = readUiScale(appearance);
  const textScale = readTextScale(appearance);
  const weightShift = readWeightShift(appearance);
  const maxTextWidth = Math.ceil(DEFAULT_MAX_TEXT_WIDTH * scale * textScale);
  const ctx = getMeasureContext();
  if (!ctx) return defaultQuotaColumnSizing(scale, textScale);

  const fontFamily = getComputedStyle(document.body).fontFamily || "sans-serif";
  // 页面上 text-xs 跟随 --sn-pref-text-scale，字重跟随 --sn-pref-weight-shift；图标（svg.sn-ic）与间距只跟随 --ui-scale。
  const fontSizePx = 12 * scale * textScale;
  const labelWeight = clampWeight(600, weightShift);
  // 表格正文固定字重 400，不跟随 --sn-pref-weight-shift；只有窗口名（font-semibold）带偏移。
  const valueWeight = 400;
  let narrowMax = 0;
  let wideMax = 0;

  const measureCell = (cell: CellUsage): number => {
    const label = t(`access_policy.window_short.${cell.window}`);
    const value = formatQuotaCellValue(cell);
    // 等宽数字场景下 '0' 比窄数字宽，同时测原串和等宽样本取较大值，防止亚像素截断。
    const tabularSample = value.replace(/\d/g, "0");
    ctx.font = `${labelWeight} ${fontSizePx}px ${fontFamily}`;
    const labelWidth = ctx.measureText(label).width;
    ctx.font = `${valueWeight} ${fontSizePx}px ${fontFamily}`;
    const valueWidth = Math.max(ctx.measureText(value).width, ctx.measureText(tabularSample).width);
    return Math.ceil(12 * scale + 8 * scale + labelWidth + valueWidth + 2 * scale);
  };

  for (const row of rows) {
    if (!row.usage) continue;
    const cells = collectCells(row.limits, row.usage, row.inFlight);
    if (cells.length === 0) continue;
    const ordered = [...cells].sort((a, b) => b.ratio - a.ratio);
    const narrowVisible = ordered.slice(0, ordered.length > 2 ? 1 : 2);
    const wideVisible = ordered.slice(0, 2);
    for (const cell of narrowVisible) narrowMax = Math.max(narrowMax, measureCell(cell));
    for (const cell of wideVisible) wideMax = Math.max(wideMax, measureCell(cell));
  }

  const textWidth = narrowMax > 0 ? Math.min(maxTextWidth, narrowMax) : maxTextWidth;
  const wideTextWidth = wideMax > 0 ? Math.min(maxTextWidth, wideMax) : textWidth;
  const twoColMinWidth =
    2 * Math.max(wideTextWidth, Math.ceil(WIDE_MIN_BAR_WIDTH * scale)) +
    Math.ceil(WIDE_TWO_COL_FIXED_WIDTH * scale);
  return { textWidth, twoColMinWidth };
}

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
        {formatQuotaCellValue(cell)}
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
  columnSizing,
  plainUnlimited = false,
  order = "pressure",
  className,
}: {
  limits: QuotaMatrix;
  usage?: QuotaMatrix;
  inFlight?: InFlightUsage;
  max?: number;
  /** 窄列下自动由两列收成「每行一条、右侧对齐进度条」，宽列保持两列并排。 */
  adaptiveColumns?: boolean;
  /** 当前页预计算好的文字轨道宽度与双列门槛，使同一列首帧即对齐且无宽度跳变。 */
  columnSizing?: QuotaColumnSizing;
  /** 「不限制」以纯文字展示（与模板卡片里其余纯文字额度对齐）。 */
  plainUnlimited?: boolean;
  /** pressure：最紧的排最前（列表里一眼看到谁快用完）；period：固定按 5 小时、日、周、月，几张卡片并排时位置一致。 */
  order?: "pressure" | "period";
  className?: string;
}) {
  const { t } = useTranslation();
  const { settings: appearance } = useAppearance();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [compactSingle, setCompactSingle] = useState(false);
  const resolvedSizing =
    columnSizing ?? defaultQuotaColumnSizing(readUiScale(appearance), readTextScale(appearance));
  const { textWidth, twoColMinWidth } = resolvedSizing;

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
      setCompactSingle(width < twoColMinWidth);
    };
    sync();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(sync);
    ro.observe(node);
    return () => ro.disconnect();
  }, [adaptiveColumns, twoColMinWidth]);

  const cells = collectCells(limits, usage, inFlight);
  if (cells.length === 0) return <UnlimitedChip label={t("access_policy.unlimited")} plain={plainUnlimited} />;
  const ordered = usage && order === "pressure" ? [...cells].sort((a, b) => b.ratio - a.ratio) : cells;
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
        data-quota-layout="single"
        className={cn(
          "grid w-full min-w-0 items-center gap-x-2 gap-y-0",
          withBar ? undefined : "grid-cols-1",
          className,
        )}
        style={withBar ? { gridTemplateColumns: `${textWidth}px minmax(20px, 1fr)` } : undefined}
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
        data-quota-layout="double"
        className={cn(
          "grid w-full min-w-0 items-center gap-x-3 gap-y-0",
          "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem]",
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
