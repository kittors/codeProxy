import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button, CountBadge, EmptyState } from "@code-proxy/ui";
import { ChevronRight, RotateCcw, X } from "@code-proxy/ui/icons";
import type { BoardMetric, BreakdownItem } from "../model/board";
import { formatMetric, formatShare } from "../model/format";
import { treemap } from "../model/treemap";
import { TipFacts, useTip, type TipRow } from "./boardParts";

/** 最多画这么多块；放不下名字的也不画，都算进下面那句「其余」。 */
const MAX_TILES = 16;
/** 一块至少这么大（平方像素），名字才写得下。 */
const MIN_AREA = 3200;

/** 从大到小，画到第几个还写得下名字。 */
function legible(items: readonly BreakdownItem[], area: number): number {
  let sum = items.slice(0, MAX_TILES).reduce((total, item) => total + item.fraction, 0);
  let count = Math.min(MAX_TILES, items.length);
  while (count > 1 && (items[count - 1].fraction / sum) * area < MIN_AREA) {
    count -= 1;
    sum -= items[count].fraction;
  }
  return count;
}

/**
 * 「另一头」是谁，用占比方块图画：用得越多块越大，一个人和几百个人占的地方一样大。只画写得下名字的
 * 那些，剩下的合成一条占比；点一块换到它那一头看，完整名单在弹窗的表里。
 */
export function WhoPanel({
  items,
  metric,
  title,
  scope,
  unit,
  pickHint,
  nameOf,
  onPick,
  onList,
  onOpen,
  onClear,
}: {
  items: BreakdownItem[];
  metric: BoardMetric;
  title: string;
  scope: string[];
  /** 占额度时数字本身已经是百分比，写明是什么的百分比。 */
  unit?: string;
  /** 点一块会发生什么，写在悬停提示里。 */
  pickHint: string;
  nameOf: (item: BreakdownItem) => string;
  onPick: (item: BreakdownItem) => void;
  onList: () => void;
  /** 选中的是一个账号时，去看它每个重置周期用了多少。 */
  onOpen?: () => void;
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLUListElement | null>(null);
  const size = useBoxSize(box, items.length > 0);
  const count = size.width > 0 ? legible(items, size.width * size.height) : 0;
  const drawn = items.slice(0, count).reduce((total, item) => total + item.fraction, 0);
  return (
    <aside className="ub-who">
      <div className="flex min-h-7 items-center gap-2">
        <h4 className="text-sm font-semibold text-sn-label">{title}</h4>
        {items.length > 0 ? <CountBadge className="ml-0">{items.length}</CountBadge> : null}
        {onClear ? (
          <Button size="sm" variant="ghost" onClick={onClear} className="ml-auto">
            <X size={14} aria-hidden="true" />
            {t("usage_board.breakdown.clear")}
          </Button>
        ) : null}
      </div>
      <p className="mb-3 flex flex-wrap gap-x-2 text-xs text-sn-label3" aria-live="polite">
        {scope.map((text) => (
          <span key={text} className="min-w-0 truncate">
            {text}
          </span>
        ))}
        {unit ? <span className="ml-auto">{unit}</span> : null}
      </p>
      {items.length === 0 ? (
        <EmptyState compact scene="chart" title={t("usage_board.breakdown.empty")} />
      ) : (
        <Mosaic
          box={box}
          size={size}
          items={items.slice(0, count)}
          metric={metric}
          label={title}
          pickHint={pickHint}
          nameOf={nameOf}
          onPick={onPick}
        />
      )}
      {items.length > 0 ? (
        <>
          {count > 0 && count < items.length ? (
            <span
              aria-hidden="true"
              className="ub-portion"
              style={{ "--w": drawn } as CSSProperties}
            >
              <span />
            </span>
          ) : null}
          <div className="mt-2 flex min-h-7 items-center justify-between gap-2">
            <span className="min-w-0 truncate text-xs text-sn-label3">
              {count > 0 && count < items.length
                ? t("usage_board.breakdown.drawn", { count, value: formatShare(drawn * 100) })
                : null}
            </span>
            <Button size="sm" variant="ghost" onClick={onList} className="shrink-0">
              {t("usage_board.breakdown.list")}
              <ChevronRight size={14} aria-hidden="true" />
            </Button>
          </div>
        </>
      ) : null}
      {onOpen ? (
        <Button size="sm" variant="secondary" onClick={onOpen} className="mt-2">
          <RotateCcw size={14} aria-hidden="true" />
          {t("usage_board.open_periods")}
        </Button>
      ) : null}
    </aside>
  );
}

function useBoxSize(ref: RefObject<HTMLElement | null>, mounted: boolean) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !mounted) return;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, mounted]);
  return size;
}

function Mosaic({
  box,
  size,
  items,
  metric,
  label,
  pickHint,
  nameOf,
  onPick,
}: {
  box: RefObject<HTMLUListElement | null>;
  size: { width: number; height: number };
  items: BreakdownItem[];
  metric: BoardMetric;
  label: string;
  pickHint: string;
  nameOf: (item: BreakdownItem) => string;
  onPick: (item: BreakdownItem) => void;
}) {
  const { t } = useTranslation();
  const tip = useTip();
  const tiles = treemap(
    items.map((item) => item.fraction),
    size.width,
    size.height,
  );
  const top = items[0]?.fraction ?? 1;

  return (
    <>
      <ul ref={box} className="ub-mosaic" aria-label={label} onPointerLeave={tip.hide}>
        {items.map((item, index) => {
          const at = tiles[index];
          if (!at) return null;
          const name = nameOf(item);
          const value = formatMetric(metric, item.value);
          const facts: TipRow[] = [
            { label: t(`usage_board.metric.${metric}`), value },
            { label: t("usage_board.breakdown.portion"), value: formatShare(item.fraction * 100) },
          ];
          return (
            <li
              key={item.id}
              style={
                {
                  width: at.width,
                  height: at.height,
                  transform: `translate(${at.x}px, ${at.y}px)`,
                  "--t": ((item.fraction / top) ** 0.7).toFixed(3),
                  "--ub-delay": `${index * 16}ms`,
                } as CSSProperties
              }
            >
              <button
                type="button"
                className="ub-tile"
                data-kind={item.kind}
                data-room={at.height < 46 ? "name" : undefined}
                aria-label={`${name}, ${value}`}
                onClick={() => onPick(item)}
                onPointerEnter={(event) =>
                  tip.show(
                    event.currentTarget,
                    <TipFacts
                      title={name}
                      subtitle={item.hint}
                      rows={facts}
                      note={item.kind === "other" ? undefined : pickHint}
                    />,
                  )
                }
              >
                <span className="ub-tile-name">{name}</span>
                <span className="ub-tile-value">{value}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {tip.bubble}
    </>
  );
}
