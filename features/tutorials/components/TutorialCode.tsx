import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { copyTextToClipboard, highlightSnippet, TOKEN_CLASS, type SnippetLanguage } from "@code-proxy/ui";
import { Check, Copy } from "@code-proxy/ui/icons";
import { fillTutorial, type TutorialValues } from "../model/fill";

/** 上色只分得出这几种写法；配置文件和 PowerShell 按 shell 上色，注释、字符串、选项都对得上。 */
const LANGUAGE: Record<string, SnippetLanguage> = {
  python: "python",
  py: "python",
  js: "javascript",
  javascript: "javascript",
  ts: "javascript",
  json: "javascript",
};

const NAMES: Record<string, string> = {
  bash: "Terminal",
  sh: "Terminal",
  shell: "Terminal",
  zsh: "Terminal",
  powershell: "PowerShell",
  toml: "TOML",
  json: "JSON",
  python: "Python",
  javascript: "JavaScript",
};

/** 一段命令或配置。屏幕上的 Key 只露头尾，复制到的是完整的、可以直接用的。 */
export function TutorialCode({
  lang,
  title,
  code,
  values,
}: {
  lang: string;
  title: string;
  code: string;
  values: TutorialValues;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const lines = useMemo(
    () => highlightSnippet(fillTutorial(code, values, true), LANGUAGE[lang] ?? "shell"),
    [code, lang, values],
  );
  return (
    <div className="tu-code">
      <div className="tu-code-head">
        <span>{title || NAMES[lang] || lang}</span>
        <button
          type="button"
          data-done={copied ? "" : undefined}
          onClick={() => {
            void copyTextToClipboard(fillTutorial(code, values)).then((ok) => {
              if (!ok) return;
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            });
          }}
        >
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span aria-live="polite">{t(copied ? "tutorials.copied" : "tutorials.copy")}</span>
        </button>
      </div>
      <pre tabIndex={0}>
        <code>
          {lines.map((tokens, index) => (
            <span key={index} className="block">
              {tokens.length === 0 ? "\u200b" : null}
              {tokens.map((token, at) => (
                <span key={at} className={TOKEN_CLASS[token.kind]}>
                  {token.text}
                </span>
              ))}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
