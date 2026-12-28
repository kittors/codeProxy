import { useSyncExternalStore } from "react";
import type { EndUserAPIKey } from "@code-proxy/api-client";
import { paletteTint } from "@features/portal-desk";
import { KeyStrap } from "../components/KeyStrap";
import type { KeyDeck } from "./KeyDeck";

/**
 * 收起时把整摞牌子贯穿在一起的那一个环：所有牌子的孔叠在一处，只穿这一条织带。前后两层分开画，前面
 * 那层在所有牌子上面，后面那层压在最底下。中间的条纹跟着最上面那把 Key 换色。
 */
export function DeckLoop({ deck, keys }: { deck: KeyDeck; keys: readonly EndUserAPIKey[] }) {
  const front = keys[Math.min(useSyncExternalStore(deck.subscribe, deck.front), keys.length - 1)];
  return (
    <li
      className="dk-deck-loop dk-branded"
      role="presentation"
      aria-hidden="true"
      style={front.disabled ? undefined : paletteTint(front.id)}
      data-off={front.disabled ? "" : undefined}
    >
      <KeyStrap />
    </li>
  );
}
