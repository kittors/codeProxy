export type ApiKeyLookupTab = "usage" | "logs" | "keys" | "models" | "billing" | "words" | "privacy";

/**
 * 敏感词和隐私脱敏在桌面上钉满一屏：它们有自己的滚动区，保存栏、子标签栏靠 sticky 留在眼前，
 * 整页滚动时就跟着滚走了。其余标签随内容流动、整页滚动；手机上全部随内容流动。
 */
export const isPinnedLookupTab = (tab: ApiKeyLookupTab) => tab === "words" || tab === "privacy";
