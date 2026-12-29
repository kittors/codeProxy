import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { PortalFeatureSwitch } from "@code-proxy/api-client";
import { ChoiceCards, StatusTag, ToggleSwitch } from "@code-proxy/ui";
import { Undo2 } from "@code-proxy/ui/icons";
import {
  blockedBy,
  groupPortalFeatures,
  PortalFeatureNote,
  PortalFeatureRow,
  portalFeatureDescId,
} from "@features/portal-access";
import type { ProfilePortalDraft } from "./profileDraft";

const SCOPE = "profile";

/**
 * 额度模板的「门户功能」：默认跟着门户设置，也可以让这个模板的用户不一样。
 *
 * 只存拨过的那几项，其余继续跟着门户设置；拨回和门户设置一样，就不再单独设置。来回切两个选项不丢
 * 已经拨好的，保存时才按选中的那个算。
 */
export function ProfilePortalSection({
  value,
  onChange,
  switches,
}: {
  value: ProfilePortalDraft;
  onChange: (next: ProfilePortalDraft) => void;
  /** 门户设置里对所有人的开关。 */
  switches: readonly PortalFeatureSwitch[];
}) {
  const { t } = useTranslation();
  const groups = useMemo(() => groupPortalFeatures(switches), [switches]);
  const exceptions = value.own ? value.exceptions : {};
  const defaultOf = (id: string) => switches.find((item) => item.id === id)?.default ?? false;
  const isOn = (id: string) => exceptions[id] ?? defaultOf(id);

  const set = (id: string, on: boolean) => {
    const { [id]: _previous, ...rest } = value.exceptions;
    onChange({ own: true, exceptions: on === defaultOf(id) ? rest : { ...rest, [id]: on } });
  };

  return (
    <div className="space-y-4">
      <ChoiceCards
        ariaLabel={t("access_policy.portal_mode")}
        value={value.own ? "own" : "follow"}
        onChange={(mode) => onChange({ ...value, own: mode === "own" })}
        options={[
          {
            value: "follow",
            label: t("access_policy.portal_follow"),
            description: t("access_policy.portal_follow_desc"),
          },
          {
            value: "own",
            label: t("access_policy.portal_own"),
            description: t("access_policy.portal_own_desc"),
          },
        ]}
      />
      <div>
        {groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`profile-portal-group-${group.id}`}
            className="border-t border-sn-line pt-3 pb-1 first:border-t-0 first:pt-0"
          >
            <h5
              id={`profile-portal-group-${group.id}`}
              className="text-xs leading-5 font-medium text-sn-label3"
            >
              {t(`portal_features.group.${group.id}`)}
            </h5>
            <ul>
              {group.features.map(({ id, item }) => {
                const own = id in exceptions;
                const parent = blockedBy(switches, id, isOn);
                return (
                  <PortalFeatureRow
                    key={id}
                    id={id}
                    scope={SCOPE}
                    nested={Boolean(item.requires)}
                    badge={
                      own ? (
                        <StatusTag
                          tone="need"
                          dot={false}
                          onClick={() => set(id, defaultOf(id))}
                          title={t("access_policy.portal_follow_again")}
                        >
                          {t("access_policy.portal_own_tag")}
                          <Undo2 size={12} aria-hidden="true" />
                        </StatusTag>
                      ) : null
                    }
                    notes={
                      parent ? (
                        <PortalFeatureNote>
                          {t("portal_features.needs", {
                            name: t(`portal_features.name.${parent}`),
                          })}
                        </PortalFeatureNote>
                      ) : null
                    }
                    control={
                      <ToggleSwitch
                        checked={isOn(id) && !parent}
                        disabled={!value.own || Boolean(parent)}
                        onCheckedChange={(on) => set(id, on)}
                        ariaLabel={t(`portal_features.name.${id}`)}
                        aria-describedby={portalFeatureDescId(SCOPE, id)}
                      />
                    }
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs leading-5 text-sn-label3">
        {t("access_policy.portal_words_elsewhere")}
      </p>
    </div>
  );
}
