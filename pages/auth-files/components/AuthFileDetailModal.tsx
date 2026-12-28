import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useTranslation } from "react-i18next";
import { Download } from "@code-proxy/ui/icons";
import type { AuthFileTrendResponse } from "@code-proxy/api-client/endpoints/usage";
import type {
  AuthFileItem,
  IdentityFingerprintAccountDetail,
} from "@code-proxy/api-client";
import type { ProxyPoolEntry } from "@code-proxy/api-client/endpoints/proxies";
import { VendorIcon } from "@code-proxy/assets";
import { Button, EmptyState, Modal, ScrollFade, Tabs, TabsList, TabsTrigger } from "@code-proxy/ui";
import { useAuthFilePermissions } from "../hooks/useAuthFilePermissions";
import { AuthFilePlanBadge } from "./AuthFilePlanBadge";
import { AuthFileStatusAlert } from "./AuthFileStatusAlert";
import { AuthFileDetailFieldsTab } from "./detail-modal/AuthFileDetailFieldsTab";
import { AuthFileDetailIdentityTab } from "./detail-modal/AuthFileDetailIdentityTab";
import { AuthFileDetailModelsTab } from "./detail-modal/AuthFileDetailModelsTab";
import {
  AuthFileDetailUsageTab,
  type DetailTrendWindow,
} from "./detail-modal/AuthFileDetailUsageTab";
import { useProxyPoolChecks } from "@features/proxy-pool";
import { useModerationPermissions } from "@app/providers/useModerationPermissions";
import {
  canRenameAuthFileChannel,
  formatPlanBadgeLabel,
  getActiveCacheTenantId,
  normalizeProviderKey,
  readAuthFileChannelName,
  readAuthFilesDataCache,
  resolveAuthFileDisplayName,
  resolveAuthFileDisplayPlanType,
  resolveAuthFilePlanType,
  resolveFileType,
  shouldShowAuthFilePlanBadge,
  type AuthFileModelItem,
  type AuthFileModelOwnerGroup,
  type ChannelEditorState,
  type CodexImageGenerationBridgeEditorState,
  type CodexOAuthAdmissionEditorState,
  type PrefixProxyEditorState,
  type XAIEndpointEditorState,
} from "@code-proxy/domain";
import type { QuotaState } from "@features/quota-preview/quota-helpers";

type DetailTab = "usage" | "identity" | "fields" | "models";

