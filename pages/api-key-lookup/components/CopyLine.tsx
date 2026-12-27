import { useState } from "react";
import { useTranslation } from "react-i18next";
import { copyTextToClipboard } from "@code-proxy/ui";
import { Check, Copy } from "@code-proxy/ui/icons";

/** 一行可复制的值（接入地址）。整行都能点，点完原地变成「已复制」，不另弹提示。 */
export function CopyLine({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="dk-value"
      data-done={copied ? "" : undefined}
      aria-label={t("portal_desk.start.copy", { label, value })}
      onClick={() => {
        void copyTextToClipboard(value).then((ok) => {
          if (!ok) return;
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      <span className="dk-value-label">{label}</span>
      <code>{value}</code>
      <span className="dk-value-act" aria-live="polite">
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        {copied ? t("portal_desk.start.copied") : null}
      </span>
    </button>
  );
}
