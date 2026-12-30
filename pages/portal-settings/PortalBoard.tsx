import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SENSITIVE_WORDS_FEATURE, type ConfigCapabilities, type PortalAudience } from "@code-proxy/api-client";
import { SegmentedControl, useToast } from "@code-proxy/ui";
import { useCan } from "@app/providers/useCan";
import {
  blockedBy,
  isKnownPortalFeature,
  PortalScene,
  useSceneFocus,
  type KnownPortalFeature,
  type SceneState,
} from "@features/portal-access";
import { AnnouncementsNow } from "./AnnouncementsNow";
import { PortalAddresses } from "./PortalAddresses";
import { PortalLook } from "./PortalLook";
import { PortalNoticeCard } from "./PortalNoticeCard";
import { PortalSwitches } from "./PortalSwitches";
import type { SettingsTab } from "./settingsTabs";
import { usePortalLookSettings } from "./usePortalLookSettings";
import { billingMissing, usePortalSwitches } from "./usePortalSwitches";

/**
 * 左边是当前标签里能动的，右边是动了以后的样子：用户看到的门户，拨到哪亮到哪、选了什么变成什么。
 * 换标签时画面不动。手机上只有「功能」把画面放在上面，别的标签先给要办的事。
 *
 * 「功能」和「外观」门户用户和 Key 查询页各有一套，最上面选正在配哪一边，画面跟着换。
 *
 * 各个标签的内容都一直挂着，只是藏起来：写了一半的公告切走再回来还在，画面里的公告也一直是真的。
 */
export function PortalBoard({
  tab,
  audience,
  onAudience,
  capabilities,
  canWrite,
}: {
  tab: SettingsTab;
  audience: PortalAudience;
  onAudience: (next: PortalAudience) => void;
  capabilities: ConfigCapabilities;
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const can = useCan();
  const readWords = capabilities.portalAccess && can("content_moderation.read");
  const failed = (key: string) => (message: string) =>
    notify({ type: "error", message: t(key, { message }) });
  const switches = usePortalSwitches(
    capabilities,
    audience,
    readWords,
    failed("portal_settings.switch_failed"),
  );
  const look = usePortalLookSettings(
    capabilities.portalAppearance,
    audience,
    failed("portal_settings.look.failed"),
  );
  const { features, words, isOn } = switches;
  const scene = useSceneFocus();
  const { turnTo } = scene;
  const [notice, setNotice] = useState({ text: "", draft: false });
  const hasNotice = capabilities.announcements || capabilities.serviceStatus;

  // 「外观」第一件事就是「我的 Key」怎么摆，打开它就翻到那一页；查询页没有这一页。
  useEffect(() => {
    if (audience === "key") turnTo("usage");
    else if (tab === "look") turnTo("keys");
  }, [audience, tab, turnTo]);

  const stateOf = (id: KnownPortalFeature): SceneState => {
    if (id === SENSITIVE_WORDS_FEATURE) return words && audience === "account" ? (words.allowed ? "on" : "off") : "none";
    // 还没读到时先画成空位，读到了再亮起来。
    if (!features) return "off";
    if (!features.some((feature) => feature.id === id)) return "none";
    const blocked = !isOn(id) || blockedBy(features, id, isOn) !== null;
    return blocked || (id === "billing" && billingMissing(features)) ? "off" : "on";
  };

  const pictureFirst = tab === "features";
  const status = tab === "look" ? look.status : tab === "features" ? switches.status : "idle";
  const saved = tab === "look" ? "portal_settings.look.saved" : "portal_settings.switch_saved";

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
      <div className={pictureFirst ? "min-w-0 max-lg:order-2" : "min-w-0"}>
        {capabilities.portalKeys && (tab === "features" || tab === "look") ? (
          <SegmentedControl
            className="mb-5 w-full"
            ariaLabel={t("portal_settings.audience.label")}
            value={audience}
            onChange={onAudience}
            options={(["account", "key"] as const).map((value) => ({
              value,
              label: t(`portal_settings.audience.${value}`),
            }))}
          />
        ) : null}
        <div hidden={tab !== "features"}>
          <PortalSwitches
            capabilities={capabilities}
            canWrite={canWrite}
            switches={{
              ...switches,
              set: (id, on) => {
                if (isKnownPortalFeature(id)) scene.show(id);
                switches.set(id, on);
              },
            }}
            onLook={scene.look}
          />
        </div>
        {capabilities.portalAppearance ? (
          <div hidden={tab !== "look"}>
            <PortalLook
              canWrite={canWrite}
              settings={look}
              onChoose={(question) => {
                if (question === "keys_view") turnTo("keys");
              }}
            />
          </div>
        ) : null}
        {hasNotice ? (
          <div hidden={tab !== "notice"}>
            {capabilities.announcements ? (
              <AnnouncementsNow canWrite={canWrite} onPreview={setNotice} />
            ) : (
              <PortalNoticeCard canWrite={canWrite} onPreview={setNotice} />
            )}
          </div>
        ) : null}
        <div hidden={tab !== "address"}>
          <PortalAddresses />
        </div>
      </div>
      <aside className="min-w-0">
        <div className="space-y-2 lg:sticky lg:top-4">
          <PortalScene
            stateOf={stateOf}
            page={scene.page}
            lit={scene.lit}
            notice={hasNotice ? notice.text : undefined}
            noticeDraft={notice.draft}
            look={look.look ?? undefined}
            forKey={audience === "key"}
          />
          <p className="flex min-h-5 flex-wrap justify-between gap-x-4 text-xs leading-5 text-sn-label3">
            <span>{t(audience === "key" ? "portal_settings.scene_legend_key" : "portal_settings.scene_legend")}</span>
            <span role="status">
              {status === "saving"
                ? t("portal_settings.switch_saving")
                : status === "saved"
                  ? t(saved)
                  : null}
            </span>
          </p>
        </div>
      </aside>
    </div>
  );
}