interface AuthFileDetailModalProps {
  open: boolean;
  detailFile: AuthFileItem | null;
  detailLoading: boolean;
  downloadAuthFile: (file: AuthFileItem) => Promise<void>;
  detailTab: DetailTab;
  setDetailOpen: Dispatch<SetStateAction<boolean>>;
  setDetailTab: Dispatch<SetStateAction<DetailTab>>;
  detailTrendWindow: DetailTrendWindow;
  setDetailTrendWindow: Dispatch<SetStateAction<DetailTrendWindow>>;
  detailTrend: AuthFileTrendResponse | null;
  detailTrendLoading: boolean;
  detailTrendError: string | null;
  identityFingerprintDetail: IdentityFingerprintAccountDetail | null;
  identityFingerprintLoading: boolean;
  identityFingerprintSaving: boolean;
  identityFingerprintError: string | null;
  selectIdentityFingerprintProfile: (profileKey: string) => Promise<void>;
  useIdentityFingerprintCLIPreferred: () => Promise<void>;
  deleteIdentityFingerprintProfile: (profileKey: string) => Promise<void>;
  refreshDetailTrend: (file?: AuthFileItem | null, options?: { silent?: boolean }) => Promise<void>;
  loadModelsForDetail: (file: AuthFileItem, options?: { force?: boolean }) => Promise<void>;
  loadModelOwnerGroups: (options?: { silent?: boolean }) => Promise<void>;
  modelsLoading: boolean;
  modelsError: string | null;
  modelsList: AuthFileModelItem[];
  modelsFileType: string;
  modelOwnerGroupsLoading: boolean;
  mappedModelOwnerGroup: AuthFileModelOwnerGroup | null;
  mappedModelOwnerValue: string;
  excluded: Record<string, string[]>;
  quotaState?: QuotaState | null;
  prefixProxyEditor: PrefixProxyEditorState;
  setPrefixProxyEditor: Dispatch<SetStateAction<PrefixProxyEditorState>>;
  prefixProxyDirty: boolean;
  savePrefixProxy: () => Promise<void>;
  proxyPoolEntries: ProxyPoolEntry[];
  channelEditor: ChannelEditorState;
  setChannelEditor: Dispatch<SetStateAction<ChannelEditorState>>;
  saveChannelEditor: () => Promise<boolean>;
  codexOAuthAdmissionEditor: CodexOAuthAdmissionEditorState;
  setCodexOAuthAdmissionEditor: Dispatch<SetStateAction<CodexOAuthAdmissionEditorState>>;
  codexOAuthAdmissionDirty: boolean;
  saveCodexOAuthAdmission: () => Promise<boolean>;
  codexImageGenerationBridgeEditor: CodexImageGenerationBridgeEditorState;
  setCodexImageGenerationBridgeEditor: Dispatch<
    SetStateAction<CodexImageGenerationBridgeEditorState>
  >;
  codexImageGenerationBridgeDirty: boolean;
  saveCodexImageGenerationBridge: () => Promise<boolean>;
  xaiEndpointEditor: XAIEndpointEditorState;
  setXAIEndpointEditor: Dispatch<SetStateAction<XAIEndpointEditorState>>;
  xaiEndpointDirty: boolean;
  saveXAIEndpoint: () => Promise<boolean>;
}

/**
 * AI 账号详情弹窗主壳层：
 * - 负责顶栏克制微标、通栏下划线 Tab 导航与跨 Tab 零跳动底栏；
 * - 四个 Tab 已拆分为独立高内聚模块（detail-modal/*），保持本文件精简且顶部状态告警槽位清晰。
 */
