export type Language = "zh-CN" | "en" | "ru";

/** 面板的语言换成教程有的那几种，认不出的看英文。 */
export const languageOf = (code: string | undefined): Language =>
  code?.startsWith("zh") ? "zh-CN" : code?.startsWith("ru") ? "ru" : "en";
