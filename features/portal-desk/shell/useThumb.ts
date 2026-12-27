import { useLayoutEffect, type RefObject } from "react";

/**
 * 选中块滑到当前那一项下面：量好位置写进 --x / --w（会折行的还有 --y / --h），动画交给 .dk-thumb 的过渡。
 * 第一次量完之前带着 data-fresh，不会从最左边飞过来。
 */
export function useThumb(ref: RefObject<HTMLElement | null>, selected: string, key: unknown) {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const place = () => {
      const current = node.querySelector<HTMLElement>(selected);
      if (!current) return;
      node.style.setProperty("--x", `${current.offsetLeft}px`);
      node.style.setProperty("--w", `${current.offsetWidth}px`);
      node.style.setProperty("--y", `${current.offsetTop}px`);
      node.style.setProperty("--h", `${current.offsetHeight}px`);
    };
    if (!node.style.getPropertyValue("--w")) {
      node.dataset.fresh = "";
      place();
      void node.offsetWidth;
      delete node.dataset.fresh;
    } else place();
    // 换语言、改字号时宽度会变。
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(place);
    observer.observe(node);
    return () => observer.disconnect();
  }, [key, ref, selected]);
}
