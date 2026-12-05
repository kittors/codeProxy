import type { TFunction } from "i18next";
import {
  AgentConfigLinkError,
  buildAgentConfigImportUrl,
} from "@code-proxy/domain/agentconfig/agentConfigImportLink";
import { copyTextToClipboard } from "@code-proxy/ui";

type Notify = (toast: { type: "success" | "error"; message: string }) => void;

/** Copy a paste-ready `agentconfig://import` link for one key. */
export async function copyAgentConfigLink(input: {
  baseUrl: string;
  label?: string;
  models?: readonly string[];
  notify: Notify;
  t: TFunction;
}): Promise<void> {
  const { notify, t } = input;
  try {
    const url = buildAgentConfigImportUrl({
      baseUrl: input.baseUrl,
      label: input.label,
      models: input.models,
    });
    notify(
      (await copyTextToClipboard(url))
        ? { type: "success", message: t("api_keys_page.copy_agentconfig_success") }
        : { type: "error", message: t("api_keys_page.copy_agentconfig_failed") },
    );
  } catch (err) {
    notify({
      type: "error",
      message: t(
        err instanceof AgentConfigLinkError && err.code === "too-large"
          ? "api_keys_page.copy_agentconfig_too_large"
          : "api_keys_page.copy_agentconfig_failed",
      ),
    });
  }
}
