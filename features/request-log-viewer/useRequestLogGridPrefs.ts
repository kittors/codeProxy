import {
  EXPAND_COLUMN_WIDTH,
  minFitWidth,
  readRootScale,
  useGridPreferences,
  type DataGridColumn,
  type UseGridPreferencesResult,
} from "@code-proxy/ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RequestLogsRow } from "./requestLogsRow";

const THROUGHPUT_COLUMN_ID = "throughput";

export const requestLogKeepThroughputKey = (id: string) => `cp-grid:${id}:keep-throughput`;

function readKeepThroughput(id: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(requestLogKeepThroughputKey(id)) === "1";
  } catch {
    return false;
  }
}

function writeKeepThroughput(id: string, keep: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (keep) window.localStorage.setItem(requestLogKeepThroughputKey(id), "1");
    else window.localStorage.removeItem(requestLogKeepThroughputKey(id));
  } catch {
    // 隐私模式或配额满：只在当前会话内存 state 内生效。
  }
}

/**
 * 请求日志表格列显隐与视图偏好（页面独占入口，不直接暴露原始 useGridPreferences）。
 *
 * - 当容器宽度不足以放下当前已开启列（且始终计入吞吐列以免来回抖动）的最小宽之和，
 *   且用户没有显式表达「保留显示吞吐」时，临时自动收起吞吐列，不写入 cp-grid:* 的 hidden。
 * - 单独判断吞吐这一列的用户意图，使用独立键 cp-grid:<id>:keep-throughput，不改变 cp-grid:* JSON 结构：
 *   - 吞吐从隐藏改为显示：写入标记，刷新与窄屏下都保持显示；
 *   - 吞吐从显示改为隐藏：清除标记，照常持久化隐藏；
 *   - 改动的是别的列且吞吐处于自动收起态：落盘前剥离吞吐，避免把临时收起固化到宽屏。
 * - resetView 同时清除标记与全部表格偏好。
 */
export function useRequestLogGridPrefs(
  id: string,
  columns: readonly DataGridColumn<RequestLogsRow>[],
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tight, setTight] = useState(false);
  const [keep, setKeep] = useState(() => readKeepThroughput(id));

  useEffect(() => {
    setKeep(readKeepThroughput(id));
  }, [id]);

  const defaultHidden = useMemo(
    () => columns.filter((column) => column.defaultHidden).map((column) => column.id),
    [columns],
  );
  const stored = useGridPreferences(id, { hidden: defaultHidden });
  const raw = stored.hiddenColumnIds;

  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return undefined;
    // 吞吐始终计入，判断不受「是否已自动收起」影响，不会来回跳。
    const counted = columns.filter(
      (column) => column.id === THROUGHPUT_COLUMN_ID || !raw.has(column.id),
    );
    const sync = () => {
      const width = (node.querySelector<HTMLElement>(".sn-tbl-sc") ?? node).clientWidth;
      if (width > 0) {
        setTight(width < minFitWidth(counted, readRootScale(), EXPAND_COLUMN_WIDTH));
      }
    };
    sync();
    window.addEventListener("resize", sync);
    if (typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", sync);
    }
    const ro = new ResizeObserver(sync);
    ro.observe(node);
    return () => {
      window.removeEventListener("resize", sync);
      ro.disconnect();
    };
  }, [columns, raw]);

  const autoHidden = tight && !keep && !raw.has(THROUGHPUT_COLUMN_ID);
  const hiddenColumnIds = useMemo<ReadonlySet<string>>(() => {
    if (!autoHidden) return raw;
    const next = new Set(raw);
    next.add(THROUGHPUT_COLUMN_ID);
    return next;
  }, [autoHidden, raw]);

  const saveKeep = useCallback(
    (nextKeep: boolean) => {
      setKeep(nextKeep);
      writeKeepThroughput(id, nextKeep);
    },
    [id],
  );

  const setHiddenColumnIds = useCallback(
    (ids: ReadonlySet<string>) => {
      const next = new Set(ids);
      const hide = next.has(THROUGHPUT_COLUMN_ID);
      if (hide !== hiddenColumnIds.has(THROUGHPUT_COLUMN_ID)) {
        saveKeep(!hide);
      } else if (autoHidden) {
        next.delete(THROUGHPUT_COLUMN_ID);
      }
      stored.setHiddenColumnIds(next);
    },
    [autoHidden, hiddenColumnIds, saveKeep, stored],
  );

  const resetView = useCallback(() => {
    saveKeep(false);
    stored.resetView();
  }, [saveKeep, stored]);

  const prefs = useMemo<UseGridPreferencesResult>(
    () => ({
      density: stored.density,
      setDensity: stored.setDensity,
      lines: stored.lines,
      setLines: stored.setLines,
      hiddenColumnIds,
      setHiddenColumnIds,
      resetView,
    }),
    [
      hiddenColumnIds,
      resetView,
      setHiddenColumnIds,
      stored.density,
      stored.lines,
      stored.setDensity,
      stored.setLines,
    ],
  );

  return { containerRef, prefs };
}
