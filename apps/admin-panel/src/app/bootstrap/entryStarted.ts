/**
 * 告诉首屏的重试脚本（tooling/vite-plugins/bootAssets.ts 的 entryRetryScript）：应用已经跑起来了，
 * 之后分包下载失败由 chunkLoadRecovery 和错误边界处理。键名要和那边的 ENTRY_RETRY_KEY 一致，
 * 由 bootAssets.test.ts 对照；不从那边引入，免得把构建工具的代码打进应用。
 */
export function markEntryStarted(): void {
  document.getElementById("root")?.setAttribute("data-started", "");
  try {
    sessionStorage.removeItem("code-proxy-entry-retry");
  } catch {
    // 隐私模式下没有 sessionStorage，也就没有记过次数。
  }
}
