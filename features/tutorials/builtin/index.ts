import type { Language } from "../model/language";

/**
 * 面板自带的教程：正文每种语言一份（`编号.语言.md`），图片中文界面一套、英文界面一套，俄文用英文那套。
 * 图是在隔离的容器里跑真的 magpie 和 Codex 拍的，里面的地址和 Key 都是示例。
 *
 * 后端只认 `builtin:` 开头的编号，内容跟着面板一起更新。
 */
export const BUILTIN_TUTORIALS = ["builtin:magpie", "builtin:codex"] as const;
export type BuiltinTutorialId = (typeof BUILTIN_TUTORIALS)[number];

export const isBuiltinTutorial = (id: string): id is BuiltinTutorialId =>
  (BUILTIN_TUTORIALS as readonly string[]).includes(id);

export interface TutorialText {
  title: string;
  summary: string;
  body: string;
}

const PAGES = import.meta.glob<string>("./*.md", { query: "?raw", import: "default" });
const IMAGES = import.meta.glob<string>("./images/*.webp", { query: "?url", import: "default", eager: true });

/** 文件开头是标题和一句简介，横线下面是正文。 */
export function splitBuiltin(source: string): TutorialText {
  const at = source.indexOf("\n---\n");
  const [head, body] = [source.slice(0, at), source.slice(at + 5)];
  const [title, ...rest] = head.trim().split("\n");
  return { title: title.replace(/^#\s*/, ""), summary: rest.join(" ").trim(), body: body.trim() };
}

export async function loadBuiltinTutorial(id: BuiltinTutorialId, language: Language): Promise<TutorialText> {
  return splitBuiltin(await PAGES[`./${id.slice("builtin:".length)}.${language}.md`]());
}

/** `builtin:magpie-import` 这样的图；没有这张就是 null。 */
export const builtinImage = (src: string, language: Language): string | null =>
  IMAGES[`./images/${src.slice("builtin:".length)}.${language === "zh-CN" ? "zh" : "en"}.webp`] ?? null;
