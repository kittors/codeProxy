import { useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { EndUserAPIKey } from "@code-proxy/api-client";
import { ChevronLeft, ChevronRight } from "@code-proxy/ui/icons";
import { paletteTint } from "@features/portal-desk";
import type { KeyDeck } from "./KeyDeck";

/** 最多画这么多根。Key 再多就一根代表几把，手指划过去照样一把一把翻。 */
const MOST = 48;

/**
 * 一叠牌子的侧边：每把 Key 一根，颜色和它的挂头一样。指着看名字，按住划过去就跟着翻，
 * 点哪根翻到哪把。
 */
export function DeckRail({ deck, keys }: { deck: KeyDeck; keys: readonly EndUserAPIKey[] }) {
  const { t } = useTranslation();
  const front = useSyncExternalStore(deck.subscribe, deck.front);
  const [seek, setSeek] = useState<{ index: number; held: boolean } | null>(null);
  const count = keys.length;
  const ticks = Math.min(MOST, count);
  const keyOf = (tick: number) =>
    ticks === count ? tick : Math.round((tick * (count - 1)) / (ticks - 1));
  const tickOf = (index: number) =>
    ticks === count ? index : Math.round((index * (ticks - 1)) / (count - 1));
  const nameOf = (index: number) => keys[index]?.name || t("api_keys_page.unnamed");
  const current = tickOf(Math.min(front, count - 1));
  const looking = seek === null ? null : tickOf(seek.index);

  const indexAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const part = (event.clientX - box.left) / Math.max(1, box.width);
    return Math.max(0, Math.min(count - 1, Math.floor(part * count)));
  };
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[
      event.key
    ];
    if (by !== undefined) deck.step(by);
    else if (event.key === "Home") deck.goTo(0);
    else if (event.key === "End") deck.goTo(count - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div className="dk-rail" role="group" aria-label={t("portal_desk.keys.flip")}>
      <button
        type="button"
        className="dk-icon-btn"
        aria-label={t("portal_desk.keys.prev")}
        title={t("portal_desk.keys.prev")}
        onClick={() => deck.step(-1)}
      >
        <ChevronLeft size={16} />
      </button>
      <div
        className="dk-rail-track"
        role="slider"
        tabIndex={0}
        aria-label={t("portal_desk.keys.flip")}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={front + 1}
        aria-valuetext={nameOf(front)}
        data-held={seek?.held ? "" : undefined}
        onKeyDown={onKey}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          const index = indexAt(event);
          setSeek({ index, held: true });
          // 手指也可能是要滚页面，松手或横着划了才翻；鼠标按下就翻。
          if (event.pointerType === "mouse") deck.goTo(index);
        }}
        onPointerMove={(event) => {
          const index = indexAt(event);
          const held = seek?.held === true;
          if (!held && event.pointerType !== "mouse") return;
          if (held && index !== seek?.index) deck.goTo(index);
          if (index !== seek?.index) setSeek({ index, held });
        }}
        onPointerUp={(event) => {
          deck.goTo(indexAt(event));
          setSeek(event.pointerType === "mouse" ? { index: indexAt(event), held: false } : null);
        }}
        onPointerCancel={() => setSeek(null)}
        onPointerLeave={() => setSeek((value) => (value?.held ? value : null))}
      >
        {Array.from({ length: ticks }, (_, tick) => {
          const row = keys[keyOf(tick)];
          const near = looking === null ? undefined : Math.abs(tick - looking);
          return (
            <i
              key={row.id}
              className="dk-branded"
              style={row.disabled ? undefined : paletteTint(row.id)}
              data-off={row.disabled ? "" : undefined}
              data-current={tick === current ? "" : undefined}
              data-near={near !== undefined && near < 3 ? near : undefined}
            />
          );
        })}
        {seek ? (
          <span
            className="dk-rail-tip dk-branded"
            aria-hidden="true"
            data-off={keys[seek.index]?.disabled ? "" : undefined}
            style={{
              ...(keys[seek.index]?.disabled ? undefined : paletteTint(keys[seek.index]?.id ?? "")),
              left: `${((seek.index + 0.5) / count) * 100}%`,
            }}
          >
            <span>{nameOf(seek.index)}</span>
          </span>
        ) : null}
      </div>
      <button
        type="button"
        className="dk-icon-btn"
        aria-label={t("portal_desk.keys.next")}
        title={t("portal_desk.keys.next")}
        onClick={() => deck.step(1)}
      >
        <ChevronRight size={16} />
      </button>
      <p className="dk-rail-count" aria-hidden="true">
        {Math.min(front, count - 1) + 1} / {count}
      </p>
    </div>
  );
}