export function AuthFileDetailModal({
  open,
  detailFile,
  detailLoading,
  downloadAuthFile,
  detailTab,
  setDetailOpen,
  setDetailTab,
  detailTrendWindow,
  setDetailTrendWindow,
  detailTrend,
  detailTrendLoading,
  detailTrendError,
  identityFingerprintDetail,
  identityFingerprintLoading,
  identityFingerprintSaving,
  identityFingerprintError,
  selectIdentityFingerprintProfile,
  useIdentityFingerprintCLIPreferred,
  deleteIdentityFingerprintProfile,
  refreshDetailTrend,
  loadModelsForDetail,
  loadModelOwnerGroups,
  modelsLoading,
  modelsError,
  modelsList,
  modelsFileType,
  modelOwnerGroupsLoading,
  mappedModelOwnerGroup,
  mappedModelOwnerValue,
  excluded,
  quotaState = null,
  prefixProxyEditor,
  setPrefixProxyEditor,
  prefixProxyDirty,
  savePrefixProxy,
  proxyPoolEntries,
  channelEditor,
  setChannelEditor,
  saveChannelEditor,
  codexOAuthAdmissionEditor,
  setCodexOAuthAdmissionEditor,
  codexOAuthAdmissionDirty,
  saveCodexOAuthAdmission,
  codexImageGenerationBridgeEditor,
  setCodexImageGenerationBridgeEditor,
  codexImageGenerationBridgeDirty,
  saveCodexImageGenerationBridge,
  xaiEndpointEditor,
  setXAIEndpointEditor,
  xaiEndpointDirty,
  saveXAIEndpoint,
}: AuthFileDetailModalProps) {
  const { t } = useTranslation();
  const moderationPerms = useModerationPermissions();
  const { canWrite, canExport } = useAuthFilePermissions();
  const proxyCheckState = useProxyPoolChecks(proxyPoolEntries, open && detailTab === "fields");

  const usesMappedModelOwner = Boolean(mappedModelOwnerValue);
  const visibleModelsList = usesMappedModelOwner
    ? (mappedModelOwnerGroup?.models ?? [])
    : modelsList;
  const visibleModelsLoading = usesMappedModelOwner ? modelOwnerGroupsLoading : modelsLoading;
  const visibleModelsError = usesMappedModelOwner ? null : modelsError;

  const providerKey = normalizeProviderKey(modelsFileType);
  const detailProviderKey = detailFile ? normalizeProviderKey(resolveFileType(detailFile)) : "";
  const supportsUsageTrend = ["kimi", "codex", "xai", "claude", "anthropic", "antigravity"].includes(
    detailProviderKey,
  );
  const hasIdentityFingerprint = Boolean(detailFile?.identity_fingerprint_summary);

  const openedDetailFileRef = useRef<string | null>(null);
  const detailOpenCounterRef = useRef(0);
  const [detailOpenKey, setDetailOpenKey] = useState("");

  useLayoutEffect(() => {
    const fileName = open && detailFile ? detailFile.name : "";
    if (!fileName) {
      openedDetailFileRef.current = null;
      setDetailOpenKey("");
      return;
    }
    if (openedDetailFileRef.current === fileName) return;
    openedDetailFileRef.current = fileName;
    detailOpenCounterRef.current += 1;
    setDetailOpenKey(`${fileName}:${detailOpenCounterRef.current}`);
  }, [detailFile?.name, open]);

  const detailTitle = detailFile
    ? resolveAuthFileDisplayName(detailFile) || String(detailFile.name || "")
    : t("auth_files.view_auth_file");
  const detailBasePlanType = detailFile ? resolveAuthFilePlanType(detailFile, quotaState) : null;
  const detailPlanType = useMemo(() => {
    if (!detailFile) return null;
    const cachedPlan =
      readAuthFilesDataCache(getActiveCacheTenantId())?.displayPlanByFileName?.[detailFile.name] ??
      null;
    return resolveAuthFileDisplayPlanType(
      detailFile,
      quotaState,
      {
        cycleCostTotal: detailTrend?.cycle_cost_total ?? null,
        weeklyQuotaUsedPercent: detailTrend?.weekly_quota_used_percent ?? null,
      },
      cachedPlan ?? detailBasePlanType,
    );
  }, [
    detailBasePlanType,
    detailFile,
    detailTrend?.cycle_cost_total,
    detailTrend?.weekly_quota_used_percent,
    quotaState,
  ]);
  const detailPlanLabel = detailPlanType ? formatPlanBadgeLabel(detailPlanType) : "";
  const showDetailPlanBadge = detailFile
    ? shouldShowAuthFilePlanBadge(detailFile, detailBasePlanType)
    : false;

  const excludedModels = excluded[providerKey] ?? [];
  const canRenameChannel = detailFile ? canRenameAuthFileChannel(detailFile) : false;
  const channelBaseline = detailFile ? readAuthFileChannelName(detailFile) : "";
  const channelEditorMatchesFile = Boolean(
    detailFile && channelEditor.fileName === detailFile.name,
  );
  const channelLabelValue =
    canRenameChannel && channelEditorMatchesFile ? channelEditor.label : channelBaseline;
  const channelDirty =
    canRenameChannel && channelEditorMatchesFile && channelEditor.label.trim() !== channelBaseline;

  const hasUnsavedFieldChanges = Boolean(
    (prefixProxyDirty && prefixProxyEditor.json) ||
      channelDirty ||
      codexOAuthAdmissionDirty ||
      codexImageGenerationBridgeDirty ||
      xaiEndpointDirty,
  );
  const isFieldsSaving =
    prefixProxyEditor.saving ||
    channelEditor.saving ||
    codexOAuthAdmissionEditor.saving ||
    codexImageGenerationBridgeEditor.saving ||
    xaiEndpointEditor.saving;
  const saveFieldsDisabled =
    prefixProxyEditor.loading || isFieldsSaving || !hasUnsavedFieldChanges;

  const tabItems = useMemo<{ value: DetailTab; label: string }[]>(() => {
    const next: { value: DetailTab; label: string }[] = [];
    if (supportsUsageTrend) {
      next.push({ value: "usage", label: t("auth_files.detail_tab_usage") });
    }
    if (hasIdentityFingerprint) {
      next.push({ value: "identity", label: t("auth_files.detail_tab_identity") });
    }
    next.push({ value: "fields", label: t("auth_files.detail_tab_fields") });
    next.push({ value: "models", label: t("auth_files.detail_tab_models") });
    return next;
  }, [hasIdentityFingerprint, supportsUsageTrend, t]);

  const closeModal = () => {
    setDetailOpen(false);
    setDetailTab("fields");
  };

  const saveFields = async () => {
    if (channelDirty) {
      const saved = await saveChannelEditor();
      if (!saved) return;
    }
    if (codexOAuthAdmissionDirty) {
      const saved = await saveCodexOAuthAdmission();
      if (!saved) return;
    }
    if (codexImageGenerationBridgeDirty) {
      const saved = await saveCodexImageGenerationBridge();
      if (!saved) return;
    }
    if (xaiEndpointDirty) {
      const saved = await saveXAIEndpoint();
      if (!saved) return;
    }
    if (prefixProxyDirty) {
      await savePrefixProxy();
    }
  };

  const handleRefreshModels = () => {
    if (!detailFile) return;
    if (usesMappedModelOwner) {
      void loadModelOwnerGroups({ silent: true });
    } else {
      void loadModelsForDetail(detailFile, { force: true });
    }
  };

  return (
    <Modal
      open={open}
      title={detailTitle}
      titleAccessory={
        showDetailPlanBadge && detailPlanType && detailPlanLabel ? (
          <AuthFilePlanBadge
            provider={detailProviderKey}
            planType={detailPlanType}
            variant="subtle"
          />
        ) : undefined
      }
      icon={detailFile ? <VendorIcon modelId={String(detailFile.type ?? "")} size={20} /> : undefined}
      description={
        detailFile && detailFile.name !== detailTitle ? (
          <span className="font-mono text-xs text-sn-label3">{detailFile.name}</span>
        ) : undefined
      }
      size="xl"
      panelClassName="dark:!bg-[var(--sn-raised)] dark:[--sn-backdrop:var(--sn-raised)]"
      bodyHeightClassName="h-[min(684px,calc(100dvh-160px))]"
      bodyClassName="flex flex-col !overflow-hidden !pt-1"
      bodyTestId="auth-file-detail-body"
      onClose={closeModal}
      footer={
        <div
          className="flex w-full flex-wrap items-center justify-between gap-3"
          data-testid="auth-file-detail-footer"
        >
          <div className="flex items-center gap-2">
            {detailFile && canExport ? (
              <Button
                variant="secondary"
                onClick={() => void downloadAuthFile(detailFile)}
                disabled={detailLoading}
              >
                <Download size={14} />
                {t("auth_files.download")}
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {detailTab === "fields" && !prefixProxyEditor.loading && canWrite ? (
              <Button
                variant={hasUnsavedFieldChanges ? "primary" : "secondary"}
                onClick={() => void saveFields()}
                disabled={saveFieldsDisabled}
                loading={isFieldsSaving}
              >
                {t("auth_files.save")}
              </Button>
            ) : null}

            <Button variant="secondary" onClick={closeModal}>
              {t("auth_files.close")}
            </Button>
          </div>
        </div>
      }
    >
      {!detailFile ? (
        <EmptyState fill title={t("auth_files.view_auth_file")} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <AuthFileStatusAlert quotaState={quotaState} file={detailFile} />
          <Tabs value={detailTab} onValueChange={(next) => setDetailTab(next as DetailTab)}>
            <TabsList aria-label={detailTitle}>
              {tabItems.map((item) => (
                <TabsTrigger key={item.value} value={item.value}>
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <ScrollFade
            // 底栏自带 1px 分隔线，缩小渐隐上限至 10px 避免把底端最后一行字段文案压灰变暗；
            // 左右各留 4px（再用负边距拉回对齐）：输入框聚焦轮廓画在框外，贴滚动边会被裁掉。
            fadeSize={10}
            className={[
              "-mx-1 mt-3 min-h-0 flex-1 px-1",
              detailTab === "identity"
                ? "overflow-x-hidden overflow-y-auto overscroll-contain lg:overflow-hidden"
                : "overflow-y-auto overscroll-contain",
            ].join(" ")}
            data-testid="auth-file-detail-scroll"
          >
            {detailTab === "usage" && supportsUsageTrend ? (
              <div className="pb-1">
                <AuthFileDetailUsageTab
                  detailFile={detailFile}
                  detailOpenKey={detailOpenKey}
                  detailProviderKey={detailProviderKey}
                  detailTrendWindow={detailTrendWindow}
                  setDetailTrendWindow={setDetailTrendWindow}
                  detailTrend={detailTrend}
                  detailTrendLoading={detailTrendLoading}
                  detailTrendError={detailTrendError}
                  refreshDetailTrend={refreshDetailTrend}
                />
              </div>
            ) : null}

            {detailTab === "identity" && hasIdentityFingerprint ? (
              <div className="min-h-0 pb-1 lg:h-full lg:pb-0">
                <AuthFileDetailIdentityTab
                  detailFile={detailFile}
                  identityFingerprintDetail={identityFingerprintDetail}
                  identityFingerprintLoading={identityFingerprintLoading}
                  identityFingerprintSaving={identityFingerprintSaving}
                  identityFingerprintError={identityFingerprintError}
                  selectIdentityFingerprintProfile={selectIdentityFingerprintProfile}
                  useIdentityFingerprintCLIPreferred={useIdentityFingerprintCLIPreferred}
                  deleteIdentityFingerprintProfile={deleteIdentityFingerprintProfile}
                  canWrite={canWrite}
                />
              </div>
            ) : null}

            {detailTab === "fields" ? (
              // 只能看的人照样看得到每一项设的是什么，只是都改不了。
              <fieldset className="min-w-0 pb-1" disabled={!canWrite}>
                <AuthFileDetailFieldsTab
                  detailFile={detailFile}
                  moderationCanRead={moderationPerms.canRead}
                  moderationCanWrite={moderationPerms.canWrite}
                  proxyPoolEntries={proxyPoolEntries}
                  proxyCheckState={proxyCheckState}
                  prefixProxyEditor={prefixProxyEditor}
                  setPrefixProxyEditor={setPrefixProxyEditor}
                  canRenameChannel={canRenameChannel}
                  channelLabelValue={channelLabelValue}
                  channelEditor={channelEditor}
                  setChannelEditor={setChannelEditor}
                  codexOAuthAdmissionEditor={codexOAuthAdmissionEditor}
                  setCodexOAuthAdmissionEditor={setCodexOAuthAdmissionEditor}
                  codexImageGenerationBridgeEditor={codexImageGenerationBridgeEditor}
                  setCodexImageGenerationBridgeEditor={setCodexImageGenerationBridgeEditor}
                  xaiEndpointEditor={xaiEndpointEditor}
                  setXAIEndpointEditor={setXAIEndpointEditor}
                />
              </fieldset>
            ) : null}

            {detailTab === "models" ? (
              <div className="pb-1">
                <AuthFileDetailModelsTab
                  detailFile={detailFile}
                  visibleModelsList={visibleModelsList}
                  visibleModelsLoading={visibleModelsLoading}
                  visibleModelsError={visibleModelsError}
                  usesMappedModelOwner={usesMappedModelOwner}
                  mappedModelOwnerGroup={mappedModelOwnerGroup}
                  excludedModels={excludedModels}
                  onRefreshModels={handleRefreshModels}
                />
              </div>
            ) : null}
          </ScrollFade>
        </div>
      )}
    </Modal>
  );
}
