import { useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { SegSwitch, vendorTint, VendorMark } from "@features/portal-desk";
import { CopyLine } from "./CopyLine";
import { resolveApiBaseUrl } from "../apiBaseUrl";

type Line = [text: string, changed?: true];
type SnippetId = "python" | "node" | "curl";

const SNIPPET_LABEL: Record<SnippetId, string> = { python: "Python", node: "Node.js", curl: "cURL" };

const buildSnippets = (base: string, key: string): Record<SnippetId, Line[]> => ({
  python: [
    ["from openai import OpenAI"],
    [""],
    ["client = OpenAI("],
    [`    base_url="${base}",`, true],
    [`    api_key="${key}",`, true],
    [")"],
    [""],
    ["reply = client.chat.completions.create("],
    ['    model="claude-sonnet-5-6",'],
    ['    messages=[{"role": "user", "content": "Hello"}],'],
    [")"],
  ],
  node: [
    ['import OpenAI from "openai";'],
    [""],
    ["const client = new OpenAI({"],
    [`  baseURL: "${base}",`, true],
    [`  apiKey: "${key}",`, true],
    ["});"],
    [""],
    ["const reply = await client.chat.completions.create({"],
    ['  model: "claude-sonnet-5-6",'],
    ['  messages: [{ role: "user", content: "Hello" }],'],
    ["});"],
  ],
  curl: [
    [`curl ${base}/chat/completions \\`, true],
    [`  -H "Authorization: Bearer ${key}" \\`, true],
    ['  -H "Content-Type: application/json" \\'],
    ["  -d '{"],
    ['    "model": "claude-sonnet-5-6",'],
    ['    "messages": [{"role": "user", "content": "Hello"}]'],
    ["  }'"],
  ],
});

/** 图标都在 packages/assets 里有对应资源；具体能用哪些模型以登录后的「可用模型」为准。 */
const VENDORS = [
  { id: "claude", label: "Claude" },
  { id: "openai", label: "GPT" },
  { id: "gemini", label: "Gemini" },
  { id: "grok", label: "Grok" },
  { id: "deepseek", label: "DeepSeek" },
  { id: "qwen", label: "Qwen" },
  { id: "kimi", label: "Kimi" },
  { id: "glm", label: "GLM" },
  { id: "minimax", label: "MiniMax" },
] as const;

/** 引号里的字亮一档，其余照原样：够分出值和语法，不为三段示例带一个高亮库。 */
const tint = (text: string) =>
  text.split(/("[^"]*")/).map((part, index) => (index % 2 === 1 ? <i key={index}>{part}</i> : part));

/** 怎么接上：给人看的重点只有两行，其余代码淡下去，要改的两行亮起来。 */
export function QuickStart() {
  const { t } = useTranslation();
  const [active, setActive] = useState<SnippetId>("python");
  const base = resolveApiBaseUrl();
  const lines = useMemo(() => buildSnippets(base, t("portal_desk.start.your_key"))[active], [active, base, t]);

  return (
    <section className="dk-start" data-testid="portal-quick-start">
      <div className="dk-start-copy">
        <p role="heading" aria-level={2}>
          {t("portal_desk.start.title")}
        </p>
        <p>{t("portal_desk.start.lead")}</p>
        <CopyLine label={t("portal_desk.start.address")} value={base} />
        <ul className="dk-start-vendors" aria-label={t("portal_desk.start.vendors")}>
          {VENDORS.map((vendor) => (
            <li key={vendor.id} className="dk-branded" style={vendorTint(vendor.id)}>
              <span className="dk-tile">
                <VendorMark id={vendor.id} size={16} />
              </span>
              {vendor.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="dk-start-code">
        <SegSwitch
          label={t("portal_desk.start.language")}
          value={active}
          onChange={setActive}
          options={(Object.keys(SNIPPET_LABEL) as SnippetId[]).map((id) => ({ value: id, label: SNIPPET_LABEL[id] }))}
        />
        <pre tabIndex={0} aria-label={SNIPPET_LABEL[active]}>
          <code key={active}>
            {lines.map(([text, changed], index) => (
              <span key={index} data-changed={changed ? "" : undefined} style={{ "--in": `${text.search(/\S|$/)}ch` } as CSSProperties}>
                {text ? tint(text) : "\u200b"}
              </span>
            ))}
          </code>
        </pre>
      </div>
    </section>
  );
}
