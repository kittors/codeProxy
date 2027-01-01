export type ApiKeyLookupTab = "usage" | "logs" | "keys" | "models" | "guide" | "invites" | "billing" | "words" | "privacy";

/**
 * 敏感词在桌面上钉满一屏：它有自己的滚动区，保存栏要一直留在眼前。其余标签随内容流动、整页滚动；
 * 手机上全部随内容流动。
 */
export const isPinnedLookupTab = (tab: ApiKeyLookupTab) => tab === "words";
