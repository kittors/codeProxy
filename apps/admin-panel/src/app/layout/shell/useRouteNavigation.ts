import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { preloadPageRoute } from "@pages/registry";
import { recoverFromChunkLoadError } from "@pages/chunkLoadRecovery";
import { shouldUseNativeNavigation } from "./navModel";

/** 点了这么久还没换过去才出进度条：换得快的时候，一闪而过的进度条只会让人觉得慢。 */
const PROGRESS_AFTER_MS = 160;
/** 进度条走满再淡出要的时间，和 .rp-done 一致。 */
const PROGRESS_HIDE_MS = 340;

export type RouteProgress = "hidden" | "running" | "done";

/**
 * 侧边栏导航：先加载目标页的代码块，一到手就切路由；代码已经在手时等于立刻切，不垫任何固定等待。
 *
 * - `pendingTo` 让点击的那一项立刻高亮，不必等懒加载和路由更新；
 * - `progress` 是窗口顶端的进度条，只在真要等的时候才出现，新页面换上来以后走满、淡出；
 * - 连续点击以最后一次为准（requestId），旧请求的回调全部作废；
 * - 代码块加载失败时交给 recoverFromChunkLoadError 硬刷新，而不是跳进一个空白的 Suspense；
 * - `pendingTo` 等新 location 真正提交了才清：React Router 7 的 BrowserRouter / HashRouter 用
 *   startTransition 提交 location，比普通 setState 晚一拍。navigate() 之后同步清掉的话，中间会按旧路径
 *   渲染一次，面包屑和侧边栏高亮闪回上一页（11-07 录屏第 188 帧）。
 */
export function useRouteNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const [pendingTo, setPendingTo] = useState("");
  const [progress, setProgress] = useState<RouteProgress>("hidden");
  /** 进度条的下一步：该出现了，或者该收走了。同一时刻只有一个。 */
  const progressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const navigationRequestId = useRef(0);
  /** 已经 navigate()、等新 location 提交的那次导航；0 表示没有。 */
  const awaitingCommit = useRef(0);

  const warmPageRoute = useCallback((to: string) => {
    // Hover warm-up: ignore failures; click path handles chunk recovery.
    void preloadPageRoute(to).catch(() => undefined);
  }, []);

  const startNavigation = useCallback(
    (to: string) => {
      if (to === location.pathname) return;

      const requestId = navigationRequestId.current + 1;
      navigationRequestId.current = requestId;
      clearTimeout(progressTimer.current);
      progressTimer.current = setTimeout(() => setProgress("running"), PROGRESS_AFTER_MS);
      // 上一次还在跑的进度条接着跑；已经在收尾的直接撤掉，等这次真要等再出。
      setProgress((current) => (current === "running" ? current : "hidden"));
      setPendingTo(to);

      const commit = () => {
        awaitingCommit.current = requestId;
        navigate(to, { viewTransition: true });
      };
      // Do not swallow chunk-load failures: stale post-deploy assets must hard-reload
      // instead of navigating into an empty Suspense tree.
      void preloadPageRoute(to)
        .then(() => {
          if (navigationRequestId.current === requestId) commit();
        })
        .catch((error: unknown) => {
          if (navigationRequestId.current !== requestId) return;
          if (recoverFromChunkLoadError(error)) {
            clearTimeout(progressTimer.current);
            setProgress("hidden");
            setPendingTo("");
            return;
          }
          // Non-chunk failure: fall back to navigation so Suspense can surface
          // the error boundary on render rather than stranding the progress bar.
          commit();
        });
    },
    [location.pathname, navigate],
  );

  // 新 location 提交后（这一帧已经按新路径渲染）再清 pendingTo、收进度条。等待期间又点了别的页，
  // 那次导航还在进行，pendingTo 留给它。
  useEffect(() => {
    const requestId = awaitingCommit.current;
    if (!requestId) return;
    awaitingCommit.current = 0;
    if (navigationRequestId.current !== requestId) return;
    clearTimeout(progressTimer.current);
    setPendingTo("");
    setProgress((current) => (current === "running" ? "done" : "hidden"));
    progressTimer.current = setTimeout(() => setProgress("hidden"), PROGRESS_HIDE_MS);
  }, [location.key]);

  /** 链接点击：修饰键/中键交给浏览器；`afterSelect` 用来立刻收起手机抽屉或浮层。 */
  const handleNavClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, to: string, afterSelect?: () => void) => {
      if (shouldUseNativeNavigation(event)) return;
      afterSelect?.();
      if (to === location.pathname) return;
      event.preventDefault();
      startNavigation(to);
    },
    [location.pathname, startNavigation],
  );

  useEffect(
    () => () => {
      navigationRequestId.current += 1;
      clearTimeout(progressTimer.current);
    },
    [],
  );

  return { pendingTo, progress, startNavigation, handleNavClick, warmPageRoute };
}

export type RouteNavigation = ReturnType<typeof useRouteNavigation>;
