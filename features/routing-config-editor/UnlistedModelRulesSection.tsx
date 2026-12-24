import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Info, X } from "@code-proxy/ui/icons";
import {
  Button,
  ConfirmModal,
  CountBadge,
  ModelIcon,
  OverflowTooltip,
  Tag,
  cn,
} from "@code-proxy/ui";
import type { ActiveWildcardExclusion, ModelListName } from "./modelSelectionDraft";

type RuleItem = {
  entry: string;
  wildcard?: boolean;
};

type RuleGroup = {
  list: ModelListName;
  titleKey: string;
  confirmTitleKey: string;
  items: RuleItem[];
};

export interface UnlistedModelRulesSectionProps {
  allowedEntries: readonly string[];
  activeWildcardExclusions: readonly ActiveWildcardExclusion[];
  unlistedWildcardExclusions: readonly string[];
  unlistedExclusions: readonly string[];
  disabled?: boolean;
  onRemove: (list: ModelListName, entry: string) => void;
  onRemoveGroup: (list: ModelListName, entries: readonly string[]) => void;
}

/**
 * 生效通配规则与当前未提供条目区：平时收成一行中性信息，避免把模型选择表格挤出视口；
 * 展开后将匹配到现有模型的通配规则单独成组（不受「全部移除」影响），未提供条目按
 * 「已允许 / 已排除」分组并排成等宽网格，每组支持二次确认后的全部移除。
 */
