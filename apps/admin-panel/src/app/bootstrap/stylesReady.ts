/**
 * 入口样式表生效后兑现。
 *
 * 生产构建里样式表不阻塞渲染（tooling/vite-plugins/bootAssets.ts），加载层才能第一时间画出来；
 * 代价是脚本可能比样式先到。应用要量布局（表格列宽、图表画布），所以挂载前先等它。
 * 开发服务器的样式由脚本注入，没有这个标签，直接放行。下载失败也放行，不能把人关在加载层里。
 */
export function appStylesReady(): Promise<void> {
  const link = document.querySelector<HTMLLinkElement>("link[data-app-stylesheet]");
  // data-failed 由标签自己的 onerror 打上：失败可能早于这段脚本执行，那时已经等不到 error 事件了。
  if (!link || link.media === "all" || link.hasAttribute("data-failed")) return Promise.resolve();
  return new Promise((resolve) => {
    link.addEventListener("load", () => resolve(), { once: true });
    link.addEventListener("error", () => resolve(), { once: true });
  });
}
