import { getActiveCacheTenantId } from "./activeTenant";

/**
 * 页面数据的「上次快照」：再次打开看过的页面时先把上次的数据画出来，同时照常发请求，回来后原地更新。
 *
 * 切页会把页面卸载，页面里的 state 跟着没了，于是每次回来都从骨架屏等起。到服务器的线路慢的时候，
 * 服务器 20 毫秒就算完的接口，浏览器要等 0.3～1 秒，偶尔接近 10 秒（12-25 实测），骨架屏就挂多久。
 *
 * - 只放在内存里：请求日志、门户用户这类数据不落盘，刷新网页或关掉标签页就没了。
 * - 登录、退出、切租户都会整体清空（AuthProvider 的 syncActiveDataCacheTenant），换账号、换租户
 *   看不到上一个的数据；键里另外带上当前的「服务器 + 账号 + 租户」兜底。
 * - 只负责第一眼：调用方拿到快照后仍要保持 loading 直到新数据回来，会整份回写的编辑器在此之前不能放开。
 */
export type PageSnapshot<T> = { data: T; savedAt: number };

/** 太旧的数据宁可不显示：隔了半小时再打开，数字多半已经对不上。 */
export const PAGE_SNAPSHOT_MAX_AGE_MS = 30 * 60_000;
/** 一份日志快照约 60 KB；按最近写入保留，避免长时间不关的标签页越攒越多。 */
const MAX_SNAPSHOTS = 24;

const snapshots = new Map<string, PageSnapshot<unknown>>();
let epoch = 0;

const snapshotKey = (page: string): string => `${getActiveCacheTenantId()}\u001f${page}`;

export function readPageSnapshot<T>(
  page: string,
  maxAgeMs = PAGE_SNAPSHOT_MAX_AGE_MS,
): PageSnapshot<T> | null {
  const entry = snapshots.get(snapshotKey(page));
  if (!entry || Date.now() - entry.savedAt > maxAgeMs) return null;
  return entry as PageSnapshot<T>;
}

/**
 * 发请求之前调用，返回「存快照」的函数，数据回来后再调它。
 *
 * 不提供「直接写」的接口：切租户时请求头先换、页面后换，这中间发出的请求拿回来的是新租户的数据，
 * 而页面还是旧租户的。清空之后，清空之前发出的请求一律不许再写进来。
 */
export function preparePageSnapshot<T>(page: string): (data: T) => void {
  const key = snapshotKey(page);
  const startedIn = epoch;
  return (data) => {
    if (startedIn !== epoch) return;
    snapshots.delete(key);
    snapshots.set(key, { data, savedAt: Date.now() });
    if (snapshots.size > MAX_SNAPSHOTS) {
      const oldest = snapshots.keys().next().value;
      if (oldest !== undefined) snapshots.delete(oldest);
    }
  };
}

export function clearPageSnapshots(): void {
  epoch += 1;
  snapshots.clear();
}
