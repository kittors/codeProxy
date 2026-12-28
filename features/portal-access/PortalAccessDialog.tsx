import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  portalAccessApi,
  quotaResetsApi,
  type PortalAccess,
  type PortalFeature,
  type QuotaResetsOverview,
} from "@code-proxy/api-client";
import {
  Button,
  Callout,
  DialogIcon,
  Modal,
  ScrollFade,
  Select,
  Skeleton,
  StatusTag,
  ToggleSwitch,
  useToast,
} from "@code-proxy/ui";
import {
  Activity,
  CalendarClock,
  EyeOff,
  KeyRound,
  RefreshCw,
  Undo2,
  Users,
  UsersRound,
  Wallet,
} from "@code-proxy/ui/icons";
import {
  allowed,
  changeBetween,
  DEFAULT_ROLE,
  differs,
  draftOf,
  PORTAL_FEATURES,
  withAllowed,
  type AccessDraft,
} from "./accessDraft";
import { ResetFeedLine } from "./ResetFeedLine";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const FEATURE_ICON: Record<PortalFeature, ReactNode> = {
  "quota-resets": <RefreshCw />,
  "reset-periods": <CalendarClock />,
  "service-status": <Activity />,
  "manage-keys": <KeyRound />,
  "privacy-masking": <EyeOff />,
  billing: <Wallet />,
};

/** 还没在别处启用时的提示：打开了也看不到东西。 */
const NOT_READY: Partial<Record<PortalFeature, string>> = {
  "service-status": "portal_desk.access.not_ready.service-status",
  billing: "portal_desk.access.not_ready.billing",
};

interface Role {
  id: string;
  name: string;
  accounts: number;
  /** 有几项和默认不一样。 */
  different: number;
}

