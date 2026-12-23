import { useCallback, useEffect, useState } from "react";
import type { GridDensity, GridLines } from "./types";

/**
 * 每张表的视图偏好（列宽、列顺序、隐藏列、密度、线型）存在 localStorage 的同一个键里。
 *
 * 列宽与列顺序由 DataGrid 自己读写，隐藏列、密度和线型由页面通过 useGridPreferences 读写——两边各管各的字段，
 * 所以每次写入都是「读最新值 → 只改自己的字段 → 写回」，不会拿着一份旧快照把对方的改动盖掉。
 * 写完派发 cp-grid-prefs 事件，另一方据此重新读取（例如页面上「恢复默认视图」同时清掉列宽）。
 *
 * 列宽存的是设计像素（16px 根字号下的值），换平台、换界面缩放后比例不变。
 */

export interface GridPreferences {
  widths?: Record<string, number>;
  hidden?: string[];
  density?: GridDensity;
  lines?: GridLines;
  /** 用户拖过的列顺序（列 id），没拖过就没有这一项。 */
  order?: string[];
}

const STORAGE_PREFIX = "cp-grid:";
const STORAGE_VERSION = "v1";
export const GRID_PREFS_EVENT = "cp-grid-prefs";

const storageKey = (id: string) => `${STORAGE_PREFIX}${id}:${STORAGE_VERSION}`;

const DENSITIES: readonly GridDensity[] = ["compact", "default", "comfortable"];
const LINES: readonly GridLines[] = ["row", "grid"];

function sanitize(raw: unknown): GridPreferences {
  if (!raw || typeof raw !== "object") return {};
  const value = raw as Record<string, unknown>;
  const prefs: GridPreferences = {};
  if (value.widths && typeof value.widths === "object") {
    const widths: Record<string, number> = {};
    for (const [key, width] of Object.entries(value.widths as Record<string, unknown>)) {
      if (typeof width === "number" && Number.isFinite(width) && width > 0) widths[key] = width;
    }
    prefs.widths = widths;
  }
  if (Array.isArray(value.hidden)) {
    prefs.hidden = value.hidden.filter((item): item is string => typeof item === "string");
  }
  if (Array.isArray(value.order)) {
    prefs.order = value.order.filter((item): item is string => typeof item === "string");
  }
  if (typeof value.density === "string" && DENSITIES.includes(value.density as GridDensity)) {
    prefs.density = value.density as GridDensity;
  }
  if (typeof value.lines === "string" && LINES.includes(value.lines as GridLines)) {
    prefs.lines = value.lines as GridLines;
  }
  return prefs;
}

/** 旧 DataTable 存列宽、列顺序的键（按 tableId；DataGrid 的 id 沿用了同一个值）。 */
const LEGACY_WIDTHS_PREFIX = "codeProxy.dataTable.columnWidths.v3.";
const LEGACY_ORDER_PREFIX = "codeProxy.dataTable.columnOrder.v1.";

/**
 * 第一次打开迁移后的表：把旧表格存下的列宽、列顺序搬过来，用户拖过的宽度不会因为换组件就丢了。
 * 旧列宽是当时根字号下的实际像素，这里换成设计像素；列 id 改了名的旧值留着也不生效（按 id 取）。
 * 搬完写进新键并删掉旧键，只搬一次。
 */
function migrateLegacyPreferences(id: string): GridPreferences {
  const storage = window.localStorage;
  const widthsKey = `${LEGACY_WIDTHS_PREFIX}${id}`;
  const orderKey = `${LEGACY_ORDER_PREFIX}${id}`;
  const rawWidths = storage.getItem(widthsKey);
  const rawOrder = storage.getItem(orderKey);
  if (rawWidths === null && rawOrder === null) return {};
  const fontSize = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  const scale = Number.isFinite(fontSize) && fontSize > 0 ? fontSize / 16 : 1;
  const prefs: GridPreferences = {};
  try {
    const widths = rawWidths ? (JSON.parse(rawWidths) as Record<string, unknown>) : {};
    const designWidths: Record<string, number> = {};
    for (const [columnId, value] of Object.entries(widths ?? {})) {
      if (typeof value === "number" && Number.isFinite(value) && value > 0) {
        designWidths[columnId] = Math.round(value / scale);
      }
    }
    if (Object.keys(designWidths).length > 0) prefs.widths = designWidths;
    const order = rawOrder ? (JSON.parse(rawOrder) as unknown) : null;
    if (Array.isArray(order)) {
      const ids = order.filter((item): item is string => typeof item === "string");
      if (ids.length > 0) prefs.order = ids;
    }
  } catch {
    // 旧值读不出来就当没有。
  }
  storage.setItem(storageKey(id), JSON.stringify(prefs));
  storage.removeItem(widthsKey);
  storage.removeItem(orderKey);
  return prefs;
}

