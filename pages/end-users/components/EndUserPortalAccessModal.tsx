import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  endUserPortalAccessApi,
  SENSITIVE_WORDS_FEATURE,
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
  PortalFeatureRow,
  type KnownPortalFeature,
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

  const byId = new Map(access?.features.map((feature) => [feature.id as string, feature]) ?? []);

  const sourceNote = (feature: EndUserPortalFeature) => {
    if (feature.source === "account") return t("end_users.portal_access.source_account");
    if (feature.source === "profile") {
      return t("end_users.portal_access.source_profile", { name: access?.profile_name });
    }
    return t("end_users.portal_access.source_tenant");
  };

  const notes = (feature: EndUserPortalFeature) => {
    const parent = feature.blocked_by;
    return (
      <>
        <PortalFeatureNote
          to={
            feature.id === SENSITIVE_WORDS_FEATURE && can("content_moderation.read")
              ? "/access/content-moderation"
              : undefined
          }
          action={t("end_users.portal_access.change_words")}
        >
          {parent && isKnownPortalFeature(parent)
            ? t("end_users.portal_access.blocked", { name: t(`portal_features.name.${parent}`) })
            : sourceNote(feature)}
        </PortalFeatureNote>
        {feature.missing ? (
          <PortalFeatureNote
            tone="warn"
            to={can("billing.read") ? BILLING_STEP_PATH[feature.missing] : undefined}
            action={t(`portal_features.missing_action.${feature.missing}`)}
          >
            {t(`portal_features.missing.${feature.missing}`)}
          </PortalFeatureNote>
        ) : null}
      </>
    );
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
        <div aria-busy={!access || undefined}>
          {groupPortalFeatures<{ id: string }>(access?.features ?? LOADING_ITEMS).map((group) => (
            <section
              key={group.id}
              aria-labelledby={`user-portal-group-${group.id}`}
              className="border-t border-sn-line pt-3 pb-1 first:border-t-0 first:pt-0"
            >
              <h4
                id={`user-portal-group-${group.id}`}
                className="text-xs leading-5 font-medium text-sn-label3"
              >
                {t(`portal_features.group.${group.id}`)}
              </h4>
              <ul>
                {group.features.map(({ id }) => {
                  const feature = byId.get(id);
                  // 给了却还差一步的，用户眼下照样看不到。
                  const visible = Boolean(feature?.allowed && !feature.missing);
                  return (
                    <PortalFeatureRow
                      key={id}
                      id={id}
                      scope="user"
                      brief
                      notes={
                        feature ? notes(feature) : <Skeleton className="mt-1.5 block h-3 w-32" />
                      }
                      control={
                        feature ? (
                          <StatusTag tone={visible ? "ok" : "neutral"}>
                            {t(
                              visible
                                ? "end_users.portal_access.allowed"
                                : "end_users.portal_access.denied",
                            )}
                          </StatusTag>
                        ) : (
                          <Skeleton className="h-5 w-12" />
                        )
                      }
                    />
                  );
                })}
              </ul>
            </section>
          ))}
          <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-sn-line pt-3 text-xs leading-5">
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
