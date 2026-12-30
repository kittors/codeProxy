import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  apiKeyPortalAccessApi,
  endUserPortalAccessApi,
  SENSITIVE_WORDS_FEATURE,
  type SubjectPortalAccess,
  type SubjectPortalChange,
  type SubjectPortalFeature,
} from "@code-proxy/api-client";
import { Button, Callout, Modal, Skeleton, StatusTag, ToggleSwitch, useToast } from "@code-proxy/ui";
import { LayoutGrid, Undo2 } from "@code-proxy/ui/icons";
import {
  BILLING_STEP_PATH,
  blockedBy,
  isKnownPortalFeature,
  PORTAL_FEATURE_GROUPS,
  type KnownPortalFeature,
} from "./model";
import { PortalFeatureList } from "./PortalFeatureList";
import { PortalFeatureNote } from "./PortalFeatureNote";
import { portalFeatureDescId } from "./PortalFeatureRow";
import { PortalScene, type SceneState } from "./PortalScene";
import { useSceneFocus } from "./useSceneFocus";

/** 一个门户用户，或者一把 Key（拿它打开查询页的人）。 */
export interface PortalSubject {
  kind: "account" | "key";
  id: string;
  name: string;
}

const SCOPE = "subject";
const LOADING_ITEMS = PORTAL_FEATURE_GROUPS.flatMap((group) =>
  group.features.map((id: KnownPortalFeature) => ({ id: id as string })),
);
/** 只有登录门户的用户才有的几项；查询页没有。 */
const ACCOUNT_ONLY: ReadonlySet<string> = new Set([
  "manage-keys",
  "key-limits",
  "key-templates",
  "privacy-masking",
  "billing",
  SENSITIVE_WORDS_FEATURE,
]);

/**
 * 单个用户、单把 Key 的门户设置。
 *
 * 开关显示的是实际会给他什么；拨到和上一层不一样就是「单独设置」，点一下标记恢复跟随，拨回和上一层
 * 一样也自动恢复跟随，所以以后改了额度模板或门户设置，他还会跟着变。旧后端只说得清谁决定的、改不了，
 * 那时每一行只写结果。
 */
