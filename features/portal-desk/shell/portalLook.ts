import { useSyncExternalStore } from "react";
import {
  DEFAULT_PORTAL_APPEARANCE,
  readPortalAppearance,
  type PortalAppearance,
} from "@code-proxy/api-client";

const STORE = "code-proxy-portal-look";

/**
 * 管理员在「门户设置 → 外观」里定的样子。用量汇总每分钟静默读一次，里面带着它，所以管理员改了以后
 * 开着的页面自己就会换。记在浏览器里：下次打开先按上次的样子画，不先闪一下默认的。
 */
let look: PortalAppearance | null | undefined;
const listeners = new Set<() => void>();

const read = (): PortalAppearance | null => {
  if (look === undefined) {
    try {
      look = readPortalAppearance(JSON.parse(localStorage.getItem(STORE) ?? "null"));
    } catch {
      look = null;
    }
  }
  return look;
};

/** 后端答了就换上；没带（旧后端、没读到）就保持现在的样子。 */
export function rememberPortalLook(next: unknown) {
  const parsed = readPortalAppearance(next);
  if (!parsed || JSON.stringify(parsed) === JSON.stringify(read())) return;
  look = parsed;
  try {
    localStorage.setItem(STORE, JSON.stringify(parsed));
  } catch {
    // 存不了就只管这一次。
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

/** null 是后端从没说过（旧后端）：什么都不改，照原来的样子画。 */
export const useStoredPortalLook = () => useSyncExternalStore(subscribe, read, () => null);

export const usePortalLook = (): PortalAppearance =>
  useStoredPortalLook() ?? DEFAULT_PORTAL_APPEARANCE;

/** 只给测试用：忘掉记着的样子。 */
export function forgetPortalLook() {
  look = undefined;
  listeners.forEach((notify) => notify());
}
