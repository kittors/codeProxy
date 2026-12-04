import { useTranslation } from "react-i18next";
import { AlertTriangle } from "@code-proxy/ui/icons";
import { HoverTooltip } from "@code-proxy/ui";

export interface AuthFileBotFlagBadgeProps {
  flagged?: boolean;
  source?: number;
  dense?: boolean;
}

/**
 * Compact warning pill displayed on xAI/Grok cards when the live access_token
 * JWT carries xAI's numeric `bot_flag_source` / `bfs` risk marker (1 or 2).
 */
export function AuthFileBotFlagBadge({ flagged, source, dense }: AuthFileBotFlagBadgeProps) {
  const { t } = useTranslation();
  if (!flagged) return null;

  const sourceTag = typeof source === "number" && source > 0 ? String(source) : "?";
  const label = dense
    ? t("auth_files.bot_flag_badge_short", { source: sourceTag })
    : t("auth_files.bot_flag_badge", { source: sourceTag });

  return (
    <HoverTooltip
      content={t("auth_files.bot_flag_tooltip", { source: sourceTag })}
      className="shrink-0"
    >
      <span
        data-testid="auth-file-bot-flag-badge"
        data-bot-flag-source={sourceTag}
        className={[
          "inline-flex shrink-0 items-center gap-1 rounded-md bg-sn-label/[0.06] text-2xs font-semibold tabular-nums text-sn-label dark:bg-white/[0.08]",
          "colorful:bg-amber-50 colorful:text-amber-700 colorful:dark:bg-amber-500/15 colorful:dark:text-amber-200",
          dense ? "h-5 px-1.5" : "h-5 px-2",
        ].join(" ")}
      >
        <AlertTriangle size={11} className="shrink-0" />
        <span>{label}</span>
      </span>
    </HoverTooltip>
  );
}