export function SubjectPortalAccessModal({
  subject,
  can,
  onClose,
}: {
  subject: PortalSubject | null;
  can: (permission: string) => boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [access, setAccess] = useState<SubjectPortalAccess | null>(null);
  /** 单独设置的那几项，拨过还没保存的也在里面。 */
  const [own, setOwn] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const kind = subject?.kind ?? "account";
  const id = subject?.id;
  const api = kind === "key" ? apiKeyPortalAccessApi : endUserPortalAccessApi;

  const accept = useCallback((next: SubjectPortalAccess) => {
    setAccess(next);
    setOwn(
      Object.fromEntries(
        next.features.flatMap((feature) =>
          feature.own === undefined ? [] : [[feature.id, feature.own]],
        ),
      ),
    );
  }, []);

  const load = useCallback(() => {
    if (!id) return undefined;
    let cancelled = false;
    setAccess(null);
    setOwn({});
    setError("");
    setSaveError("");
    api
      .get(id)
      .then((next) => {
        if (!cancelled) accept(next);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [accept, api, id]);
  useEffect(() => load(), [load]);

  const scene = useSceneFocus();
  const byId = useMemo(
    () => new Map(access?.features.map((feature) => [feature.id as string, feature]) ?? []),
    [access],
  );
  const canWrite = can(kind === "key" ? "api_keys.write" : "end_users.write");
  /** 敏感词的例外在「内容审核」里管；没说上一层是什么的，是只能看的旧后端。 */
  const settable = (feature: SubjectPortalFeature | undefined) =>
    canWrite && feature?.inherited !== undefined && feature.id !== SENSITIVE_WORDS_FEATURE;

  const isOn = (featureId: string): boolean => {
    const feature = byId.get(featureId);
    if (!feature) return false;
    if (feature.inherited === undefined) return feature.allowed;
    return own[featureId] ?? feature.inherited;
  };
  // 给了却还差一步的（充值没配好），用户眼下照样看不到。
  const visible = (featureId: string) => {
    const feature = byId.get(featureId);
    if (!feature || feature.missing) return false;
    if (feature.inherited === undefined) return feature.allowed;
    return isOn(featureId) && blockedBy(access?.features ?? [], featureId, isOn) === null;
  };

  const set = (featureId: string, on: boolean) => {
    const { [featureId]: _previous, ...rest } = own;
    setOwn(on === byId.get(featureId)?.inherited ? rest : { ...rest, [featureId]: on });
  };

  const change: SubjectPortalChange = {};
  for (const feature of access?.features ?? []) {
    if (own[feature.id] !== feature.own) change[feature.id] = own[feature.id] ?? null;
  }
  const dirty = Object.keys(change).length > 0;

  const save = async () => {
    if (!id || !dirty || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      accept(await api.update(id, change));
      notify({ type: "success", message: t("portal_subject.saved") });
      onClose();
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  const stateOf = (featureId: KnownPortalFeature): SceneState => {
    if (!access) return kind === "key" && ACCOUNT_ONLY.has(featureId) ? "none" : "off";
    return byId.has(featureId) ? (visible(featureId) ? "on" : "off") : "none";
  };

  /** 只写和大家不一样、或者看不到的原因；跟着门户设置的，最后统一说一句。 */
  const notes = (featureId: KnownPortalFeature): ReactNode => {
    const feature = byId.get(featureId);
    if (!feature) return null;
    if (feature.missing && isOn(featureId)) {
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
    if (featureId === SENSITIVE_WORDS_FEATURE) {
      return (
        <PortalFeatureNote
          to={can("content_moderation.read") ? "/access/content-moderation" : undefined}
          action={t("portal_subject.change_words")}
        >
          {feature.source === "account" ? t("portal_subject.set_for_account") : null}
        </PortalFeatureNote>
      );
    }
    if (feature.inherited === undefined) {
      const parent = feature.blocked_by;
      if (parent && isKnownPortalFeature(parent)) {
        return (
          <PortalFeatureNote>
            {t("portal_subject.blocked", { name: t(`portal_features.name.${parent}`) })}
          </PortalFeatureNote>
        );
      }
    }
    if (featureId in own) return null;
    const from = feature.inherited_from ?? feature.source;
    if (from === "profile") {
      return (
        <PortalFeatureNote>
          {t("portal_subject.from_profile", { name: access?.profile_name })}
        </PortalFeatureNote>
      );
    }
    if (from === "account" && kind === "key") {
      return (
        <PortalFeatureNote>
          {t("portal_subject.from_account", { name: access?.account_name })}
        </PortalFeatureNote>
      );
    }
    return null;
  };

  const control = (featureId: KnownPortalFeature): ReactNode => {
    const feature = byId.get(featureId);
    if (!feature) return <Skeleton className="h-5 w-9 rounded-full" />;
    if (settable(feature)) {
      return (
        <ToggleSwitch
          checked={isOn(featureId)}
          disabled={saving}
          onCheckedChange={(on) => {
            scene.show(featureId);
            set(featureId, on);
          }}
          ariaLabel={t(`portal_features.name.${featureId}`)}
          aria-describedby={portalFeatureDescId(SCOPE, featureId)}
        />
      );
    }
    const on = visible(featureId);
    return (
      <StatusTag tone={on ? "ok" : "neutral"}>
        {t(on ? "portal_subject.allowed" : "portal_subject.denied")}
      </StatusTag>
    );
  };

  const badge = (featureId: KnownPortalFeature): ReactNode => {
    if (!(featureId in own) || featureId === SENSITIVE_WORDS_FEATURE) return null;
    return settable(byId.get(featureId)) ? (
      <StatusTag
        tone="need"
        dot={false}
        onClick={() => set(featureId, byId.get(featureId)?.inherited ?? false)}
        title={t("portal_subject.follow_again")}
      >
        {t("portal_subject.own_tag")}
        <Undo2 size={12} aria-hidden="true" />
      </StatusTag>
    ) : (
      <StatusTag tone="need" dot={false}>
        {t("portal_subject.own_tag")}
      </StatusTag>
    );
  };

  const follows = () => {
    if (!access) return undefined;
    // 跟着哪一层看后端怎么说：旧后端的 Key 跟着它的用户。
    if (kind === "key" && access.features.some((feature) => feature.inherited_from === "keys")) {
      return t("portal_subject.key_follows_keys");
    }
    if (kind === "key" && access.account_id) {
      return t("portal_subject.key_follows_account", { name: access.account_name });
    }
    const template = access.profile_id ? "follows_template" : "follows_settings";
    return t(`portal_subject.${kind}_${template}`, { name: access.profile_name });
  };

  const editable = (access?.features ?? []).some((feature) => settable(feature));
  const items: { id: string; requires?: string }[] =
    access?.features ??
    LOADING_ITEMS.filter((item) => kind === "account" || !ACCOUNT_ONLY.has(item.id));

  return (
    <Modal
      open={subject !== null}
      onClose={onClose}
      size="lg"
      icon={<LayoutGrid />}
      title={t("portal_subject.title", { name: subject?.name ?? "" })}
      description={follows()}
      onSubmitShortcut={() => void save()}
      footer={
        editable ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" loading={saving} disabled={!dirty} onClick={() => void save()}>
              {t("common.save")}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>{t("common.close")}</Button>
        )
      }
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
          {t("portal_subject.load_failed")}: {error}
        </Callout>
      ) : (
        <div className="space-y-4">
          {saveError ? (
            <Callout tone="danger" role="alert">
              {t("portal_subject.save_failed")}: {saveError}
            </Callout>
          ) : null}
          <div
            className="grid gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,1fr)_19rem]"
            aria-busy={!access || undefined}
          >
            <PortalFeatureList
              items={items}
              scope={SCOPE}
              // 没读到之前全部列着，读到了再把没开的收起来，不先收后放。
              isOn={(featureId) => !access || isOn(featureId)}
              badge={badge}
              notes={notes}
              control={control}
              onLook={scene.look}
            />
            <div className="max-sm:hidden">
              <div className="sticky top-0 space-y-2">
                <PortalScene
                  stateOf={stateOf}
                  page={scene.page}
                  lit={scene.lit}
                  forKey={kind === "key"}
                />
                <p className="text-xs leading-5 text-sn-label3">{t("portal_subject.scene_legend")}</p>
              </div>
            </div>
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5">
            <span className="text-sn-label3">
              {t(editable ? "portal_subject.rest_editable" : "portal_subject.rest_follows")}
            </span>
            {can("tenant_settings.read") ? (
              <Link className="sn-link" to={kind === "key" ? "/access/portal-settings?for=key" : "/access/portal-settings"}>
                {t(kind === "key" ? "portal_subject.change_all_keys" : "portal_subject.change_all")}
              </Link>
            ) : null}
            {access?.profile_id && can("api_key_profiles.read") ? (
              <Link className="sn-link" to="/access/api-key-permissions">
                {t("portal_subject.change_template")}
              </Link>
            ) : null}
          </p>
        </div>
      )}
    </Modal>
  );
}
