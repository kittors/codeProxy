import type { PortalAudience, TutorialLibrary, TutorialSelection } from "@code-proxy/api-client";
import {
  BUILTIN_TUTORIALS,
  isBuiltinTutorial,
  loadBuiltinTutorial,
  type Language,
  type TutorialText,
} from "@features/tutorials";

export const AUDIENCES: readonly PortalAudience[] = ["account", "key"];

/** 列表里的一篇：自带的和自己写的放在一起，自己写的才有版本。 */
export interface TutorialEntry extends TutorialText {
  id: string;
  builtin: boolean;
  version: number;
  updatedAt?: string;
  updatedBy?: string;
}

export async function readEntries(library: TutorialLibrary, language: Language): Promise<TutorialEntry[]> {
  const builtin = await Promise.all(
    BUILTIN_TUTORIALS.map(async (id) => ({
      id,
      builtin: true,
      version: 0,
      ...(await loadBuiltinTutorial(id, language)),
    })),
  );
  const own = library.items.map((item) => ({
    id: item.id,
    builtin: false,
    version: item.version,
    title: item.title,
    summary: item.summary,
    body: item.body,
    updatedAt: item.updated_at,
    updatedBy: item.updated_by,
  }));
  return [...builtin, ...own];
}

/** 两个页面各有各的顺序，列表只有一个：先照门户的，再接 Key 查询页独有的，没选用的排在后面。 */
export function orderOf(entries: readonly { id: string }[], selection: TutorialSelection): string[] {
  const known = new Set(entries.map((entry) => entry.id));
  return [...new Set([...selection.account, ...selection.key, ...known])].filter((id) => known.has(id));
}

/** 按列表的顺序写回去。这个面板不认识的自带教程（后端更新）留在原处，不会因为一次保存就丢掉。 */
export function selectionFor(order: readonly string[], chosen: ReadonlySet<string>, before: readonly string[]): string[] {
  const unknown = before.filter((id) => !order.includes(id) && id.startsWith("builtin:") && !isBuiltinTutorial(id));
  return [...order.filter((id) => chosen.has(id)), ...unknown];
}
