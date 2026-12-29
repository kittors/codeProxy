import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  endUserPortalAccessApi,
  type EndUser,
  type EndUserPortalAccess,
  type EndUserPortalFeature,
} from "@code-proxy/api-client";
import { Button, Callout, Modal, Skeleton, StatusTag } from "@code-proxy/ui";
import { LayoutGrid } from "@code-proxy/ui/icons";
import {
  BILLING_STEP_PATH,
  groupPortalFeatures,
  isKnownPortalFeature,
  PORTAL_FEATURE_GROUPS,
  PortalFeatureNote,
  PortalScene,
  useSceneFocus,
  type KnownPortalFeature,
  type SceneState,
} from "@features/portal-access";
import { endUserLabel } from "../endUserForm";

const LOADING_ITEMS = PORTAL_FEATURE_GROUPS.flatMap((group) =>
  group.features.map((id: KnownPortalFeature) => ({ id })),
);

/**
 * 「他为什么看不到这个」：某个用户在门户里能用哪些功能，每一项由谁决定，要改去哪里改。只看不改。
 */
export function EndUserPortalAccessModal({
  user,
  can,
  onClose,
}: {
  user: EndUser | null;
  can: (permission: string) => boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [access, setAccess] = useState<EndUserPortalAccess | null>(null);
  const [error, setError] = useState("");
  const userId = user?.id;

  const load = useCallback(() => {
    if (!userId) return undefined;
    let cancelled = false;
    setAccess(null);
    setError("");
    endUserPortalAccessApi
      .get(userId)
      .then((next) => {
        if (!cancelled) setAccess(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);
  useEffect(() => load(), [load]);

  const scene = useSceneFocus();
  const byId = new Map(access?.features.map((feature) => [feature.id as string, feature]) ?? []);

  const visible = (feature: EndUserPortalFeature | undefined) =>
    // 给了却还差一步的，用户眼下照样看不到。
    Boolean(feature?.allowed && !feature.missing);

  const stateOf = (id: KnownPortalFeature): SceneState => {
    if (!access) return "off";
    const feature = byId.get(id);
    return feature ? (visible(feature) ? "on" : "off") : "none";
  };

  /** 只写和大家不一样、或者看不到的原因；跟着门户设置的，最后统一说一句。 */
  const reason = (feature: EndUserPortalFeature): ReactNode => {
    const parent = feature.blocked_by;
    if (feature.missing) {
      return (
        <PortalFeatureNote
          tone="warn"
          to={can("billing.read") ? BILLING_STEP_PATH[feature.missing] : undefined}
          action={t(`portal_features.missing_action.${feature.missing}`)}
        >
          {t(`portal_features.missing.${feature.missing}`)}
        </PortalFeatureNote>
      );
    }
    if (parent && isKnownPortalFeature(parent)) {
      return (
        <PortalFeatureNote>
          {t("end_users.portal_access.blocked", { name: t(`portal_features.name.${parent}`) })}
        </PortalFeatureNote>
      );
    }
    if (feature.source === "profile") {
      return (
        <PortalFeatureNote>
          {t("end_users.portal_access.source_profile", { name: access?.profile_name })}
        </PortalFeatureNote>
      );
    }
    if (feature.source === "account") {
      return (
        <PortalFeatureNote
          to={can("content_moderation.read") ? "/access/content-moderation" : undefined}
          action={t("end_users.portal_access.change_words")}
        >
          {t("end_users.portal_access.source_account")}
        </PortalFeatureNote>
      );
    }
    return null;
  };

  return (
    <Modal
      open={user !== null}
      onClose={onClose}
      icon={<LayoutGrid />}
      title={t("end_users.portal_access.title", { name: user ? endUserLabel(user) : "" })}
      description={
        access
          ? access.profile_id
            ? t("end_users.portal_access.follows_template", { name: access.profile_name })
            : t("end_users.portal_access.follows_settings")
          : undefined
      }
      footer={<Button onClick={onClose}>{t("common.close")}</Button>}
    >
      {error ? (
        <Callout
          tone="danger"
          role="alert"
          actions={
            <Button size="sm" onClick={() => load()}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("end_users.portal_access.load_failed")}: {error}
        </Callout>
      ) : (
        <div
          className="grid gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,1fr)_17rem]"
          aria-busy={!access || undefined}
        >
          <div className="space-y-4">
            {groupPortalFeatures<{ id: string }>(access?.features ?? LOADING_ITEMS).map((group) => (
              <section key={group.id} aria-labelledby={`user-portal-group-${group.id}`}>
                <h4
                  id={`user-portal-group-${group.id}`}
                  className="text-xs leading-5 font-medium text-sn-label3"
                >
                  {t(`portal_features.group.${group.id}`)}
                </h4>
                <ul>
                  {group.features.map(({ id }) => {
                    const feature = byId.get(id);
                    const on = visible(feature);
                    return (
                      <li
                        key={id}
                        data-portal-feature={id}
                        className="-mx-3 flex items-start justify-between gap-4 rounded-xl px-3 py-1.5 transition-colors hover:bg-sn-hover"
                        onPointerEnter={() => scene.look(id)}
                        onPointerLeave={() => scene.look(null)}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-sm leading-5 font-medium ${!feature || on ? "text-sn-label" : "text-sn-label3"}`}
                          >
                            {t(`portal_features.name.${id}`)}
                          </p>
                          {feature ? reason(feature) : null}
                        </div>
                        {feature ? (
                          <StatusTag tone={on ? "ok" : "neutral"}>
                            {t(
                              on
                                ? "end_users.portal_access.allowed"
                                : "end_users.portal_access.denied",
                            )}
                          </StatusTag>
                        ) : (
                          <Skeleton className="h-5 w-12" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <div className="max-sm:hidden">
            <div className="sticky top-0 space-y-2">
              <PortalScene stateOf={stateOf} page={scene.page} lit={scene.lit} />
              <p className="text-xs leading-5 text-sn-label3">
                {t("end_users.portal_access.scene_legend")}
              </p>
            </div>
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5 sm:col-span-2">
            <span className="text-sn-label3">{t("end_users.portal_access.rest_follows")}</span>
            {can("tenant_settings.read") ? (
              <Link className="sn-link" to="/access/portal-settings">
                {t("end_users.portal_access.change_all")}
              </Link>
            ) : null}
            {access?.profile_id && can("api_key_profiles.read") ? (
              <Link className="sn-link" to="/access/api-key-permissions">
                {t("end_users.portal_access.change_template")}
              </Link>
            ) : null}
          </p>
        </div>
      )}
    </Modal>
  );
}
