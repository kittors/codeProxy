import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SENSITIVE_WORDS_FEATURE, type ConfigCapabilities } from "@code-proxy/api-client";
import { useToast } from "@code-proxy/ui";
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
import { PortalNoticeCard } from "./PortalNoticeCard";
import { PortalSwitches } from "./PortalSwitches";
import { billingMissing, usePortalSwitches } from "./usePortalSwitches";

/**
 * 左边是能动的：公告和开关。右边是动了以后的样子：用户看到的门户，拨到哪亮到哪。
 *
 * 手机上画面在最上面，地址在最下面，中间是公告和开关。
 */
export function PortalBoard({
  capabilities,
  canWrite,
}: {
  capabilities: ConfigCapabilities;
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const can = useCan();
  const readWords = capabilities.portalAccess && can("content_moderation.read");
  const switches = usePortalSwitches(capabilities, readWords, (message) =>
    notify({ type: "error", message: t("portal_settings.switch_failed", { message }) }),
  );
  const { features, words, status, isOn } = switches;
  const scene = useSceneFocus();
  const [notice, setNotice] = useState({ text: "", draft: false });

  const stateOf = (id: KnownPortalFeature): SceneState => {
    if (id === SENSITIVE_WORDS_FEATURE) return words ? (words.allowed ? "on" : "off") : "none";
    // 还没读到时先画成空位，读到了再亮起来。
    if (!features) return "off";
    if (!features.some((feature) => feature.id === id)) return "none";
    const blocked = !isOn(id) || blockedBy(features, id, isOn) !== null;
    return blocked || (id === "billing" && billingMissing(features)) ? "off" : "on";
  };

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(20rem,3fr)_minmax(0,5fr)]">
      <div className="space-y-8 max-lg:order-2">
        {capabilities.announcements ? (
          <AnnouncementsNow canWrite={canWrite} onPreview={setNotice} />
        ) : capabilities.serviceStatus ? (
          <PortalNoticeCard canWrite={canWrite} onPreview={setNotice} />
        ) : null}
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
      <aside className="max-lg:contents">
        <div className="space-y-4 max-lg:contents lg:sticky lg:top-4">
          <div className="space-y-2 max-lg:order-1">
            <PortalScene
              stateOf={stateOf}
              page={scene.page}
              lit={scene.lit}
              notice={capabilities.announcements || capabilities.serviceStatus ? notice.text : undefined}
              noticeDraft={notice.draft}
            />
            <p className="flex min-h-5 flex-wrap justify-between gap-x-4 text-xs leading-5 text-sn-label3">
              <span>{t("portal_settings.scene_legend")}</span>
              <span role="status">
                {status === "saving"
                  ? t("portal_settings.switch_saving")
                  : status === "saved"
                    ? t("portal_settings.switch_saved")
                    : null}
              </span>
            </p>
          </div>
          <div className="max-lg:order-3">
            <PortalAddresses />
          </div>
        </div>
      </aside>
    </div>
  );
}
