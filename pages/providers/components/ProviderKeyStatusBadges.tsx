import { useTranslation } from "react-i18next";
import { StatusTag, Tag } from "@code-proxy/ui";

interface ProviderKeyStatusBadgesProps {
  editKeyEnabled: boolean;
  editKeyHeaderCount: number;
  editKeyModelCount: number;
  editKeyExcludedCount: number;
  editKeyType: string;
  showModelBadges: boolean;
  authMode: string;
}

export function ProviderKeyStatusBadges({
  editKeyEnabled,
  editKeyHeaderCount,
  editKeyModelCount,
  editKeyExcludedCount,
  editKeyType,
  showModelBadges,
  authMode,
}: ProviderKeyStatusBadgesProps) {
  const { t } = useTranslation();
  const isBedrock = editKeyType === "bedrock";
  const showExcludedBadge =
    showModelBadges &&
    editKeyType !== "opencode-go" &&
    editKeyType !== "cline" &&
    editKeyType !== "ollama-cloud";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusTag tone={editKeyEnabled ? "ok" : "warn"}>
        {editKeyEnabled ? t("providers.enabled") : t("providers.disabled")}
      </StatusTag>
      <Tag>
        {t("providers.headers_optional")}:{" "}
        <span className="font-semibold tabular-nums">{editKeyHeaderCount}</span>
      </Tag>
      {showModelBadges ? (
        <>
          <Tag>
            {t("providers.models_label")}:{" "}
            <span className="font-semibold tabular-nums">
              {editKeyModelCount}
            </span>
          </Tag>
          {showExcludedBadge ? (
            <Tag>
              {t("providers.excluded_models_label")}:{" "}
              <span className="font-semibold tabular-nums">
                {editKeyExcludedCount}
              </span>
            </Tag>
          ) : null}
        </>
      ) : null}
      {editKeyType === "vertex" ? (
        <StatusTag tone="need" dot={false}>
          {t("providers.vertex_alias_required")}
        </StatusTag>
      ) : null}
      {isBedrock ? (
        <Tag>
          {authMode === "sigv4"
            ? t("providers.bedrock_auth_sigv4")
            : t("providers.bedrock_auth_api_key")}
        </Tag>
      ) : null}
    </div>
  );
}
