import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  quotaResetsApi,
  SENSITIVE_WORDS_FEATURE,
  type ConfigCapabilities,
  type PortalFeatureAccess,
  type QuotaResetsOverview,
} from "@code-proxy/api-client";
import { Button, Callout, Card, Skeleton, ToggleSwitch, useToast } from "@code-proxy/ui";
import { useCan } from "@app/providers/useCan";
import {
  BILLING_STEP_PATH,
  blockedBy,
  groupPortalFeatures,
  PORTAL_FEATURE_GROUPS,
  PortalFeatureNote,
  PortalFeatureRow,
  portalFeatureDescId,
  type KnownPortalFeature,
} from "@features/portal-access";
import { ResetFeedLine } from "./ResetFeedLine";
import { usePortalSwitches } from "./usePortalSwitches";

const SCOPE = "settings";

/** 加载时照样列出全部名字，只有开关是骨架，读到以后不跳。 */
const LOADING_ITEMS = PORTAL_FEATURE_GROUPS.flatMap((group) =>
  group.features.map((id: KnownPortalFeature) => ({ id })),
);

/** 每组左边写它在门户的哪一页，右边是开关；窄屏上下排。 */
function FeatureGroup({ id, children }: { id: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section
      aria-labelledby={`portal-group-${id}`}
      className="grid gap-x-8 gap-y-1 border-t border-sn-line py-4 first:border-t-0 first:pt-0 last:pb-0 lg:grid-cols-[15rem_minmax(0,1fr)]"
    >
      <div className="lg:py-3">
        <h4 id={`portal-group-${id}`} className="text-sm leading-5 font-semibold text-sn-label">
          {t(`portal_features.group.${id}`)}
        </h4>
        <p className="mt-0.5 text-xs leading-5 text-sn-label3">
          {t(`portal_features.group_desc.${id}`)}
        </p>
      </div>
      <ul className="min-w-0">{children}</ul>
    </section>
  );
}

/**
 * 「门户里有什么」：一项功能一个开关，对所有用户生效，拨一下就存。
 * 某些人要不一样，在他们的额度模板里单独设置；这里只告诉你有几个模板单独设置了。
 */
export function PortalSwitchesCard({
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
  const { features, words, wordsFailed, error, status, isOn } = switches;

  const [feed, setFeed] = useState<QuotaResetsOverview | null>(null);
  useEffect(() => {
    if (!capabilities.quotaResets) return;
    let cancelled = false;
    // 只是给「额度重置」那行补一句现状，读不到就不写。
    quotaResetsApi
      .get()
      .then((next) => {
        if (!cancelled) setFeed(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [capabilities.quotaResets]);

  const groups = useMemo(
    () =>
      groupPortalFeatures<{ id: string }>(
        (features ?? LOADING_ITEMS)
          .filter((item) => item.id !== SENSITIVE_WORDS_FEATURE)
          .concat(readWords ? [{ id: SENSITIVE_WORDS_FEATURE } as PortalFeatureAccess] : []),
      ),
    [features, readWords],
  );
  const byId = new Map((features ?? []).map((feature) => [feature.id as string, feature]));

  const exceptionsNote = (id: KnownPortalFeature) => {
    if (id === SENSITIVE_WORDS_FEATURE) {
      return words && words.users > 0 ? (
        <PortalFeatureNote to="/access/content-moderation" action={t("portal_settings.see_words")}>
          {t("portal_settings.word_exceptions", { count: words.users })}
        </PortalFeatureNote>
      ) : null;
    }
    const count = Object.keys(byId.get(id)?.exceptions ?? {}).length;
    if (count === 0) return null;
    // 旧后端的例外只能在旧面板里改，指过去也没有这一项。
    const link = capabilities.portalFeatures && can("api_key_profiles.read");
    return (
      <PortalFeatureNote
        to={link ? "/access/api-key-permissions" : undefined}
        action={t("portal_settings.see_templates")}
      >
        {t("portal_settings.template_exceptions", { count })}
      </PortalFeatureNote>
    );
  };

  const billingNote = () => {
    const feature = byId.get("billing");
    const missing = feature?.missing ?? (feature && !feature.ready ? "switch" : undefined);
    if (!missing || !isOn("billing")) return null;
    return (
      <PortalFeatureNote
        tone="warn"
        to={can("billing.read") ? BILLING_STEP_PATH[missing] : undefined}
        action={t(`portal_features.missing_action.${missing}`)}
      >
        {t(`portal_features.missing.${missing}`)}
      </PortalFeatureNote>
    );
  };

  const row = (id: KnownPortalFeature) => {
    const isWords = id === SENSITIVE_WORDS_FEATURE;
    const parent = blockedBy(features ?? [], id, isOn);
    const loading = isWords ? !words && !wordsFailed : !features;
    const name = t(`portal_features.name.${id}`);
    return (
      <PortalFeatureRow
        key={id}
        id={id}
        scope={SCOPE}
        nested={Boolean(byId.get(id)?.requires)}
        notes={
          <>
            {parent ? (
              <PortalFeatureNote>
                {t("portal_features.needs", { name: t(`portal_features.name.${parent}`) })}
              </PortalFeatureNote>
            ) : null}
            {id === "billing" ? billingNote() : null}
            {isWords && wordsFailed ? (
              <PortalFeatureNote
                tone="warn"
                to="/access/content-moderation"
                action={t("portal_settings.see_words")}
              >
                {t("portal_settings.words_failed")}
              </PortalFeatureNote>
            ) : null}
            {exceptionsNote(id)}
            {id === "quota-resets" && feed && (isOn(id) || feed.reading) ? (
              <ResetFeedLine feed={feed} />
            ) : null}
          </>
        }
        control={
          loading ? (
            <Skeleton className="h-5 w-9 rounded-full" />
          ) : isWords && wordsFailed ? null : (
            <ToggleSwitch
              checked={isOn(id) && !parent}
              disabled={!(isWords ? can("content_moderation.write") : canWrite) || Boolean(parent)}
              onCheckedChange={(on) => switches.set(id, on)}
              ariaLabel={name}
              aria-describedby={portalFeatureDescId(SCOPE, id)}
            />
          )
        }
      />
    );
  };

  return (
    <Card
      title={t("portal_settings.features_title")}
      description={t("portal_settings.features_desc")}
      actions={
        <span role="status" className="text-xs leading-5 text-sn-label3">
          {status === "saving"
            ? t("portal_settings.switch_saving")
            : status === "saved"
              ? t("portal_settings.switch_saved")
              : null}
        </span>
      }
    >
      {error && !features ? (
        <Callout
          tone="danger"
          role="alert"
          actions={
            <Button size="sm" onClick={() => switches.reload()}>
              {t("common.retry")}
            </Button>
          }
        >
          {error}
        </Callout>
      ) : (
        <div aria-busy={!features || undefined}>
          {groups.map((group) => (
            <FeatureGroup key={group.id} id={group.id}>
              {group.features.map(({ id }) => row(id))}
            </FeatureGroup>
          ))}
          <p className="mt-4 border-t border-sn-line pt-3 text-xs leading-5 text-sn-label3">
            {t(
              capabilities.portalFeatures
                ? "portal_settings.exceptions_hint"
                : "portal_settings.exceptions_old_backend",
            )}
          </p>
        </div>
      )}
    </Card>
  );
}