export function UnlistedModelRulesSection({
  allowedEntries,
  activeWildcardExclusions,
  unlistedWildcardExclusions,
  unlistedExclusions,
  disabled,
  onRemove,
  onRemoveGroup,
}: UnlistedModelRulesSectionProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [confirmGroup, setConfirmGroup] = useState<ModelListName | null>(null);

  const groups = useMemo<RuleGroup[]>(() => {
    const result: RuleGroup[] = [];
    if (allowedEntries.length > 0) {
      result.push({
        list: "allowed",
        titleKey: "channel_groups_page.models_rule_group_allowed",
        confirmTitleKey: "channel_groups_page.models_rule_remove_all_title_allowed",
        items: allowedEntries.map((entry) => ({ entry })),
      });
    }
    const excludedItems: RuleItem[] = [
      ...unlistedWildcardExclusions.map((entry) => ({ entry, wildcard: true })),
      ...unlistedExclusions.map((entry) => ({ entry })),
    ];
    if (excludedItems.length > 0) {
      result.push({
        list: "excluded",
        titleKey: "channel_groups_page.models_rule_group_excluded",
        confirmTitleKey: "channel_groups_page.models_rule_remove_all_title_excluded",
        items: excludedItems,
      });
    }
    return result;
  }, [allowedEntries, unlistedExclusions, unlistedWildcardExclusions]);

  const unlistedTotal = useMemo(
    () => groups.reduce((sum, group) => sum + group.items.length, 0),
    [groups],
  );
  const activeWildcardTotal = activeWildcardExclusions.length;
  const total = unlistedTotal + activeWildcardTotal;
  const pendingGroup = confirmGroup
    ? (groups.find((group) => group.list === confirmGroup) ?? null)
    : null;

  const summaryText =
    unlistedTotal > 0 && activeWildcardTotal > 0
      ? t("channel_groups_page.models_outside_and_wildcard_summary", {
          unlistedCount: unlistedTotal,
          wildcardCount: activeWildcardTotal,
        })
      : activeWildcardTotal > 0
        ? t("channel_groups_page.models_wildcard_rules_only_summary", {
            count: activeWildcardTotal,
          })
        : t("channel_groups_page.models_outside_list_summary", { count: unlistedTotal });

  useEffect(() => {
    if (total === 0) {
      setExpanded(false);
      setConfirmGroup(null);
    } else if (confirmGroup && !groups.some((group) => group.list === confirmGroup)) {
      setConfirmGroup(null);
    }
  }, [confirmGroup, groups, total]);

  if (total === 0) return null;

  return (
    <section
      data-testid="model-rules-outside-list"
      className="rounded-xl bg-sn-subtle text-sn-label"
    >
      <button
        type="button"
        data-testid="unlisted-rules-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm transition-colors hover:bg-sn-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sn-accent"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Info size={16} className="shrink-0 text-sn-label3" />
          <span className="truncate font-medium text-sn-label2">{summaryText}</span>
        </span>
        <ChevronDown
          size={16}
          className={cn(
            "shrink-0 text-sn-label3 transition-transform duration-150",
            expanded && "rotate-180",
          )}
        />
      </button>

      {expanded ? (
        <div
          data-testid="unlisted-rules-panel"
          className="space-y-4 border-t border-sn-line px-4 pt-3 pb-4"
        >
          {activeWildcardTotal > 0 ? (
            <div data-testid="unlisted-rules-group-wildcard" className="space-y-2">
              <div className="space-y-0.5">
                <div className="flex min-w-0 items-center">
                  <span className="text-xs font-medium text-sn-label2">
                    {t("channel_groups_page.models_rule_group_wildcard")}
                  </span>
                  <CountBadge surface="raised">{activeWildcardTotal}</CountBadge>
                </div>
                <p className="text-xs leading-4 text-sn-label3">
                  {t(
                    unlistedTotal > 0
                      ? "channel_groups_page.models_rule_wildcard_group_hint"
                      : "channel_groups_page.models_rule_wildcard_group_hint_only",
                  )}
                </p>
              </div>

              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {activeWildcardExclusions.map((item) => (
                  <li
                    key={`wildcard:${item.entry}`}
                    className="flex min-w-0 items-center gap-2 rounded-lg bg-sn-raised px-2 py-2"
                  >
                    <ModelIcon modelId={item.entry} size={16} />
                    <OverflowTooltip content={item.entry} className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-xs text-sn-label">
                        {item.entry}
                      </span>
                    </OverflowTooltip>
                    <Tag tone="neutral" size="compact">
                      {t("channel_groups_page.models_rule_wildcard_match_count", {
                        count: item.matchedCount,
                      })}
                    </Tag>
                    <button
                      type="button"
                      onClick={() => onRemove("excluded", item.entry)}
                      disabled={disabled}
                      aria-label={t("channel_groups_page.models_rule_remove", {
                        rule: item.entry,
                      })}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sn-label3 transition-colors hover:bg-rose-500/10 hover:text-sn-danger focus-visible:outline-2 focus-visible:outline-sn-accent disabled:opacity-40"
                    >
                      <X size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {unlistedTotal > 0 ? (
            <div
              className={cn(
                "space-y-4",
                activeWildcardTotal > 0 && "border-t border-sn-line pt-3",
              )}
            >
              <p className="text-xs leading-5 text-sn-label3">
                {t("channel_groups_page.models_outside_list_hint")}
              </p>

              {groups.map((group) => (
                <div
                  key={group.list}
                  data-testid={`unlisted-rules-group-${group.list}`}
                  className="space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center">
                      <span className="text-xs font-medium text-sn-label2">{t(group.titleKey)}</span>
                      <CountBadge surface="raised">{group.items.length}</CountBadge>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={disabled}
                      onClick={() => setConfirmGroup(group.list)}
                      data-testid={`unlisted-rules-remove-all-${group.list}`}
                    >
                      {t("channel_groups_page.models_rule_remove_all")}
                    </Button>
                  </div>

                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((item) => (
                      <li
                        key={`${group.list}:${item.entry}`}
                        className="flex min-w-0 items-center gap-2 rounded-lg bg-sn-raised px-2 py-2"
                      >
                        <ModelIcon modelId={item.entry} size={16} />
                        <OverflowTooltip content={item.entry} className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-xs text-sn-label">
                            {item.entry}
                          </span>
                        </OverflowTooltip>
                        {item.wildcard ? (
                          <Tag tone="neutral" size="compact">
                            {t("channel_groups_page.models_rule_wildcard_badge")}
                          </Tag>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onRemove(group.list, item.entry)}
                          disabled={disabled}
                          aria-label={t("channel_groups_page.models_rule_remove", {
                            rule: item.entry,
                          })}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sn-label3 transition-colors hover:bg-rose-500/10 hover:text-sn-danger focus-visible:outline-2 focus-visible:outline-sn-accent disabled:opacity-40"
                        >
                          <X size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <ConfirmModal
        open={pendingGroup !== null}
        title={pendingGroup ? t(pendingGroup.confirmTitleKey) : ""}
        description={
          pendingGroup
            ? t("channel_groups_page.models_rule_remove_all_desc", {
                count: pendingGroup.items.length,
              })
            : ""
        }
        confirmText={t("channel_groups_page.models_rule_remove_all")}
        confirmDisabled={Boolean(disabled)}
        variant="warning"
        onClose={() => setConfirmGroup(null)}
        onConfirm={() => {
          if (!disabled && pendingGroup) {
            onRemoveGroup(
              pendingGroup.list,
              pendingGroup.items.map((item) => item.entry),
            );
          }
          setConfirmGroup(null);
        }}
      />
    </section>
  );
}
