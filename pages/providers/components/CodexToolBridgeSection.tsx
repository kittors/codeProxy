import { useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "@code-proxy/ui/icons";
import { Tag, ToggleSwitch } from "@code-proxy/ui";
import {
  isCodexToolBridgeSupported,
  subscribeCodexToolBridgeSupport,
  type CodexToolBridgeProvider,
} from "@code-proxy/api-client";

const useCodexToolBridgeSupported = (provider: CodexToolBridgeProvider): boolean =>
  useSyncExternalStore(
    subscribeCodexToolBridgeSupport,
    () => isCodexToolBridgeSupported(provider),
    () => false,
  );

interface CodexToolBridgeSectionProps {
  provider: CodexToolBridgeProvider;
  checked: boolean;
  /** 条目原本已经带有 boolean `codex-tool-bridge`（过渡期旧后端未声明能力时仍可看到并关闭）。 */
  present: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function CodexToolBridgeSection({
  provider,
  checked,
  present,
  onCheckedChange,
}: CodexToolBridgeSectionProps) {
  const { t } = useTranslation();
  const supported = useCodexToolBridgeSupported(provider);
  const [expanded, setExpanded] = useState(checked);

  if (!supported && !present) return null;

  return (
    <section className="rounded-xl bg-sn-raised/70 px-4 py-3">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-sn-label">
          <span>{t("providers.advanced_section_title")}</span>
          {checked ? <Tag tone="info">{t("providers.codex_tool_bridge_enabled_badge")}</Tag> : null}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-sn-label3 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded ? (
        <div className="mt-3 pt-1">
          <ToggleSwitch
            label={t("providers.codex_tool_bridge_label")}
            description={t("providers.codex_tool_bridge_hint")}
            checked={checked}
            onCheckedChange={onCheckedChange}
          />
        </div>
      ) : null}
    </section>
  );
}
