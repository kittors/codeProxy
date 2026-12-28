import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  AuthFileItem,
  IdentityFingerprintAccountDetail,
  IdentityFingerprintFieldSource,
} from "@code-proxy/api-client";
import { Button, CopyButton, EmptyState, Skeleton, confirmDialog } from "@code-proxy/ui";
import {
  formatIdentityProfileDisplay,
  formatOptionalDateText,
  formatOptionalValue,
} from "./modalHelpers";

type IdentityFingerprintFieldSection = "effective" | "learned" | "observed";

interface IdentityFingerprintFieldRow {
  id: string;
  section: IdentityFingerprintFieldSection;
  field: string;
  value: string;
  source: IdentityFingerprintFieldSource;
}

const IDENTITY_FINGERPRINT_SOURCE_ORDER: IdentityFingerprintFieldSource[] = [
  "learned",
  "preset",
  "builtin_default",
];

interface AuthFileDetailIdentityTabProps {
  detailFile: AuthFileItem;
  identityFingerprintDetail: IdentityFingerprintAccountDetail | null;
  identityFingerprintLoading: boolean;
  identityFingerprintSaving: boolean;
  identityFingerprintError: string | null;
  selectIdentityFingerprintProfile: (profileKey: string) => Promise<void>;
  useIdentityFingerprintCLIPreferred: () => Promise<void>;
  deleteIdentityFingerprintProfile: (profileKey: string) => Promise<void>;
  /** 没有写权限的人只看得到学到的指纹，换不了出站身份。 */
  canWrite?: boolean;
}

const hasMeaningfulValue = (value: unknown): boolean =>
  typeof value === "string" ? value.trim().length > 0 : value != null && value !== "";

/**
 * 账号详情「身份」Tab（纯正 Satin 重构）：
 * - 左栏彻底去除大片灰底与「灰套灰」选块，改用通透底色 + 1px 右边框分栏；
 * - 列表项采用极轻选中态 + 「小圆点 + 纯文本」状态标识，主副行智能去重；
 * - 右栏彻底砍掉冗余「分组」列与厚灰表头，改为轻量分组小节标题 + 纯净两列键值表，
 *   长 user-agent 完整换行绝不截断，支持安静一键复制。
 */