export function readGridPreferences(id: string | undefined): GridPreferences {
  if (!id || typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey(id));
    return raw ? sanitize(JSON.parse(raw)) : sanitize(migrateLegacyPreferences(id));
  } catch {
    return {};
  }
}

export function writeGridPreferences(id: string | undefined, patch: GridPreferences | null): void {
  if (!id || typeof window === "undefined") return;
  try {
    if (patch === null) {
      window.localStorage.removeItem(storageKey(id));
    } else {
      const next = { ...readGridPreferences(id), ...patch };
      window.localStorage.setItem(storageKey(id), JSON.stringify(next));
    }
  } catch {
    // 隐私模式或配额满：偏好只在本次会话内生效，不影响表格本身。
  }
  window.dispatchEvent(new CustomEvent(GRID_PREFS_EVENT, { detail: { id } }));
}

/** 订阅某张表的偏好变化（含同页其它组件的写入）。 */
export function useGridPreferenceEvents(id: string | undefined, onChange: () => void): void {
  useEffect(() => {
    if (!id) return undefined;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (detail?.id === id) onChange();
    };
    window.addEventListener(GRID_PREFS_EVENT, handler);
    return () => window.removeEventListener(GRID_PREFS_EVENT, handler);
  }, [id, onChange]);
}

/** 读取并订阅单张表的线型偏好；若调用方显式传入受控值，以受控值为准。 */
export function useGridLines(id: string | undefined, controlled?: GridLines): GridLines {
  const [stored, setStored] = useState<GridLines>(() => readGridPreferences(id).lines ?? "row");
  const reload = useCallback(() => setStored(readGridPreferences(id).lines ?? "row"), [id]);
  useGridPreferenceEvents(id, reload);
  return controlled ?? stored;
}

export interface UseGridPreferencesResult {
  density: GridDensity;
  setDensity: (density: GridDensity) => void;
  lines: GridLines;
  setLines: (lines: GridLines) => void;
  hiddenColumnIds: ReadonlySet<string>;
  setHiddenColumnIds: (ids: ReadonlySet<string>) => void;
  /** 用户是否显式保存过列显隐（localStorage 中存在 hidden 字段）。 */
  hasStoredHidden?: boolean;
  /** 清掉这张表的全部偏好（列宽、列顺序、隐藏列、密度、线型）。 */
  resetView: () => void;
}

/** 页面侧读写密度、线型与隐藏列；defaults 只在用户从没改过时生效。 */
export function useGridPreferences(
  id: string | undefined,
  defaults: { density?: GridDensity; lines?: GridLines; hidden?: readonly string[] } = {},
): UseGridPreferencesResult {
  const defaultDensity = defaults.density ?? "default";
  const defaultLines = defaults.lines ?? "row";
  const defaultHiddenKey = (defaults.hidden ?? []).join("\u0000");
  const readState = useCallback(() => {
    const prefs = readGridPreferences(id);
    return {
      density: prefs.density ?? defaultDensity,
      lines: prefs.lines ?? defaultLines,
      hidden: new Set(prefs.hidden ?? (defaultHiddenKey ? defaultHiddenKey.split("\u0000") : [])),
      hasStoredHidden: prefs.hidden !== undefined,
    };
  }, [defaultDensity, defaultHiddenKey, defaultLines, id]);

  const [state, setState] = useState(readState);
  const reload = useCallback(() => setState(readState()), [readState]);
  useGridPreferenceEvents(id, reload);

  const setDensity = useCallback(
    (density: GridDensity) => {
      setState((prev) => ({ ...prev, density }));
      writeGridPreferences(id, { density });
    },
    [id],
  );
  const setLines = useCallback(
    (lines: GridLines) => {
      setState((prev) => ({ ...prev, lines }));
      writeGridPreferences(id, { lines });
    },
    [id],
  );
  const setHiddenColumnIds = useCallback(
    (ids: ReadonlySet<string>) => {
      setState((prev) => ({ ...prev, hidden: new Set(ids), hasStoredHidden: true }));
      writeGridPreferences(id, { hidden: [...ids] });
    },
    [id],
  );
  const resetView = useCallback(() => {
    writeGridPreferences(id, null);
    setState({
      density: defaultDensity,
      lines: defaultLines,
      hidden: new Set(defaultHiddenKey ? defaultHiddenKey.split("\u0000") : []),
      hasStoredHidden: false,
    });
  }, [defaultDensity, defaultHiddenKey, defaultLines, id]);

  return {
    density: state.density,
    setDensity,
    lines: state.lines,
    setLines,
    hiddenColumnIds: state.hidden,
    setHiddenColumnIds,
    hasStoredHidden: state.hasStoredHidden,
    resetView,
  };
}
