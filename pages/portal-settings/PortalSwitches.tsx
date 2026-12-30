import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  quotaResetsApi,
  SENSITIVE_WORDS_FEATURE,
  type ConfigCapabilities,
  type PortalFeatureAccess,
  type QuotaResetsOverview,
} from "@code-proxy/api-client";
import { Button, Callout, SectionHeader, Skeleton, ToggleSwitch } from "@code-proxy/ui";
import { useCan } from "@app/providers/useCan";
import {
  BILLING_STEP_PATH,
  PORTAL_FEATURE_GROUPS,
  PortalFeatureList,
  PortalFeatureNote,
  portalFeatureDescId,
  type KnownPortalFeature,
} from "@features/portal-access";
import { ResetFeedLine } from "./ResetFeedLine";
import { billingMissing, type PortalSwitchesState } from "./usePortalSwitches";

const SCOPE = "settings";

/** 加载时照样列出全部名字，只有开关是骨架，读到以后不跳。 */
const LOADING_ITEMS = PORTAL_FEATURE_GROUPS.flatMap((group) =>
  group.features.map((id: KnownPortalFeature) => ({ id })),
);

/**
 * 「门户里有什么」：一项功能一个开关，拨一下就存。门户用户和 Key 查询页各有一套，另一边不一样的会提一句。
 * 某些人要不一样，在额度模板、某个用户或某把 Key 上单独设置；这里只告诉你有几处单独设置了。
 */
export function PortalSwitches({
  capabilities,
  canWrite,
  switches,
  onLook,
}: {
  capabilities: ConfigCapabilities;
  canWrite: boolean;
  switches: PortalSwitchesState;
  onLook: (id: KnownPortalFeature | null) => void;
}) {
  const { t } = useTranslation();
  const can = useCan();
  const { audience, features, words, readWords, wordsFailed, error, isOn, isOnFor } = switches;
  const forKey = audience === "key";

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

  const items = useMemo(
    () =>
      (features ?? LOADING_ITEMS)
        .filter((item) => item.id !== SENSITIVE_WORDS_FEATURE)
        .concat(readWords ? [{ id: SENSITIVE_WORDS_FEATURE } as PortalFeatureAccess] : []),
    [features, readWords],
  );
  const byId = new Map((features ?? []).map((feature) => [feature.id as string, feature]));

  const exceptionsNote = (id: KnownPortalFeature) => {
    if (id === SENSITIVE_WORDS_FEATURE) {
      return words && words.users > 0 ? (
        <PortalFeatureNote
          to="/access/content-moderation"
          action={t("portal_settings.word_exceptions", { count: words.users })}
        />
      ) : null;
    }
    const feature = byId.get(id);
    const note = (key: string, count: number | undefined, to?: string) => {
      if (!count) return null;
      const text = t(`portal_settings.${key}`, { count });
      return to ? (
        <PortalFeatureNote to={to} action={text} />
      ) : (
        <PortalFeatureNote>{text}</PortalFeatureNote>
      );
    };
    const users = can("end_users.read") ? "/access/end-users" : undefined;
    if (forKey) return note("key_exceptions", feature?.keys, users);
    return (
      <>
        {note(
          "template_exceptions",
          Object.keys(feature?.exceptions ?? {}).length,
          // 旧后端的例外只能在旧面板里改，指过去也没有这一项。
          capabilities.portalFeatures && can("api_key_profiles.read")
            ? "/access/api-key-permissions"
            : undefined,
        )}
        {note("word_exceptions", feature?.accounts, users)}
        {capabilities.portalKeys ? null : note("key_exceptions", feature?.keys, users)}
      </>
    );
  };

  const billingNote = () => {
    const missing = billingMissing(features);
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

  /** 这边关了、那边还开着：不想让人看到的东西，别以为关一次就够了。 */
  const otherSideNote = (id: KnownPortalFeature) => {
    if (!features || isOn(id) || byId.get(id)?.key_default === undefined) return null;
    if (!isOnFor(id, forKey ? "account" : "key")) return null;
    return (
      <PortalFeatureNote
        to={forKey ? "?" : "?for=key"}
        action={t(`portal_settings.audience.still_on_${forKey ? "account" : "key"}`)}
      />
    );
  };

  const notes = (id: KnownPortalFeature) => (
    <>
      {otherSideNote(id)}
      {id === "billing" ? billingNote() : null}
      {id === "setup-guide" && capabilities.tutorials && isOn(id) ? (
        <PortalFeatureNote to="/access/tutorials" action={t("portal_features.choose_guides")} />
      ) : null}
      {id === SENSITIVE_WORDS_FEATURE && wordsFailed ? (
        <PortalFeatureNote
          tone="warn"
          to="/access/content-moderation"
          action={t("portal_settings.see_words")}
        >
          {t("portal_settings.words_failed")}
        </PortalFeatureNote>
      ) : null}
      {id === "quota-resets" && feed && (isOn(id) || feed.reading) ? (
        <ResetFeedLine feed={feed} />
      ) : null}
      {exceptionsNote(id)}
    </>
  );

  const control = (id: KnownPortalFeature) => {
    const isWords = id === SENSITIVE_WORDS_FEATURE;
    if (isWords && wordsFailed) return null;
    if (isWords ? !words : !features) return <Skeleton className="h-5 w-9 rounded-full" />;
    return (
      <ToggleSwitch
        checked={isOn(id)}
        disabled={!(isWords ? can("content_moderation.write") : canWrite)}
        onCheckedChange={(on) => switches.set(id, on)}
        ariaLabel={t(`portal_features.name.${id}`)}
        aria-describedby={portalFeatureDescId(SCOPE, id)}
      />
    );
  };

  return (
    <section>
      <SectionHeader
        title={t("portal_settings.features_title")}
        description={t(`portal_settings.features_desc_${audience}`)}
      />
      {error && !features ? (
        <Callout
          className="mt-3"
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
        <div className="mt-4" aria-busy={!features || undefined}>
          <PortalFeatureList
            items={items}
            scope={SCOPE}
            isOn={(id) => !features || isOn(id)}
            notes={notes}
            control={control}
            onLook={onLook}
          />
          <p className="mt-5 text-xs leading-5 text-pretty text-sn-label3">
            {t(
              forKey
                ? "portal_settings.exceptions_hint_key"
                : capabilities.portalSubjects
                ? "portal_settings.exceptions_hint"
                : capabilities.portalFeatures
                  ? "portal_settings.exceptions_hint_templates"
                  : "portal_settings.exceptions_old_backend",
            )}
          </p>
        </div>
      )}
    </section>
  );
}