function RoleRail({
  roles,
  value,
  onChange,
}: {
  roles: readonly Role[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("portal_desk.access.roles")} className="hidden sm:block">
      <ScrollFade className="flex max-h-[34rem] flex-col gap-1 overflow-y-auto pr-3">
        {roles.map((role) => {
          const selected = role.id === value;
          return (
            <button
              key={role.id}
              type="button"
              aria-current={selected ? "true" : undefined}
              onClick={() => onChange(role.id)}
              className={[
                "flex w-full shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors",
                selected ? "bg-sn-accent-soft" : "hover:bg-sn-hover",
              ].join(" ")}
            >
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-sm font-medium ${selected ? "text-sn-accent-ink" : "text-sn-label"}`}
                >
                  {role.name}
                </span>
                <span className="mt-0.5 block truncate text-xs text-sn-label3">
                  {t("portal_desk.access.accounts", { count: role.accounts })}
                </span>
              </span>
              {role.different > 0 ? (
                <StatusTag dot={false}>
                  {t("portal_desk.access.different", { count: role.different })}
                </StatusTag>
              ) : null}
            </button>
          );
        })}
      </ScrollFade>
    </nav>
  );
}

export function PortalAccessDialog({
  canWrite,
  onClose,
}: {
  canWrite: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [access, setAccess] = useState<PortalAccess | null>(null);
  const [draft, setDraft] = useState<AccessDraft | null>(null);
  const [role, setRole] = useState(DEFAULT_ROLE);
  const [feed, setFeed] = useState<QuotaResetsOverview | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    setError("");
    portalAccessApi
      .get()
      .then((next) => {
        if (cancelled) return;
        setAccess(next);
        setDraft(draftOf(next));
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(messageOf(reason));
      });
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
  }, []);
  useEffect(() => load(), [load]);

  const change = access && draft ? changeBetween(draftOf(access), draft) : null;

  const save = async () => {
    if (!change) return;
    setSaving(true);
    setError("");
    try {
      await portalAccessApi.update(change);
      notify({ type: "success", message: t("portal_desk.access.saved") });
      onClose();
    } catch (reason) {
      setError(messageOf(reason));
      setSaving(false);
    }
  };

  const features = PORTAL_FEATURES.flatMap(
    (id) => access?.features.find((feature) => feature.id === id) ?? [],
  );
  const roles: Role[] =
    access && draft
      ? [
          {
            id: DEFAULT_ROLE,
            name: t("portal_desk.access.default"),
            accounts: access.unbound_accounts,
            different: 0,
          },
          ...access.profiles.map((profile) => ({
            ...profile,
            different: features.filter((feature) => differs(draft, profile.id, feature.id)).length,
          })),
        ]
      : [];
  const current = roles.find((item) => item.id === role) ?? roles[0];

  return (
    <Modal
      open
      onClose={onClose}
      title={t("portal_desk.access.title")}
      description={t("portal_desk.access.desc")}
      icon={<Users />}
      size="lg"
      dirty={change !== null}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>
            {t(canWrite ? "common.cancel" : "common.close")}
          </Button>
          {canWrite ? (
            <Button
              variant="primary"
              loading={saving}
              disabled={!change}
              onClick={() => void save()}
            >
              {t("common.save")}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        {error ? (
          <Callout
            tone="danger"
            role="alert"
            actions={
              access ? undefined : (
                <Button size="sm" onClick={() => load()}>
                  {t("common.retry")}
                </Button>
              )
            }
          >
            {error}
          </Callout>
        ) : null}
        {!draft && !error ? <Skeleton className="block h-96 w-full rounded-xl" /> : null}
        {draft && current ? (
          <div className="grid gap-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
            <RoleRail roles={roles} value={current.id} onChange={setRole} />
            <Select
              className="w-full sm:hidden"
              value={current.id}
              onChange={setRole}
              aria-label={t("portal_desk.access.roles")}
              options={roles.map((item) => ({
                value: item.id,
                label:
                  item.different > 0
                    ? `${item.name} (${t("portal_desk.access.different", { count: item.different })})`
                    : item.name,
              }))}
            />
            <div className="min-w-0">
              <p className="flex items-start gap-2 text-xs leading-5 text-sn-label3">
                <UsersRound size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                {current.id === DEFAULT_ROLE
                  ? t("portal_desk.access.default_desc", { count: current.accounts })
                  : t("portal_desk.access.role_desc", { count: current.accounts })}
              </p>
              <ul className="mt-1 divide-y divide-sn-line">
                {features.map((feature) => {
                  const id = feature.id as PortalFeature;
                  const on = allowed(draft, current.id, id);
                  const own = differs(draft, current.id, id);
                  const name = t(`portal_desk.access.feature.${id}`);
                  const others =
                    current.id === DEFAULT_ROLE
                      ? roles.filter((item) => item.id && differs(draft, item.id, id)).length
                      : 0;
                  const set = (next: boolean) =>
                    setDraft((prev) => (prev ? withAllowed(prev, current.id, id, next) : prev));
                  return (
                    <li
                      key={id}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 py-3"
                    >
                      <DialogIcon size="sm">{FEATURE_ICON[id]}</DialogIcon>
                      <div className="min-w-0">
                        <p className="flex min-h-6 flex-wrap items-center gap-x-2 text-sm font-medium text-sn-label">
                          {name}
                          {own ? (
                            <StatusTag
                              tone="need"
                              dot={false}
                              disabled={!canWrite || saving}
                              onClick={() => set(!on)}
                              title={t("portal_desk.access.follow_default")}
                            >
                              {t("portal_desk.access.own")}
                              {canWrite ? <Undo2 size={12} aria-hidden="true" /> : null}
                            </StatusTag>
                          ) : null}
                          {others > 0 ? (
                            <span className="text-2xs font-normal text-sn-label3">
                              {t("portal_desk.access.others", { count: others })}
                            </span>
                          ) : null}
                        </p>
                        <p
                          id={`portal-access-${id}`}
                          className="mt-0.5 text-xs leading-5 text-sn-label3"
                        >
                          {t(`portal_desk.access.feature_desc.${id}`)}
                        </p>
                        {on && !feature.ready && NOT_READY[id] ? (
                          <p className="mt-1 text-xs leading-5 text-amber-700 dark:text-amber-300">
                            {t(NOT_READY[id])}
                          </p>
                        ) : null}
                        {id === "quota-resets" && feed && current.id === DEFAULT_ROLE ? (
                          <ResetFeedLine feed={feed} />
                        ) : null}
                      </div>
                      <ToggleSwitch
                        checked={on}
                        disabled={!canWrite || saving}
                        onCheckedChange={set}
                        ariaLabel={name}
                        aria-describedby={`portal-access-${id}`}
                      />
                    </li>
                  );
                })}
              </ul>
              <p className="border-t border-sn-line pt-3 text-xs leading-5 text-sn-label3">
                {t("portal_desk.access.words_elsewhere")}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
