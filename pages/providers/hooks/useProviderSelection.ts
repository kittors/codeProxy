import { useCallback, useEffect, useMemo, useState } from "react";
import {
  providerSelectionKey,
  type ProviderListItem,
  type SelectedProvider,
} from "../provider-batch";
import type { ProviderImportKind } from "../provider-import-export";

const NO_KEYS: string[] = [];

/** 当前标签页里勾选了哪些卡片。换标签页就清空；条目被删时，对不上的勾选自动去掉。 */
export function useProviderSelection(
  kind: ProviderImportKind | null,
  items: readonly ProviderListItem[],
) {
  // 连同供应商一起记：切换标签页的那一帧，旧勾选不会先套到新列表上再被清掉。
  const [state, setState] = useState<{ kind: ProviderImportKind | null; keys: string[] }>({
    kind,
    keys: NO_KEYS,
  });
  const keys = state.kind === kind ? state.keys : NO_KEYS;
  // 删除之类的操作跑完时，用户可能已经切到别的标签页：那边的勾选不归它清。
  const setKeys = useCallback(
    (update: (prev: string[]) => string[]) =>
      setState((prev) => (prev.kind === kind ? { kind, keys: update(prev.keys) } : prev)),
    [kind],
  );
  useEffect(() => setState({ kind, keys: NO_KEYS }), [kind]);

  const selectableKeys = useMemo(
    () => (kind ? items.map((item, index) => providerSelectionKey(kind, item, index)) : []),
    [items, kind],
  );
  const selectedKeys = useMemo(() => new Set(keys), [keys]);
  const selected = useMemo<SelectedProvider[]>(
    () =>
      items
        .map((item, index) => ({ item, index }))
        .filter(({ index }) => selectedKeys.has(selectableKeys[index] ?? "")),
    [items, selectableKeys, selectedKeys],
  );

  useEffect(() => {
    if (keys.length === 0) return;
    const selectable = new Set(selectableKeys);
    const next = keys.filter((key) => selectable.has(key));
    if (next.length !== keys.length) setKeys(() => next);
  }, [keys, selectableKeys, setKeys]);

  const toggle = useCallback(
    (key: string, checked: boolean) => {
      setKeys((prev) => {
        const next = new Set(prev);
        if (checked) next.add(key);
        else next.delete(key);
        return Array.from(next);
      });
    },
    [setKeys],
  );

  const selectAll = useCallback(
    (checked: boolean) => setKeys(() => (checked ? selectableKeys : NO_KEYS)),
    [selectableKeys, setKeys],
  );
  const clear = useCallback(() => setKeys(() => NO_KEYS), [setKeys]);

  return {
    selected,
    selectedKeys,
    allSelected: selectableKeys.length > 0 && selectableKeys.every((key) => selectedKeys.has(key)),
    toggle,
    selectAll,
    clear,
  };
}
