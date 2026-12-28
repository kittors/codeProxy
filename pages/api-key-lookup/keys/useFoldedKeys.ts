import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "@features/portal-desk";
import { finishFold, playFold, snapshot, type Snapshot } from "./foldTags";
import { KeyDeck } from "./KeyDeck";

const STORE = "code-proxy-portal-keys-folded";

const readFolded = (): boolean => {
  try {
    return localStorage.getItem(STORE) === "1";
  } catch {
    return false;
  }
};

/**
 * Key 牌收成一叠还是铺开。记在这个浏览器里，下次来还是原样；只剩一把时没什么可叠的，照常铺着。
 */
export function useFoldedKeys(ids: readonly string[]) {
  const list = useRef<HTMLUListElement | null>(null);
  const before = useRef<Snapshot | null>(null);
  const [wanted, setWanted] = useState(readFolded);
  const deck = useMemo(() => new KeyDeck(prefersReducedMotion, () => finishFold(list.current)), []);
  const folded = wanted && ids.length > 1;
  // 每次刷新 ids 都是新数组，内容没变就别重新接管。
  const key = ids.join("\n");

  const toggle = useCallback(() => {
    before.current = list.current && !prefersReducedMotion() ? snapshot(list.current) : null;
    const next = !wanted;
    try {
      localStorage.setItem(STORE, next ? "1" : "0");
    } catch {
      // 存不了就只管这一次。
    }
    setWanted(next);
  }, [wanted]);

  useLayoutEffect(() => {
    const node = list.current;
    if (!node) return;
    finishFold(node);
    if (folded) deck.attach(node, key.split("\n"));
    else deck.detach();
    const from = before.current;
    before.current = null;
    if (from) playFold(node, from, folded);
  }, [deck, folded, key]);
  useLayoutEffect(() => () => deck.detach(), [deck]);

  return { list, deck, folded, wanted, toggle };
}
