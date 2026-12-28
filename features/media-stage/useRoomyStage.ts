import { useEffect, useState, type RefObject } from "react";

/** 画布矮于这个高度就不放缩略图：手机上那一排会把图挤得只剩一条。翻页和左右滑还在。 */
const ROOMY_HEIGHT = 300;

export function useRoomyStage(inside: RefObject<HTMLElement | null>): boolean {
  const [roomy, setRoomy] = useState(true);
  useEffect(() => {
    const stage = inside.current?.closest<HTMLElement>(".ms-stage");
    if (!stage || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      if (stage.clientHeight > 0) setRoomy(stage.clientHeight >= ROOMY_HEIGHT);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [inside]);
  return roomy;
}
