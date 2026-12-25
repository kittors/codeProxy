/**
 * 整页加载画面下面那句话。首屏 HTML 在语言包到达之前就要显示它，所以不放在 locales 里：
 * bootAssets 插件把这张表写进 HTML 的首屏脚本，PageLoader 用同一张表。
 */
export const LOADER_TEXT = {
  "zh-CN": "正在接通…",
  en: "Connecting…",
  ru: "Подключаемся…",
} as const;

/** 入口脚本反复下载不完整时换上的可点文字，由 bootAssets 插件写进 HTML。 */
export const LOADER_RETRY_TEXT = {
  "zh-CN": "页面没加载完，点这里重试",
  en: "Loading didn't finish. Tap to retry",
  ru: "Страница не загрузилась. Нажмите, чтобы повторить",
} as const;

export function loaderText(language: string): string {
  return LOADER_TEXT[language as keyof typeof LOADER_TEXT] ?? LOADER_TEXT.en;
}
