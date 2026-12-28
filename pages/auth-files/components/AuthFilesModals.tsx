import { Suspense, lazy, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import type { AuthFileItem } from "@code-proxy/api-client";
import type { ProxyPoolEntry } from "@code-proxy/api-client/endpoints/proxies";
import {
  resolveProviderLabel,
  type AuthFileModelOwnerGroup,
} from "@code-proxy/domain";
import {
  LazyAddAccountDialog,
  type AddAccountDialogProps,
} from "@features/oauth-login";
import type { QuotaState } from "@features/quota-preview/quota-helpers";
import type { AuthFilesConfigModalTab } from "../AuthFilesPage";
import type { useAuthFilesDetailEditors } from "../hooks/useAuthFilesDetailEditors";
import type { useAuthFilesGroupOverview } from "../hooks/useAuthFilesGroupOverview";
import type { useAuthFilesOAuthConfig } from "../hooks/useAuthFilesOAuthConfig";
import { AuthFileDetailModal } from "./AuthFileDetailModal";
import {
  AuthFilesConfirmModal,
  type AuthFilesConfirmAction,
} from "./AuthFilesConfirmModal";

const LazyAuthFilesConfigModal = lazy(() =>
  import("./AuthFilesConfigModal").then((m) => ({ default: m.AuthFilesConfigModal })),
);
const LazyAuthFilesExcludedTab = lazy(() =>
  import("./AuthFilesExcludedTab").then((m) => ({ default: m.AuthFilesExcludedTab })),
);
const LazyAuthFilesAliasTab = lazy(() =>
  import("./AuthFilesAliasTab").then((m) => ({ default: m.AuthFilesAliasTab })),
);
const LazyImportModelsModal = lazy(() =>
  import("./ImportModelsModal").then((m) => ({ default: m.ImportModelsModal })),
);
const LazyAuthFileTagsModal = lazy(() =>
  import("./AuthFileTagsModal").then((m) => ({ default: m.AuthFileTagsModal })),
);
const LazyGroupOverviewModal = lazy(() =>
  import("./GroupOverviewModal").then((m) => ({ default: m.GroupOverviewModal })),
);
const LazyWarmupPolicyModal = lazy(() =>
  import("./WarmupPolicyModal").then((m) => ({ default: m.WarmupPolicyModal })),
);

export interface AuthFilesModalsProps {
  configModalTab: AuthFilesConfigModalTab | null;
  setConfigModalTab: Dispatch<SetStateAction<AuthFilesConfigModalTab | null>>;
  closeConfigModal: () => void;
  saveConfigModal: () => Promise<void>;
  configSaving: boolean;
  oauthExcludedEnabled: boolean;
  oauthConfig: ReturnType<typeof useAuthFilesOAuthConfig>;
  detail: ReturnType<typeof useAuthFilesDetailEditors>;
  downloadAuthFile: (file: AuthFileItem) => Promise<void>;
  identityFingerprintEnabled: boolean;
  loadModelOwnerGroups: () => Promise<void>;
  modelOwnerGroupsLoading: boolean;
  detailModelOwnerGroup: AuthFileModelOwnerGroup | null;
  detailModelOwnerValue: string;
  quotaByFileName: Record<string, QuotaState>;
  proxyPoolEntries: ProxyPoolEntry[];
  tagsEditorFile: AuthFileItem | null;
  tagSavingByName: Record<string, boolean>;
  closeTagsEditor: () => void;
  saveAuthFileTags: (
    file: AuthFileItem,
    customTags: string[],
    displayTags: string[],
  ) => Promise<boolean>;
  oauthDialogProps: Omit<AddAccountDialogProps, "proxyPoolEntries" | "apiBase">;
  apiBase?: string;
  groupOverview: ReturnType<typeof useAuthFilesGroupOverview>;
  confirm: AuthFilesConfirmAction | null;
  setConfirm: Dispatch<SetStateAction<AuthFilesConfirmAction | null>>;
  countShared: (names: string[]) => number;
  resettingCreditFileName: string | null;
  deletingAll: boolean;
  handleResetCredit: (file: AuthFileItem) => Promise<void>;
  handleDeleteSelection: (names: string[]) => Promise<void>;
  warmupPolicyModalOpen: boolean;
  closeWarmupPolicyModal: () => void;
  allFileNames: string[];
}

/**
 * Orchestrates the secondary modal dialogs for AuthFilesPage so the page module
 * focuses on list/filter state and keeps heavy dialog chunks lazy-loaded.
 */
export function AuthFilesModals({
  configModalTab,
  setConfigModalTab,
  closeConfigModal,
  saveConfigModal,
  configSaving,
  oauthExcludedEnabled,
  oauthConfig,
  detail,
  downloadAuthFile,
  identityFingerprintEnabled,
  loadModelOwnerGroups,
  modelOwnerGroupsLoading,
  detailModelOwnerGroup,
  detailModelOwnerValue,
  quotaByFileName,
  proxyPoolEntries,
  tagsEditorFile,
  tagSavingByName,
  closeTagsEditor,
  saveAuthFileTags,
  oauthDialogProps,
  apiBase,
  groupOverview,
  confirm,
  setConfirm,
  countShared,
  resettingCreditFileName,
  deletingAll,
  handleResetCredit,
  handleDeleteSelection,
  warmupPolicyModalOpen,
  closeWarmupPolicyModal,
  allFileNames,
}: AuthFilesModalsProps) {
  const { t } = useTranslation();

  return (
    <>
      {configModalTab !== null ? (
        <Suspense fallback={null}>
          <LazyAuthFilesConfigModal
            configModalTab={configModalTab}
            setConfigModalTab={setConfigModalTab}
            closeConfigModal={closeConfigModal}
            saveConfigModal={saveConfigModal}
            configSaving={configSaving}
            excludedLoading={oauthConfig.excludedLoading}
            aliasLoading={oauthConfig.aliasLoading}
            isPending={oauthConfig.isPending}
            oauthExcludedEnabled={oauthExcludedEnabled}
            t={t}
            excludedContent={
              <LazyAuthFilesExcludedTab
                excludedLoading={oauthConfig.excludedLoading}
                isPending={oauthConfig.isPending}
                refreshExcluded={oauthConfig.refreshExcluded}
                excludedUnsupported={oauthConfig.excludedUnsupported}
                excludedNewProvider={oauthConfig.excludedNewProvider}
                setExcludedNewProvider={oauthConfig.setExcludedNewProvider}
                addExcludedProvider={oauthConfig.addExcludedProvider}
                excluded={oauthConfig.excluded}
                excludedDraft={oauthConfig.excludedDraft}
                setExcludedDraft={oauthConfig.setExcludedDraft}
                deleteExcludedProvider={oauthConfig.deleteExcludedProvider}
                showHeading={false}
              />
            }
            aliasContent={
              <LazyAuthFilesAliasTab
                aliasLoading={oauthConfig.aliasLoading}
                isPending={oauthConfig.isPending}
                refreshAlias={oauthConfig.refreshAlias}
                aliasUnsupported={oauthConfig.aliasUnsupported}
                aliasNewChannel={oauthConfig.aliasNewChannel}
                setAliasNewChannel={oauthConfig.setAliasNewChannel}
                addAliasChannel={oauthConfig.addAliasChannel}
                aliasEditing={oauthConfig.aliasEditing}
                setAliasEditing={oauthConfig.setAliasEditing}
                openImport={oauthConfig.openImport}
                deleteAliasChannel={oauthConfig.deleteAliasChannel}
                showHeading={false}
              />
            }
          />
        </Suspense>
      ) : null}

      <AuthFileDetailModal
        open={detail.detailOpen}
        detailFile={
          identityFingerprintEnabled || !detail.detailFile
            ? detail.detailFile
            : { ...detail.detailFile, identity_fingerprint_summary: undefined }
        }
        detailLoading={detail.detailLoading}
        downloadAuthFile={downloadAuthFile}
        detailTab={detail.detailTab}
        setDetailOpen={detail.setDetailOpen}
        setDetailTab={detail.setDetailTab}
        detailTrendWindow={detail.detailTrendWindow}
        setDetailTrendWindow={detail.setDetailTrendWindow}
        detailTrend={detail.detailTrend}
        detailTrendLoading={detail.detailTrendLoading}
        detailTrendError={detail.detailTrendError}
        identityFingerprintDetail={detail.identityFingerprintDetail}
        identityFingerprintLoading={detail.identityFingerprintLoading}
        identityFingerprintSaving={detail.identityFingerprintSaving}
        identityFingerprintError={detail.identityFingerprintError}
        selectIdentityFingerprintProfile={detail.selectIdentityFingerprintProfile}
        useIdentityFingerprintCLIPreferred={detail.useIdentityFingerprintCLIPreferred}
        deleteIdentityFingerprintProfile={detail.deleteIdentityFingerprintProfile}
        refreshDetailTrend={detail.refreshDetailTrend}
        loadModelsForDetail={detail.loadModelsForDetail}
        loadModelOwnerGroups={loadModelOwnerGroups}
        modelsLoading={detail.modelsLoading}
        modelsError={detail.modelsError}
        modelsList={detail.modelsList}
        modelsFileType={detail.modelsFileType}
        modelOwnerGroupsLoading={modelOwnerGroupsLoading}
        mappedModelOwnerGroup={detailModelOwnerGroup}
        mappedModelOwnerValue={detailModelOwnerValue}
        excluded={oauthConfig.excluded}
        quotaState={detail.detailFile ? (quotaByFileName[detail.detailFile.name] ?? null) : null}
        prefixProxyEditor={detail.prefixProxyEditor}
        setPrefixProxyEditor={detail.setPrefixProxyEditor}
        prefixProxyDirty={detail.prefixProxyDirty}
        savePrefixProxy={detail.savePrefixProxy}
        proxyPoolEntries={proxyPoolEntries}
        channelEditor={detail.channelEditor}
        setChannelEditor={detail.setChannelEditor}
        saveChannelEditor={detail.saveChannelEditor}
        codexOAuthAdmissionEditor={detail.codexOAuthAdmissionEditor}
        setCodexOAuthAdmissionEditor={detail.setCodexOAuthAdmissionEditor}
        codexOAuthAdmissionDirty={detail.codexOAuthAdmissionDirty}
        saveCodexOAuthAdmission={detail.saveCodexOAuthAdmission}
        codexImageGenerationBridgeEditor={detail.codexImageGenerationBridgeEditor}
        setCodexImageGenerationBridgeEditor={detail.setCodexImageGenerationBridgeEditor}
        codexImageGenerationBridgeDirty={detail.codexImageGenerationBridgeDirty}
        saveCodexImageGenerationBridge={detail.saveCodexImageGenerationBridge}
        xaiEndpointEditor={detail.xaiEndpointEditor}
        setXAIEndpointEditor={detail.setXAIEndpointEditor}
        xaiEndpointDirty={detail.xaiEndpointDirty}
        saveXAIEndpoint={detail.saveXAIEndpoint}
      />

      {oauthConfig.importOpen ? (
        <Suspense fallback={null}>
          <LazyImportModelsModal
            open={oauthConfig.importOpen}
            importChannel={oauthConfig.importChannel}
            importLoading={oauthConfig.importLoading}
            importModels={oauthConfig.importModels}
            importFilteredModels={oauthConfig.importFilteredModels}
            importSearch={oauthConfig.importSearch}
            setImportSearch={oauthConfig.setImportSearch}
            importSelected={oauthConfig.importSelected}
            setImportSelected={oauthConfig.setImportSelected}
            setImportOpen={oauthConfig.setImportOpen}
            applyImport={oauthConfig.applyImport}
          />
        </Suspense>
      ) : null}

      {tagsEditorFile !== null ? (
        <Suspense fallback={null}>
          <LazyAuthFileTagsModal
            open
            file={tagsEditorFile}
            saving={Boolean(tagSavingByName[tagsEditorFile.name])}
            onClose={closeTagsEditor}
            onSave={saveAuthFileTags}
          />
        </Suspense>
      ) : null}

      <Suspense fallback={null}>
        <LazyAddAccountDialog
          {...oauthDialogProps}
          proxyPoolEntries={proxyPoolEntries}
          apiBase={apiBase}
        />
      </Suspense>

      {groupOverview.groupOverviewOpen ? (
        <Suspense fallback={null}>
          <LazyGroupOverviewModal
            open={groupOverview.groupOverviewOpen}
            onClose={() => groupOverview.setGroupOverviewOpen(false)}
            groupOverviewTab={groupOverview.groupOverviewTab}
            setGroupOverviewTab={groupOverview.setGroupOverviewTab}
            groupOverviewTabs={groupOverview.groupOverviewTabs}
            resolveProviderLabel={resolveProviderLabel}
            groupOverviewLoading={groupOverview.groupOverviewLoading}
            groupTrendLoading={groupOverview.groupTrendLoading}
            refreshGroupOverview={groupOverview.refreshGroupOverview}
            refreshGroupTrend={groupOverview.refreshGroupTrend}
            activeGroupTitle={groupOverview.activeGroupTitle}
            activeGroupRows={groupOverview.activeGroupRows}
            activeGroupOverview={groupOverview.activeGroupOverview}
            formatAveragePercent={groupOverview.formatAveragePercent}
            groupOverviewChartOption={groupOverview.groupOverviewChartOption}
          />
        </Suspense>
      ) : null}

      <AuthFilesConfirmModal
        confirm={confirm}
        resetCreditCount={
          confirm?.type === "resetCredit"
            ? (quotaByFileName[confirm.file.name]?.resetCreditCount ?? 0)
            : 0
        }
        sharedCount={confirm?.type === "deleteSelection" ? countShared(confirm.names) : 0}
        busy={confirm?.type === "resetCredit" ? Boolean(resettingCreditFileName) : deletingAll}
        onClose={() => {
          if (resettingCreditFileName) return;
          setConfirm(null);
        }}
        onConfirm={(action) => {
          const done = () => setConfirm(null);
          if (action.type === "resetCredit") void handleResetCredit(action.file).finally(done);
          else void handleDeleteSelection(action.names).finally(done);
        }}
      />

      {warmupPolicyModalOpen ? (
        <Suspense fallback={null}>
          <LazyWarmupPolicyModal
            open
            onClose={closeWarmupPolicyModal}
            allFileNames={allFileNames}
          />
        </Suspense>
      ) : null}
    </>
  );
}
