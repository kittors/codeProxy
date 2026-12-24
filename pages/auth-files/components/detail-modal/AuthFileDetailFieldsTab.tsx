import { useEffect, useState, type ComponentProps, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import type { AuthFileItem } from "@code-proxy/api-client";
import type { ProxyPoolEntry } from "@code-proxy/api-client/endpoints/proxies";
import { Checkbox, EmptyState, Select, TextInput, ToggleSwitch } from "@code-proxy/ui";
import { ModerationProfileSelect } from "@features/content-moderation";
import { ProxyPoolSelect, ProxyUrlInput } from "@features/proxy-pool";
import {
  normalizeProviderKey,
  resolveClaudeOAuthHealth,
  resolveFileType,
  type ChannelEditorState,
  type ClaudeOAuthHealthWindow,
  type CodexImageGenerationBridgeEditorState,
  type CodexOAuthAdmissionEditorState,
  type PrefixProxyEditorState,
  type XAIEndpointEditorState,
} from "@code-proxy/domain";
import { AuthFileSchedulingFields } from "../AuthFileSchedulingFields";
import { AuthFileSubscriptionFields } from "../AuthFileSubscriptionFields";
import { CodexImageGenerationBridgePanel } from "../CodexImageGenerationBridgePanel";
import { FieldsTabSkeleton } from "./FieldsTabSkeleton";
import { ModalSettingRow, ModalSettingSection } from "./ModalSettingLayout";
import {
  formatOptionalDateText,
  formatOptionalPercent,
  formatOptionalValue,
} from "./modalHelpers";

interface AuthFileDetailFieldsTabProps {
  detailFile: AuthFileItem;
  moderationCanRead: boolean;
  moderationCanWrite: boolean;
  proxyPoolEntries: ProxyPoolEntry[];
  proxyCheckState: ComponentProps<typeof ProxyPoolSelect>["checkState"];
  prefixProxyEditor: PrefixProxyEditorState;
  setPrefixProxyEditor: Dispatch<SetStateAction<PrefixProxyEditorState>>;
  canRenameChannel: boolean;
  channelLabelValue: string;
  channelEditor: ChannelEditorState;
  setChannelEditor: Dispatch<SetStateAction<ChannelEditorState>>;
  codexOAuthAdmissionEditor: CodexOAuthAdmissionEditorState;
  setCodexOAuthAdmissionEditor: Dispatch<SetStateAction<CodexOAuthAdmissionEditorState>>;
  codexImageGenerationBridgeEditor: CodexImageGenerationBridgeEditorState;
  setCodexImageGenerationBridgeEditor: Dispatch<
    SetStateAction<CodexImageGenerationBridgeEditorState>
  >;
  xaiEndpointEditor: XAIEndpointEditorState;
  setXAIEndpointEditor: Dispatch<SetStateAction<XAIEndpointEditorState>>;
}

/**
 * 账号详情「字段」Tab（纯正 Satin 设置流重构）：
 * - 拆除全部大灰套娃卡片与重复「已启用/已禁用」胶囊，上下配置浑然一体；
 * - 统一左右对齐设置行 + 紧凑定宽控件（彻底消除 800–920px 满宽面条下拉条）；
 * - 完整保留 ProxyPoolSelect 多行自适应（PR #1146）；
 * - 首次加载采用同构骨架屏（绝对禁止裸字「加载中...」）。
 */
export function AuthFileDetailFieldsTab({
  detailFile,
  moderationCanRead,
  moderationCanWrite,
  proxyPoolEntries,
  proxyCheckState,
  prefixProxyEditor,
  setPrefixProxyEditor,
  canRenameChannel,
  channelLabelValue,
  channelEditor,
  setChannelEditor,
  codexOAuthAdmissionEditor,
  setCodexOAuthAdmissionEditor,
  codexImageGenerationBridgeEditor,
  setCodexImageGenerationBridgeEditor,
  xaiEndpointEditor,
  setXAIEndpointEditor,
}: AuthFileDetailFieldsTabProps) {
  const { t } = useTranslation();
  const [admissionPresetsVisible, setAdmissionPresetsVisible] = useState(
    () =>
      codexOAuthAdmissionEditor.enabled ||
      codexOAuthAdmissionEditor.allowedClients.length > 0,
  );

  // 切换账号时重置预设区展开态；只要打开过开关或账号原本已有勾选预设，便保持展开，
  // 避免用户先关开关再取消最后一个预设勾选时从指尖下抽走控件；关闭且无已选预设时自然折叠释放空间。
  useEffect(() => {
    setAdmissionPresetsVisible(
      codexOAuthAdmissionEditor.enabled || codexOAuthAdmissionEditor.allowedClients.length > 0,
    );
  }, [detailFile.name, codexOAuthAdmissionEditor.fileName]);

  useEffect(() => {
    if (codexOAuthAdmissionEditor.enabled || codexOAuthAdmissionEditor.allowedClients.length > 0) {
      setAdmissionPresetsVisible(true);
    }
  }, [codexOAuthAdmissionEditor.allowedClients.length, codexOAuthAdmissionEditor.enabled]);

  if (prefixProxyEditor.loading) {
    return <FieldsTabSkeleton />;
  }

  const claudeOAuthHealth = resolveClaudeOAuthHealth(detailFile);
  const isCodex = normalizeProviderKey(resolveFileType(detailFile)) === "codex";
  const yesLabel = t("common.yes");
  const noLabel = t("common.no");

  const updateCodexAllowedClient = (clientId: string, checked: boolean) => {
    const normalizedId = clientId.trim().toLowerCase();
    if (!normalizedId) return;
    setCodexOAuthAdmissionEditor((prev) => {
      const current = new Set(prev.allowedClients.map((id) => id.trim().toLowerCase()));
      if (checked) {
        current.add(normalizedId);
      } else {
        current.delete(normalizedId);
      }
      const ordered = prev.availableAllowedClients
        .map((preset) => preset.id.trim().toLowerCase())
        .filter((id) => id && current.has(id));
      return { ...prev, allowedClients: ordered, error: null };
    });
  };

  const hasCapabilitiesSection =
    moderationCanRead ||
    xaiEndpointEditor.supported ||
    codexImageGenerationBridgeEditor.supported ||
    codexOAuthAdmissionEditor.supported;

  const showCodexAdmissionPresets =
    codexOAuthAdmissionEditor.enabled ||
    codexOAuthAdmissionEditor.allowedClients.length > 0 ||
    admissionPresetsVisible;

  const codexAdmissionDetailTooltip = [
    t("auth_files.codex_oauth_admission_desc"),
    t("auth_files.codex_oauth_admission_toggle_hint"),
    t("auth_files.codex_oauth_admission_auto_learning"),
    t("auth_files.codex_oauth_admission_fixed_presets"),
  ].join("\n\n");

  const renderHealthWindow = (label: string, windowData: ClaudeOAuthHealthWindow | undefined) => {
    const windowMetrics = [
      {
        label: t("auth_files.claude_oauth_health_window_status"),
        value: formatOptionalValue(windowData?.status, yesLabel, noLabel),
      },
      {
        label: t("auth_files.claude_oauth_health_window_reset"),
        value: formatOptionalDateText(windowData?.reset_at),
      },
      {
        label: t("auth_files.claude_oauth_health_window_utilization"),
        value: formatOptionalPercent(windowData?.utilization),
      },
      {
        label: t("auth_files.claude_oauth_health_window_exceeded"),
        value: formatOptionalValue(windowData?.exceeded, yesLabel, noLabel),
      },
    ].filter((item): item is { label: string; value: string } => Boolean(item.value));

    if (windowMetrics.length === 0) return null;

    return (
      <div className="min-w-0 rounded-lg border border-sn-line px-3 py-3">
        <p className="text-xs font-semibold text-sn-label">{label}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
          {windowMetrics.map((metric) => (
            <div key={metric.label} className="min-w-0">
              <dt className="text-2xs text-sn-label3">{metric.label}</dt>
              <dd className="mt-0.5 min-w-0 break-words font-mono text-xs text-sn-label">
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    );
  };

  const healthMetrics = claudeOAuthHealth
    ? [
        {
          label: t("auth_files.claude_oauth_health_status_label"),
          value: formatOptionalValue(claudeOAuthHealth.status, yesLabel, noLabel),
        },
        {
          label: t("auth_files.claude_oauth_health_refresh_available"),
          value: formatOptionalValue(claudeOAuthHealth.refresh_available, yesLabel, noLabel),
        },
        {
          label: t("auth_files.claude_oauth_health_last_runtime"),
          value:
            [
              formatOptionalValue(claudeOAuthHealth.last_runtime_status, yesLabel, noLabel),
              formatOptionalDateText(claudeOAuthHealth.last_runtime_at),
            ]
              .filter(Boolean)
              .join(" · ") || null,
        },
        {
          label: t("auth_files.claude_oauth_health_last_refresh"),
          value: formatOptionalDateText(claudeOAuthHealth.last_refresh_at),
        },
        {
          label: t("auth_files.claude_oauth_health_temporary_until"),
          value: formatOptionalDateText(claudeOAuthHealth.temporary_unschedulable_until),
        },
        {
          label: t("auth_files.claude_oauth_health_temporary_reason"),
          value: formatOptionalValue(
            claudeOAuthHealth.temporary_unschedulable_reason,
            yesLabel,
            noLabel,
          ),
        },
        {
          label: t("auth_files.claude_oauth_health_last_401"),
          value:
            [
              formatOptionalDateText(claudeOAuthHealth.last_401_at),
              formatOptionalValue(claudeOAuthHealth.last_401_message, yesLabel, noLabel),
            ]
              .filter(Boolean)
              .join(" · ") || null,
        },
        {
          label: t("auth_files.claude_oauth_health_egress"),
          value: formatOptionalValue(claudeOAuthHealth.runtime_profile?.egress, yesLabel, noLabel),
        },
        {
          label: t("auth_files.claude_oauth_health_runtime_name"),
          value: formatOptionalValue(claudeOAuthHealth.runtime_profile?.name, yesLabel, noLabel),
        },
        {
          label: t("auth_files.claude_oauth_health_runtime_identity"),
          value: formatOptionalValue(
            claudeOAuthHealth.runtime_profile?.identity_fingerprint,
            yesLabel,
            noLabel,
          ),
        },
        {
          label: t("auth_files.claude_oauth_health_runtime_transport"),
          value: formatOptionalValue(
            claudeOAuthHealth.runtime_profile?.transport,
            yesLabel,
            noLabel,
          ),
        },
        {
          label: t("auth_files.claude_oauth_health_updated_at"),
          value: formatOptionalDateText(claudeOAuthHealth.updated_at),
        },
      ].filter((item): item is { label: string; value: string } => Boolean(item.value))
    : [];

  return (
    <div className="space-y-6 pb-6" data-testid="auth-file-fields-grid">
      {hasCapabilitiesSection ? (
        <ModalSettingSection title={t("auth_files.detail_fields_section_capabilities")}>
          {moderationCanRead ? (
            <div className="py-3">
              <ModerationProfileSelect
                layout="inline"
                canRead={moderationCanRead}
                canWrite={moderationCanWrite}
                channelType="auth_file"
                channelId={String(detailFile.id ?? "")}
                label={t("content_moderation.auth_file_profile_label")}
                hint={t("content_moderation.auth_file_profile_hint")}
              />
            </div>
          ) : null}

          {xaiEndpointEditor.supported ? (
            <ModalSettingRow
              testId="xai-endpoint-panel"
              label={t("auth_files.xai_endpoint_title")}
              description={t(
                xaiEndpointEditor.usingApi
                  ? "auth_files.xai_endpoint_api_hint"
                  : "auth_files.xai_endpoint_build_hint",
              )}
              infoTooltip={t("auth_files.xai_endpoint_desc")}
              error={xaiEndpointEditor.error}
              controlWidth="md"
              control={
                <Select
                  value={xaiEndpointEditor.usingApi ? "api" : "build"}
                  onChange={(value) =>
                    setXAIEndpointEditor((prev) => ({
                      ...prev,
                      usingApi: value === "api",
                      error: null,
                    }))
                  }
                  options={[
                    { value: "build", label: t("auth_files.xai_endpoint_build") },
                    { value: "api", label: t("auth_files.xai_endpoint_api") },
                  ]}
                  aria-label={t("auth_files.xai_endpoint_mode")}
                  disabled={xaiEndpointEditor.saving}
                  className="w-full"
                />
              }
            />
          ) : null}

          <CodexImageGenerationBridgePanel
            editor={codexImageGenerationBridgeEditor}
            setEditor={setCodexImageGenerationBridgeEditor}
          />

          {codexOAuthAdmissionEditor.supported ? (
            <div className="min-w-0" data-testid="codex-oauth-admission-panel">
              <ModalSettingRow
                label={t("auth_files.codex_oauth_admission_title")}
                description={t("auth_files.codex_oauth_admission_short")}
                infoTooltip={codexAdmissionDetailTooltip}
                error={codexOAuthAdmissionEditor.error}
                controlWidth="auto"
                control={
                  <div data-testid="codex-oauth-admission-toggle">
                    <ToggleSwitch
                      checked={codexOAuthAdmissionEditor.enabled}
                      onCheckedChange={(checked) => {
                        setCodexOAuthAdmissionEditor((prev) => ({
                          ...prev,
                          enabled: checked,
                          error: null,
                        }));
                        if (checked) {
                          setAdmissionPresetsVisible(true);
                        } else if (codexOAuthAdmissionEditor.allowedClients.length === 0) {
                          setAdmissionPresetsVisible(false);
                        }
                      }}
                      disabled={codexOAuthAdmissionEditor.saving}
                      ariaLabel={t("auth_files.codex_oauth_admission_toggle")}
                    />
                  </div>
                }
              >
                {showCodexAdmissionPresets ? (
                  <div
                    className={[
                      "border-t border-sn-line/70 pt-3 pl-4 transition-opacity",
                      codexOAuthAdmissionEditor.enabled ? "opacity-100" : "opacity-60",
                    ].join(" ")}
                  >
                    <p className="text-xs font-medium text-sn-label2">
                      {t("auth_files.codex_oauth_admission_allowed_clients")}
                    </p>
                    <p className="mt-0.5 text-xs text-sn-label3">
                      {t("auth_files.codex_oauth_admission_allowed_clients_hint")}
                    </p>
                    {codexOAuthAdmissionEditor.availableAllowedClients.length > 0 ? (
                      <div className="mt-2 space-y-1">
                        {codexOAuthAdmissionEditor.availableAllowedClients.map((preset) => (
                          <label
                            key={preset.id}
                            className="-mx-2 grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-sn-hover"
                          >
                            <span className="flex h-5 shrink-0 items-center">
                              <Checkbox
                                checked={codexOAuthAdmissionEditor.allowedClients.includes(preset.id)}
                                disabled={codexOAuthAdmissionEditor.saving}
                                onCheckedChange={(checked) =>
                                  updateCodexAllowedClient(preset.id, checked)
                                }
                                data-testid={`codex-oauth-admission-preset-${preset.id}`}
                              />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm leading-5 font-medium text-sn-label">
                                {preset.label}
                              </span>
                              {preset.description ? (
                                <span className="mt-0.5 block text-xs leading-5 text-sn-label3">
                                  {preset.description}
                                </span>
                              ) : null}
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-sn-label3">
                        {t("auth_files.codex_oauth_admission_no_allowed_clients")}
                      </p>
                    )}
                  </div>
                ) : null}
              </ModalSettingRow>
            </div>
          ) : null}
        </ModalSettingSection>
      ) : null}

      {canRenameChannel || prefixProxyEditor.json ? (
        <ModalSettingSection title={t("auth_files.detail_fields_section_routing")}>
          {canRenameChannel ? (
            <ModalSettingRow
              label={t("auth_files.channel_name_label")}
              htmlFor="auth-file-channel-name"
              description={channelEditor.error ? undefined : t("auth_files.channel_name_hint")}
              error={channelEditor.error}
              controlWidth="md"
              control={
                <TextInput
                  id="auth-file-channel-name"
                  value={channelLabelValue}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setChannelEditor((prev) => ({
                      ...prev,
                      fileName: detailFile.name,
                      label: value,
                      error: null,
                    }));
                  }}
                  placeholder={t("auth_files.channel_name_placeholder")}
                  className="w-full"
                />
              }
            />
          ) : null}

          {prefixProxyEditor.json ? (
            <>
              <ModalSettingRow
                label={t("auth_files.prefix_label")}
                htmlFor="auth-file-prefix"
                description={t("auth_files.leave_empty_prefix")}
                controlWidth="md"
                control={
                  <TextInput
                    id="auth-file-prefix"
                    value={prefixProxyEditor.prefix}
                    onChange={(e) => {
                      const value = e.currentTarget.value;
                      setPrefixProxyEditor((prev) => ({
                        ...prev,
                        prefix: value,
                      }));
                    }}
                    placeholder={t("auth_files.prefix_placeholder")}
                    className="w-full"
                  />
                }
              />

              <ModalSettingRow
                label={t("auth_files.proxy_id_label")}
                description={t("auth_files.leave_empty_proxy_id")}
                controlWidth="lg"
                control={
                  <ProxyPoolSelect
                    value={prefixProxyEditor.proxyId}
                    entries={proxyPoolEntries}
                    onChange={(value) =>
                      setPrefixProxyEditor((prev) => ({
                        ...prev,
                        proxyId: value,
                      }))
                    }
                    ariaLabel={t("auth_files.proxy_id_label")}
                    checkState={proxyCheckState}
                    showDetails
                  />
                }
              />

              <div className="py-3" data-testid="auth-file-proxy-url-row">
                <ProxyUrlInput
                  layout="inline"
                  collapsible
                  label={t("auth_files.proxy_url_label")}
                  description={t("auth_files.proxy_url_fallback_hint")}
                  value={prefixProxyEditor.proxyUrl}
                  onChange={(proxyUrl) =>
                    setPrefixProxyEditor((prev) => ({ ...prev, proxyUrl }))
                  }
                />
              </div>

              <AuthFileSubscriptionFields
                file={detailFile}
                editor={prefixProxyEditor}
                setEditor={setPrefixProxyEditor}
              />
            </>
          ) : null}
        </ModalSettingSection>
      ) : null}

      {prefixProxyEditor.json ? (
        <ModalSettingSection title={t("auth_files.detail_fields_section_scheduling")}>
          <AuthFileSchedulingFields
            editor={prefixProxyEditor}
            setEditor={setPrefixProxyEditor}
          />

          {isCodex ? (
            <>
              <ModalSettingRow
                label={t("auth_files.codex_convergence_mode_label")}
                description={t("auth_files.codex_convergence_mode_hint")}
                controlWidth="md"
                control={
                  <Select
                    value={prefixProxyEditor.codexConvergenceMode}
                    onChange={(value) =>
                      setPrefixProxyEditor((prev) => ({
                        ...prev,
                        codexConvergenceMode: value,
                      }))
                    }
                    options={[
                      { value: "", label: t("auth_files.codex_convergence_mode_inherited") },
                      { value: "device", label: t("auth_files.codex_convergence_mode_device") },
                      { value: "off", label: t("auth_files.codex_convergence_mode_off") },
                      { value: "session", label: t("auth_files.codex_convergence_mode_session") },
                      { value: "full", label: t("auth_files.codex_convergence_mode_full") },
                    ]}
                    aria-label={t("auth_files.codex_convergence_mode_label")}
                    className="w-full"
                  />
                }
              />

              <ModalSettingRow
                label={t("auth_files.codex_service_tier_label")}
                description={t("auth_files.codex_service_tier_hint")}
                controlWidth="md"
                control={
                  <Select
                    value={prefixProxyEditor.codexServiceTier}
                    onChange={(value) =>
                      setPrefixProxyEditor((prev) => ({
                        ...prev,
                        codexServiceTier: value,
                      }))
                    }
                    options={[
                      { value: "", label: t("auth_files.codex_service_tier_default") },
                      { value: "pass", label: t("auth_files.codex_service_tier_pass") },
                      { value: "priority", label: t("auth_files.codex_service_tier_priority") },
                      { value: "ultrafast", label: t("auth_files.codex_service_tier_ultrafast") },
                      { value: "flex", label: t("auth_files.codex_service_tier_flex") },
                      { value: "drop", label: t("auth_files.codex_service_tier_drop") },
                    ]}
                    aria-label={t("auth_files.codex_service_tier_label")}
                    className="w-full"
                  />
                }
              />
            </>
          ) : null}
        </ModalSettingSection>
      ) : (
        <EmptyState
          title={t("auth_files_page.cannot_edit")}
          description={prefixProxyEditor.error || t("auth_files.unknown_error")}
        />
      )}

      {claudeOAuthHealth ? (
        <ModalSettingSection
          testId="claude-oauth-health-panel"
          title={t("auth_files.claude_oauth_health_title")}
          action={
            claudeOAuthHealth.status ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sn-warning">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-sn-warning" />
                {claudeOAuthHealth.status}
              </span>
            ) : undefined
          }
        >
          <div className="space-y-4 py-3">
            <p className="text-xs text-sn-label3">{t("auth_files.claude_oauth_health_desc")}</p>
            {healthMetrics.length > 0 ? (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                {healthMetrics.map((metric) => (
                  <div key={metric.label} className="min-w-0">
                    <dt className="text-2xs text-sn-label3">{metric.label}</dt>
                    <dd className="mt-0.5 min-w-0 break-words font-mono text-xs text-sn-label">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {claudeOAuthHealth.windows?.five_hour || claudeOAuthHealth.windows?.seven_day ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {renderHealthWindow(
                  t("auth_files.claude_oauth_health_window_5h"),
                  claudeOAuthHealth.windows?.five_hour,
                )}
                {renderHealthWindow(
                  t("auth_files.claude_oauth_health_window_7d"),
                  claudeOAuthHealth.windows?.seven_day,
                )}
              </div>
            ) : null}
          </div>
        </ModalSettingSection>
      ) : null}
    </div>
  );
}
