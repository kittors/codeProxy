import { createPortal } from "react-dom";
import { loadFallbackLanguages } from "@code-proxy/i18n";

/** DOM element used for both the HTML pre-hydration loader and the React portal target. */
export const APP_LOADER_ID = "app-loader" as const;

function getAppLoader(): HTMLElement | null {
  return document.getElementById(APP_LOADER_ID);
}

export function hasAppLoader(): boolean {
  return getAppLoader() !== null;
}

/** 加载画面露面后至少待这么久再开始淡出，加上 320ms 的淡出共约半秒，快的时候不会一闪而过。 */
const MIN_HOLD_MS = 180;

/** 还要再待多久；首次绘制之前就就绪了（或环境没有这个指标）时不用等。 */
function remainingHoldMs(): number {
  const paint = performance.getEntriesByName?.("first-contentful-paint")[0];
  return paint ? paint.startTime + MIN_HOLD_MS - performance.now() : 0;
}

/** Removes the HTML pre-hydration loader with a fade-out transition.
 *
 * Call this once after React has mounted. If the caller passes `true` for
 * `expectReactLoader`, the HTML loader is NOT removed — instead it is left
 * in the DOM so the React `PageLoader` can portal into it (used during
 * auth restoration to avoid a flicker of an empty screen).
 *
 * When `expectReactLoader=false` (the default), the HTML loader is always
 * dismissed regardless of any other state.
 *
 * Returns `true` if the HTML loader was removed, `false` if it was left
 * in place for the React portal.
 */
export function dismissAppLoader(expectReactLoader = false): boolean {
  const loader = getAppLoader();
  if (!loader) return true;

  if (expectReactLoader) {
    // Leave the HTML element in place; React will portal into it.
    return false;
  }

  // 首屏已经出来了，这时再补回退语言包，不和首屏抢带宽。
  void loadFallbackLanguages();

  if (loader.dataset.dismissing !== undefined) return true;
  loader.dataset.dismissing = "";

  const fadeOut = () => {
    loader.classList.add("fade-out");
    loader.addEventListener("transitionend", () => loader.remove(), { once: true });
    setTimeout(() => loader.remove(), 500);
  };
  const hold = remainingHoldMs();
  if (hold > 0) setTimeout(fadeOut, hold);
  else fadeOut();
  return true;
}

/** Portals a React node into the #app-loader element, replacing its contents.
 * Must be called only after the #app-loader element exists in the DOM.
 */
export function portalIntoAppLoader(node: React.ReactNode): React.ReactPortal | null {
  const loader = getAppLoader();
  if (!loader) return null;
  return createPortal(node, loader);
}
