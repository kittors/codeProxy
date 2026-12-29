import { useTranslation } from "react-i18next";
import type { PortalFeatureSwitch } from "@code-proxy/api-client";
import { ChoiceCards, StatusTag, ToggleSwitch } from "@code-proxy/ui";
import { Undo2 } from "@code-proxy/ui/icons";
import {
  blockedBy,
  PortalFeatureList,
  portalFeatureDescId,
  PortalScene,
  useSceneFocus,
  type KnownPortalFeature,
  type SceneState,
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
  const exceptions = value.own ? value.exceptions : {};
  const defaultOf = (id: string) => switches.find((item) => item.id === id)?.default ?? false;
  const isOn = (id: string) => exceptions[id] ?? defaultOf(id);

  const scene = useSceneFocus();
  const stateOf = (id: KnownPortalFeature): SceneState => {
    if (!switches.some((item) => item.id === id)) return "none";
    return isOn(id) && blockedBy(switches, id, isOn) === null ? "on" : "off";
  };
  const picture = <PortalScene stateOf={stateOf} page={scene.page} lit={scene.lit} />;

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
      {value.own ? (
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,1fr)_17rem]">
          <PortalFeatureList
            items={switches}
            scope={SCOPE}
            isOn={isOn}
            onLook={scene.look}
            badge={(id) =>
              id in exceptions ? (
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
            control={(id) => (
              <ToggleSwitch
                checked={isOn(id)}
                onCheckedChange={(on) => {
                  scene.show(id);
                  set(id, on);
                }}
                ariaLabel={t(`portal_features.name.${id}`)}
                aria-describedby={portalFeatureDescId(SCOPE, id)}
              />
            )}
          />
          <div className="max-sm:hidden">
            <div className="sticky top-0 space-y-2">
              {picture}
              <p className="text-xs leading-5 text-sn-label3">
                {t("portal_settings.scene_legend")}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-lg space-y-2">
          {picture}
          <p className="text-xs leading-5 text-sn-label3">{t("portal_settings.scene_legend")}</p>
        </div>
      )}
      <p className="text-xs leading-5 text-sn-label3">
        {t("access_policy.portal_words_elsewhere")}
      </p>
    </div>
  );
}