export function AuthFileDetailIdentityTab({
  detailFile,
  identityFingerprintDetail,
  identityFingerprintLoading,
  identityFingerprintSaving,
  identityFingerprintError,
  selectIdentityFingerprintProfile,
  useIdentityFingerprintCLIPreferred,
  deleteIdentityFingerprintProfile,
  canWrite = true,
}: AuthFileDetailIdentityTabProps) {
  const { t } = useTranslation();
  const [viewedIdentityProfileKey, setViewedIdentityProfileKey] = useState("");

  useEffect(() => {
    const profiles = identityFingerprintDetail?.profiles ?? [];
    if (profiles.length === 0) {
      setViewedIdentityProfileKey("");
      return;
    }
    setViewedIdentityProfileKey(
      identityFingerprintDetail?.selected_profile_key ?? profiles[0]?.summary.profile_key ?? "",
    );
  }, [
    detailFile.name,
    identityFingerprintDetail?.summary.account_key,
    identityFingerprintDetail?.summary.provider,
    identityFingerprintDetail?.profiles,
    identityFingerprintDetail?.selected_profile_key,
  ]);

  const accountSummary =
    identityFingerprintDetail?.summary ?? detailFile.identity_fingerprint_summary;
  if (!accountSummary) {
    return (
      <EmptyState
        fill
        title={t("auth_files.identity_fingerprint_empty")}
        description={t("auth_files.identity_fingerprint_empty_desc")}
      />
    );
  }

  const yesLabel = t("common.yes");
  const noLabel = t("common.no");
  const formatSource = (source: IdentityFingerprintFieldSource): string =>
    t(`auth_files.identity_fingerprint_source_${source}`);

  const profiles = identityFingerprintDetail?.profiles ?? [];
  const hasCodexProfiles = accountSummary.provider === "codex" && profiles.length > 0;
  const viewedProfile = hasCodexProfiles
    ? (profiles.find((profile) => profile.summary.profile_key === viewedIdentityProfileKey) ??
      profiles.find(
        (profile) =>
          profile.summary.profile_key === identityFingerprintDetail?.selected_profile_key,
      ) ??
      profiles[0])
    : null;
  const summary = viewedProfile?.summary ?? accountSummary;
  const effective = viewedProfile?.effective ?? identityFingerprintDetail?.effective;
  const learned = viewedProfile?.learned ?? identityFingerprintDetail?.learned;

  const viewedDisplay = formatIdentityProfileDisplay(
    summary.client_product,
    summary.client_variant,
    summary.profile_key,
  );
  const clientLabel = viewedDisplay.primary || summary.account_key;

  const effectiveRows: IdentityFingerprintFieldRow[] = Object.entries(effective?.fields ?? {})
    .map(([key, field]): IdentityFingerprintFieldRow => ({
      id: `effective:${key}`,
      section: "effective",
      field: key,
      value: field.value,
      source: field.source,
    }))
    .filter((row) => hasMeaningfulValue(row.value))
    .sort((left, right) => left.field.localeCompare(right.field));

  const learnedRows: IdentityFingerprintFieldRow[] = Object.entries(learned?.fields ?? {})
    .map(([key, value]): IdentityFingerprintFieldRow => ({
      id: `learned:${key}`,
      section: "learned",
      field: key,
      value,
      source: "learned",
    }))
    .filter((row) => hasMeaningfulValue(row.value))
    .sort((left, right) => left.field.localeCompare(right.field));

  const observedHeaderRows: IdentityFingerprintFieldRow[] = Object.entries(
    learned?.observed_headers ?? {},
  )
    .map(([key, value]): IdentityFingerprintFieldRow => ({
      id: `observed:${key}`,
      section: "observed",
      field: key,
      value,
      source: "learned",
    }))
    .filter((row) => hasMeaningfulValue(row.value))
    .sort((left, right) => left.field.localeCompare(right.field));

  const rawFieldSections: Array<{
    key: IdentityFingerprintFieldSection;
    title: string;
    rows: IdentityFingerprintFieldRow[];
    showSource: boolean;
  }> = [
    {
      key: "effective",
      title: t("auth_files.identity_fingerprint_effective_fields"),
      rows: effectiveRows,
      showSource: true,
    },
    {
      key: "learned",
      title: t("auth_files.identity_fingerprint_learned_fields"),
      rows: learnedRows,
      showSource: false,
    },
    {
      key: "observed",
      title: t("auth_files.identity_fingerprint_observed_headers"),
      rows: observedHeaderRows,
      showSource: false,
    },
  ];
  const fieldSections = rawFieldSections.filter((section) => section.rows.length > 0);

  const totalFieldCount = effectiveRows.length + learnedRows.length + observedHeaderRows.length;
  const selectedProfileKey = identityFingerprintDetail?.selected_profile_key ?? "";
  const outboundProfile = profiles.find(
    (profile) => profile.summary.profile_key === selectedProfileKey,
  );
  const outboundLabel = outboundProfile
    ? formatIdentityProfileDisplay(
        outboundProfile.summary.client_product,
        outboundProfile.summary.client_variant,
        outboundProfile.summary.profile_key,
      ).primary
    : formatIdentityProfileDisplay(
        accountSummary.client_product,
        accountSummary.client_variant,
        accountSummary.profile_key,
      ).primary;

  const viewedProfileSelectable = viewedProfile?.selectable !== false;
  const isViewedProfileSelected =
    Boolean(summary.profile_key) && summary.profile_key === selectedProfileKey;
  const selectionReason = identityFingerprintDetail?.selection_reason
    ? t(`auth_files.identity_selection_reason_${identityFingerprintDetail.selection_reason}`)
    : null;
  const isCliPreferred = identityFingerprintDetail?.policy?.strategy === "cli_preferred";

  const deleteViewedProfile = async () => {
    const profileKey = summary.profile_key;
    if (!profileKey) return;
    const confirmed = await confirmDialog({
      title: t("auth_files.identity_profile_delete_title"),
      description: t("auth_files.identity_profile_delete_confirm", { profile: clientLabel }),
      confirmText: t("common.delete"),
    });
    if (confirmed) await deleteIdentityFingerprintProfile(profileKey);
  };

  const metadataItems = [
    {
      label: t("auth_files.identity_fingerprint_auth_subject"),
      value: formatOptionalValue(summary.auth_subject_id, yesLabel, noLabel),
      mono: true,
    },
    {
      label: t("auth_files.identity_fingerprint_version"),
      value: formatOptionalValue(summary.version, yesLabel, noLabel),
      mono: true,
    },
    {
      label: t("auth_files.identity_fingerprint_updated_at"),
      value: formatOptionalDateText(summary.updated_at),
      mono: false,
    },
    {
      label: t("auth_files.identity_fingerprint_last_seen_at"),
      value: formatOptionalDateText(summary.last_seen_at),
      mono: false,
    },
  ].filter((item): item is { label: string; value: string; mono: boolean } => Boolean(item.value));

  const countParts = [
    `${t("auth_files.identity_fingerprint_effective_count")} ${summary.effective_fields}`,
    `${t("auth_files.identity_fingerprint_learned_count")} ${summary.learned_fields}`,
    ...IDENTITY_FINGERPRINT_SOURCE_ORDER.filter((source) => (summary.source_counts?.[source] ?? 0) > 0).map(
      (source) => `${formatSource(source)} ${summary.source_counts?.[source] ?? 0}`,
    ),
  ];

  const accountSubtitle = [
    formatOptionalValue(summary.provider, yesLabel, noLabel),
    formatOptionalValue(summary.account_key, yesLabel, noLabel),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="min-h-0 lg:flex lg:h-full lg:flex-col lg:overflow-hidden"
      data-testid="auth-file-identity-fingerprint"
    >
      <div className="grid min-w-0 gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[18.5rem_minmax(0,1fr)] lg:grid-rows-1 lg:overflow-hidden">
        {/* 左栏：通透底色 + 1px 右分割线，零灰块套娃 */}
        <aside
          className="min-w-0 pb-6 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-r lg:border-sn-line lg:pr-5"
          data-testid="auth-file-identity-summary"
        >
          {hasCodexProfiles ? (
            <div className="space-y-4" data-testid="auth-file-identity-profiles">
              <div className="border-b border-sn-line pb-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-sn-label3">
                    {t("auth_files.identity_outbound_strategy")}
                  </p>
                  <Button
                    variant={isCliPreferred ? "secondary" : "ghost"}
                    size="xs"
                    disabled={identityFingerprintSaving || !canWrite}
                    onClick={() => void useIdentityFingerprintCLIPreferred()}
                  >
                    {isCliPreferred ? (
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-sn-success"
                      />
                    ) : null}
                    {t("auth_files.identity_strategy_cli_preferred")}
                  </Button>
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  {outboundLabel ? (
                    <p className="flex min-w-0 items-baseline justify-between gap-2">
                      <span className="shrink-0 text-sn-label3">
                        {t("auth_files.identity_current_outbound")}
                      </span>
                      <span className="min-w-0 truncate font-medium text-sn-label">
                        {outboundLabel}
                      </span>
                    </p>
                  ) : null}
                  {selectionReason ? (
                    <p className="flex min-w-0 items-baseline justify-between gap-2">
                      <span className="shrink-0 text-sn-label3">
                        {t("auth_files.identity_selection_reason")}
                      </span>
                      <span className="min-w-0 truncate text-sn-label2">{selectionReason}</span>
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-sn-label3">
                    {t("auth_files.identity_profiles")}
                  </p>
                  <span className="text-xs tabular-nums text-sn-label3">{profiles.length}</span>
                </div>
                <div className="space-y-1">
                  {profiles.map((profile) => {
                    const profileKey = profile.summary.profile_key ?? "";
                    const outbound = profileKey !== "" && profileKey === selectedProfileKey;
                    const viewed = profileKey !== "" && profileKey === summary.profile_key;
                    const display = formatIdentityProfileDisplay(
                      profile.summary.client_product,
                      profile.summary.client_variant,
                      profileKey,
                    );
                    const versionText = formatOptionalValue(
                      profile.summary.version,
                      yesLabel,
                      noLabel,
                    );
                    const lastSeenText = formatOptionalDateText(profile.summary.last_seen_at);
                    const metaLine = [versionText, lastSeenText].filter(Boolean).join(" · ");

                    return (
                      <button
                        key={profileKey || display.primary}
                        type="button"
                        aria-pressed={viewed}
                        className={[
                          "w-full rounded-lg px-2 py-2 text-left transition-colors",
                          viewed
                            ? "bg-sn-hover ring-1 ring-inset ring-sn-line"
                            : "bg-transparent hover:bg-sn-hover/70",
                        ].join(" ")}
                        onClick={() => setViewedIdentityProfileKey(profileKey)}
                        data-testid={`identity-profile-${profileKey}`}
                      >
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p
                              className={[
                                "break-words text-sm font-medium leading-snug",
                                viewed ? "text-sn-label" : "text-sn-label2",
                              ].join(" ")}
                            >
                              {display.primary}
                            </p>
                            {display.secondary ? (
                              <p className="mt-0.5 break-all font-mono text-2xs text-sn-label3">
                                {display.secondary}
                              </p>
                            ) : null}
                          </div>
                          {outbound ? (
                            <span className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-2xs font-medium text-sn-success">
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-sn-success"
                              />
                              {t("auth_files.identity_outbound_active")}
                            </span>
                          ) : profile.selectable === false ? (
                            <span className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-2xs font-medium text-sn-warning">
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-sn-warning"
                              />
                              {t("auth_files.identity_profile_observe_only")}
                            </span>
                          ) : null}
                        </div>
                        {metaLine ? (
                          <p className="mt-1 truncate text-2xs tabular-nums text-sn-label3">
                            {metaLine}
                          </p>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={canWrite ? "flex flex-wrap items-center gap-2 pt-1" : "hidden"}>
                <Button
                  variant={isViewedProfileSelected ? "secondary" : "primary"}
                  size="xs"
                  disabled={
                    identityFingerprintSaving ||
                    isViewedProfileSelected ||
                    !viewedProfileSelectable ||
                    !summary.profile_key
                  }
                  onClick={() =>
                    summary.profile_key
                      ? void selectIdentityFingerprintProfile(summary.profile_key)
                      : undefined
                  }
                >
                  {isViewedProfileSelected
                    ? t("auth_files.identity_outbound_active")
                    : t("auth_files.identity_set_outbound")}
                </Button>
                <Button
                  variant="ghost-danger"
                  size="xs"
                  disabled={identityFingerprintSaving || !summary.profile_key}
                  onClick={() => void deleteViewedProfile()}
                >
                  {t("auth_files.identity_clear_profile")}
                </Button>
              </div>
            </div>
          ) : null}

          <div className={hasCodexProfiles ? "mt-5 border-t border-sn-line pt-4" : ""}>
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <p className="min-w-0 break-words text-sm font-medium text-sn-label">
                {clientLabel}
              </p>
              <span className="shrink-0 text-2xs font-medium text-sn-label3">
                {formatSource(summary.primary_source)}
              </span>
            </div>
            {accountSubtitle ? (
              <p className="mt-0.5 min-w-0 break-all font-mono text-2xs text-sn-label3">
                {accountSubtitle}
              </p>
            ) : null}

            {metadataItems.length > 0 ? (
              <dl className="mt-3 grid grid-cols-1 gap-y-2 sm:grid-cols-2 sm:gap-x-4 lg:grid-cols-1">
                {metadataItems.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <dt className="text-2xs text-sn-label3">{item.label}</dt>
                    <dd
                      className={[
                        "mt-0.5 min-w-0 break-words text-xs text-sn-label",
                        item.mono ? "font-mono" : "tabular-nums",
                      ].join(" ")}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <p className="mt-3 text-2xs leading-5 tabular-nums text-sn-label3">
              {countParts.join(" · ")}
            </p>
          </div>
        </aside>

        {/* 右栏：轻量分组小节 + 纯净两列键值表，无「分组」列、无厚灰表头、完整换行零截断 */}
        <section
          className="flex min-w-0 flex-col lg:min-h-0 lg:overflow-hidden"
          data-testid="auth-file-identity-fields"
        >
          {identityFingerprintLoading && !identityFingerprintDetail ? (
            <div
              className="space-y-4"
              data-testid="auth-file-identity-loading"
              aria-busy="true"
              aria-hidden="true"
            >
              <Skeleton className="block h-4 w-28" rounded="sm" />
              <div className="divide-y divide-sn-line border-t border-sn-line">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-[10rem_minmax(0,1fr)] gap-4 py-2"
                  >
                    <Skeleton className="block h-3.5 w-24" rounded="sm" />
                    <Skeleton className="block h-3.5 w-4/5" rounded="sm" />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {identityFingerprintError ? (
            <EmptyState
              fill
              title={t("auth_files.identity_fingerprint_loading_failed")}
              description={identityFingerprintError}
            />
          ) : null}

          {identityFingerprintDetail ? (
            <>
              <div className="flex min-w-0 shrink-0 items-baseline justify-between gap-3 pb-3">
                <h3 className="text-sm font-semibold text-sn-label">
                  {t("auth_files.identity_fingerprint_title")}
                </h3>
                <span className="text-xs tabular-nums text-sn-label3">{totalFieldCount}</span>
              </div>

              {fieldSections.length === 0 ? (
                <EmptyState fill title={t("auth_files.identity_fingerprint_no_fields")} />
              ) : (
                <div
                  className="min-h-0 flex-1 space-y-7 pb-6 lg:overflow-y-auto lg:overscroll-contain lg:pr-1"
                  data-testid="auth-file-identity-kv-scroll"
                >
                  {fieldSections.map((section) => (
                    <div
                      key={section.key}
                      className="min-w-0"
                      data-testid={`identity-fields-section-${section.key}`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-sn-line pb-2">
                        <h4 className="text-xs font-semibold text-sn-label2">{section.title}</h4>
                        <span className="text-xs tabular-nums text-sn-label3">
                          {section.rows.length}
                        </span>
                      </div>

                      <dl className="divide-y divide-sn-line">
                        {section.rows.map((row) => (
                          <div
                            key={row.id}
                            className="group grid grid-cols-1 gap-x-4 gap-y-1 py-2 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-start"
                          >
                            <dt className="min-w-0 break-words font-mono text-xs font-medium text-sn-label2">
                              {row.field}
                            </dt>
                            <dd className="flex min-w-0 items-start justify-between gap-2">
                              <span
                                data-identity-field-value={row.field}
                                className="min-w-0 flex-1 select-text break-words [overflow-wrap:anywhere] font-mono text-xs leading-5 text-sn-label"
                              >
                                {row.value}
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5">
                                {section.showSource ? (
                                  <span className="text-2xs whitespace-nowrap text-sn-label3">
                                    {formatSource(row.source)}
                                  </span>
                                ) : null}
                                <CopyButton
                                  value={row.value}
                                  label={t("auth_files.detail_copy_value")}
                                  className="opacity-45 transition-opacity hover:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                                />
                              </span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
