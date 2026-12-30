/** 正文里替读者填好的几样。没有 Key、还不知道有哪些模型时，写的是「你的 Key」这样的字。 */
export interface TutorialValues {
  /** 接口地址，以 /v1 结尾。 */
  baseUrl: string;
  /** 站点地址，后面不带路径。 */
  siteUrl: string;
  /** 站点的名字：没有另起名，用域名。 */
  siteName: string;
  key: string;
  model: string;
}

export const TUTORIAL_PLACEHOLDERS = ["base_url", "site_url", "site_name", "key", "model"] as const;
export type TutorialPlaceholder = (typeof TUTORIAL_PLACEHOLDERS)[number];

const PLACEHOLDER = /\{\{\s*(base_url|site_url|site_name|key|model)\s*\}\}/g;

/** 给人看的 Key 只留头尾，截图发出去也不会漏；复制的时候给完整的。 */
export const maskKey = (key: string): string =>
  key.length > 14 ? `${key.slice(0, 7)}…${key.slice(-4)}` : key;

export function fillTutorial(text: string, values: TutorialValues, shown = false): string {
  const filled: Record<TutorialPlaceholder, string> = {
    base_url: values.baseUrl,
    site_url: values.siteUrl,
    site_name: values.siteName,
    key: shown ? maskKey(values.key) : values.key,
    model: values.model,
  };
  return text.replace(PLACEHOLDER, (_, name: TutorialPlaceholder) => filled[name]);
}

/** magpie 认的导入链接：打开就弹出确认框，地址和 Key 都填好了。Codex 走 responses，其余两个给别的 Agent。 */
export function magpieImportLink(values: TutorialValues): string {
  const fields: [string, string][] = [
    ["name", values.siteName],
    ["chat", values.baseUrl],
    ["responses", values.baseUrl],
    ["anthropic", values.siteUrl],
    ["key", values.key],
  ];
  return `magpie://import?${fields.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("&")}`;
}
