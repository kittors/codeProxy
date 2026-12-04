import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { stringify as stringifyYaml } from "yaml";
import { configFileApi } from "@code-proxy/api-client/endpoints/config-file";
import {
  identityFingerprintApi,
  type AntigravityIdentityFingerprint,
  type ClaudeIdentityFingerprint,
  type CodexFingerprintRecommendation,
  type CodexIdentityFingerprint,
  type GeminiIdentityFingerprint,
  type IdentityFingerprintConfig,
  type IdentityFingerprintEffectiveRecord,
  type IdentityFingerprintLearnedRecord,
  type KimiIdentityFingerprint,
  type XAIIdentityFingerprint,
} from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { useToast } from "@code-proxy/ui";
import { codexFromRecommendation } from "./codexRecommendation";
import {
  DEFAULT_GEMINI_HEADERS,
  EMPTY_ANTIGRAVITY,
  EMPTY_CLAUDE,
  EMPTY_CODEX,
  EMPTY_EFFECTIVE_RECORDS,
  EMPTY_GEMINI,
  EMPTY_KIMI,
  EMPTY_PROVIDER_STATUS,
  EMPTY_RUNTIME_RECORDS,
  EMPTY_XAI,
  firstGeminiHeaders,
  mergeAntigravity,
  mergeClaude,
  mergeCodex,
  mergeGemini,
  mergeKimi,
  mergeProviderStatus,
  mergeRuntimeRecords,
  mergeXAI,
  parseConfigYaml,
  parseCustomHeaders,
  parseHeadersJson,
  upsertGeminiHeaders,
  type ProviderRuntimeMap,
  type ProviderStatusMap,
  type ProviderTab,
  type RuntimeProvider,
} from "./fingerprintMerge";

export function useIdentityFingerprintState() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [tab, setTab] = useState<ProviderTab>("codex");
  const [codex, setCodex] = useState<Required<CodexIdentityFingerprint>>(EMPTY_CODEX);
  const [defaults, setDefaults] = useState<Required<CodexIdentityFingerprint>>(EMPTY_CODEX);
  const [claude, setClaude] = useState<Required<ClaudeIdentityFingerprint>>(EMPTY_CLAUDE);
  const [claudeDefaults, setClaudeDefaults] =
    useState<Required<ClaudeIdentityFingerprint>>(EMPTY_CLAUDE);
  const [geminiFingerprint, setGeminiFingerprint] =
    useState<Required<GeminiIdentityFingerprint>>(EMPTY_GEMINI);
  const [geminiDefaults, setGeminiDefaults] =
    useState<Required<GeminiIdentityFingerprint>>(EMPTY_GEMINI);
  const [xaiFingerprint, setXAIFingerprint] = useState<Required<XAIIdentityFingerprint>>(EMPTY_XAI);
  const [xaiDefaults, setXAIDefaults] = useState<Required<XAIIdentityFingerprint>>(EMPTY_XAI);
  const [configYaml, setConfigYaml] = useState("");
  const [kimiFingerprint, setKimiFingerprint] =
    useState<Required<KimiIdentityFingerprint>>(EMPTY_KIMI);
  const [kimiDefaults, setKimiDefaults] = useState<Required<KimiIdentityFingerprint>>(EMPTY_KIMI);
  const [kimiCustomHeadersText, setKimiCustomHeadersText] = useState("{}");
  const [antigravityFingerprint, setAntigravityFingerprint] =
    useState<Required<AntigravityIdentityFingerprint>>(EMPTY_ANTIGRAVITY);
  const [antigravityDefaults, setAntigravityDefaults] =
    useState<Required<AntigravityIdentityFingerprint>>(EMPTY_ANTIGRAVITY);
  const [antigravityCustomHeadersText, setAntigravityCustomHeadersText] = useState("{}");
  const [geminiHeadersText, setGeminiHeadersText] = useState(
    JSON.stringify(DEFAULT_GEMINI_HEADERS, null, 2),
  );
  const [geminiKeyCount, setGeminiKeyCount] = useState(0);
  const [customHeadersText, setCustomHeadersText] = useState("{}");
  const [claudeCustomHeadersText, setClaudeCustomHeadersText] = useState("{}");
  const [geminiCustomHeadersText, setGeminiCustomHeadersText] = useState("{}");
  const [xaiCustomHeadersText, setXAICustomHeadersText] = useState("{}");
  const [learnedRecords, setLearnedRecords] =
    useState<ProviderRuntimeMap<IdentityFingerprintLearnedRecord>>(EMPTY_RUNTIME_RECORDS);
  const [effectiveRecords, setEffectiveRecords] =
    useState<ProviderRuntimeMap<IdentityFingerprintEffectiveRecord>>(EMPTY_EFFECTIVE_RECORDS);
  const [providerStatus, setProviderStatus] = useState<ProviderStatusMap>(EMPTY_PROVIDER_STATUS);
  const [availableTLSProfiles, setAvailableTLSProfiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [codexRecommendationsOpen, setCodexRecommendationsOpen] = useState(false);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [payload, yamlText] = await Promise.all([
        identityFingerprintApi.get(),
        configFileApi.fetchConfigYaml(),
      ]);
      const nextCodex = mergeCodex(payload["identity-fingerprint"]?.codex);
      const nextDefaults = mergeCodex(payload.defaults?.codex);
      const nextClaude = mergeClaude(payload["identity-fingerprint"]?.claude);
      const nextClaudeDefaults = mergeClaude(payload.defaults?.claude);
      const nextGeminiFingerprint = mergeGemini(payload["identity-fingerprint"]?.gemini);
      const nextGeminiDefaults = mergeGemini(payload.defaults?.gemini);
      const nextXAI = mergeXAI(payload["identity-fingerprint"]?.xai);
      const nextXAIDefaults = mergeXAI(payload.defaults?.xai);
      const nextKimi = mergeKimi(payload["identity-fingerprint"]?.kimi);
      const nextKimiDefaults = mergeKimi(payload.defaults?.kimi);
      const nextAntigravity = mergeAntigravity(payload["identity-fingerprint"]?.antigravity);
      const nextAntigravityDefaults = mergeAntigravity(payload.defaults?.antigravity);
      const parsedConfig = parseConfigYaml(yamlText);
      const gemini = firstGeminiHeaders(parsedConfig["gemini-api-key"]);
      setCodex(nextCodex);
      setDefaults(nextDefaults);
      setClaude(nextClaude);
      setClaudeDefaults(nextClaudeDefaults);
      setGeminiFingerprint(nextGeminiFingerprint);
      setGeminiDefaults(nextGeminiDefaults);
      setXAIFingerprint(nextXAI);
      setXAIDefaults(nextXAIDefaults);
      setKimiFingerprint(nextKimi);
      setKimiDefaults(nextKimiDefaults);
      setAntigravityFingerprint(nextAntigravity);
      setAntigravityDefaults(nextAntigravityDefaults);
      setConfigYaml(yamlText);
      setGeminiHeadersText(JSON.stringify(gemini.headers, null, 2));
      setGeminiKeyCount(gemini.count);
      setCustomHeadersText(JSON.stringify(nextCodex["custom-headers"], null, 2));
      setClaudeCustomHeadersText(JSON.stringify(nextClaude["custom-headers"], null, 2));
      setGeminiCustomHeadersText(JSON.stringify(nextGeminiFingerprint["custom-headers"], null, 2));
      setXAICustomHeadersText(JSON.stringify(nextXAI["custom-headers"], null, 2));
      setKimiCustomHeadersText(JSON.stringify(nextKimi["custom-headers"], null, 2));
      setAntigravityCustomHeadersText(JSON.stringify(nextAntigravity["custom-headers"], null, 2));
      setLearnedRecords(mergeRuntimeRecords(payload.learned, EMPTY_RUNTIME_RECORDS));
      setEffectiveRecords(mergeRuntimeRecords(payload.effective, EMPTY_EFFECTIVE_RECORDS));
      setProviderStatus(mergeProviderStatus(payload.status));
      setAvailableTLSProfiles(
        Array.isArray(payload.available_tls_profiles) ? payload.available_tls_profiles : [],
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t("identity_fingerprint.load_failed");
      setError(message);
      notify({ type: "error", message });
    } finally {
      setLoading(false);
    }
  }, [notify, t]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const updateCodex = useCallback((patch: Partial<CodexIdentityFingerprint>) => {
    setCodex((current) => ({ ...current, ...patch }));
  }, []);

  const updateClaude = useCallback((patch: Partial<ClaudeIdentityFingerprint>) => {
    setClaude((current) => ({ ...current, ...patch }));
  }, []);

  const updateGeminiFingerprint = useCallback((patch: Partial<GeminiIdentityFingerprint>) => {
    setGeminiFingerprint((current) => ({ ...current, ...patch }));
  }, []);

  const updateXAIFingerprint = useCallback((patch: Partial<XAIIdentityFingerprint>) => {
    setXAIFingerprint((current) => ({ ...current, ...patch }));
  }, []);

  const updateKimiFingerprint = useCallback((patch: Partial<KimiIdentityFingerprint>) => {
    setKimiFingerprint((current) => ({ ...current, ...patch }));
  }, []);

  const updateAntigravityFingerprint = useCallback(
    (patch: Partial<AntigravityIdentityFingerprint>) => {
      setAntigravityFingerprint((current) => ({ ...current, ...patch }));
    },
    [],
  );

  const parsedCodexCustomHeaders = useMemo(() => {
    try {
      return parseCustomHeaders(customHeadersText);
    } catch {
      return codex["custom-headers"];
    }
  }, [codex, customHeadersText]);

  const restoreDefaults = useCallback(() => {
    setCodex(defaults);
    setCustomHeadersText(JSON.stringify(defaults["custom-headers"], null, 2));
  }, [defaults]);

  const restoreClaudeDefaults = useCallback(() => {
    setClaude(claudeDefaults);
    setClaudeCustomHeadersText(JSON.stringify(claudeDefaults["custom-headers"], null, 2));
  }, [claudeDefaults]);

  const restoreGeminiFingerprintDefaults = useCallback(() => {
    setGeminiFingerprint(geminiDefaults);
    setGeminiCustomHeadersText(JSON.stringify(geminiDefaults["custom-headers"], null, 2));
  }, [geminiDefaults]);

  const restoreXAIDefaults = useCallback(() => {
    setXAIFingerprint(xaiDefaults);
    setXAICustomHeadersText(JSON.stringify(xaiDefaults["custom-headers"], null, 2));
  }, [xaiDefaults]);

  const restoreGeminiDefaults = useCallback(() => {
    setGeminiHeadersText(JSON.stringify(DEFAULT_GEMINI_HEADERS, null, 2));
  }, []);

  const restoreKimiDefaults = useCallback(() => {
    setKimiFingerprint(kimiDefaults);
    setKimiCustomHeadersText(JSON.stringify(kimiDefaults["custom-headers"], null, 2));
  }, [kimiDefaults]);

  const restoreAntigravityDefaults = useCallback(() => {
    setAntigravityFingerprint(antigravityDefaults);
    setAntigravityCustomHeadersText(JSON.stringify(antigravityDefaults["custom-headers"], null, 2));
  }, [antigravityDefaults]);

  const applyCodexRecommendation = useCallback(
    async (recommendation: CodexFingerprintRecommendation) => {
      const nextCodex = codexFromRecommendation(codex, recommendation);
      const nextCustomHeaders = nextCodex["custom-headers"];
      setSaving(true);
      setError("");
      try {
        await identityFingerprintApi.update({
          codex: nextCodex,
          claude,
          gemini: geminiFingerprint,
          xai: xaiFingerprint,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : t("identity_fingerprint.save_failed");
        setError(message);
        notify({ type: "error", message });
        throw err instanceof Error ? err : new Error(message);
      } finally {
        setSaving(false);
      }
      setCustomHeadersText(JSON.stringify(nextCustomHeaders, null, 2));
      setCodex(nextCodex);
      setCodexRecommendationsOpen(false);
      notify({ type: "success", message: t("identity_fingerprint.recommend_applied") });
      await loadPage();
    },
    [claude, codex, geminiFingerprint, loadPage, notify, t, xaiFingerprint],
  );

  const saveConfigYaml = useCallback(
    async (mutate: (root: Record<string, unknown>) => Record<string, unknown>) => {
      const root = parseConfigYaml(configYaml);
      const nextRoot = mutate(root);
      const nextYaml = stringifyYaml(nextRoot);
      await configFileApi.saveConfigYaml(nextYaml);
      setConfigYaml(nextYaml);
    },
    [configYaml],
  );

  const persistFingerprint = useCallback(
    async (buildPayload: () => IdentityFingerprintConfig) => {
      setSaving(true);
      setError("");
      try {
        await identityFingerprintApi.update(buildPayload());
        notify({ type: "success", message: t("identity_fingerprint.saved") });
        await loadPage();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : t("identity_fingerprint.save_failed");
        setError(message);
        notify({ type: "error", message });
      } finally {
        setSaving(false);
      }
    },
    [loadPage, notify, t],
  );

  const save = useCallback(async () => {
    await persistFingerprint(() => ({
      codex: { ...codex, "custom-headers": parseCustomHeaders(customHeadersText) },
      claude,
      gemini: geminiFingerprint,
      xai: xaiFingerprint,
      kimi: kimiFingerprint,
      antigravity: {
        ...antigravityFingerprint,
        "custom-headers": parseCustomHeaders(antigravityCustomHeadersText),
      },
    }));
  }, [
    antigravityCustomHeadersText,
    antigravityFingerprint,
    claude,
    codex,
    customHeadersText,
    geminiFingerprint,
    kimiFingerprint,
    persistFingerprint,
    xaiFingerprint,
  ]);

  const saveClaude = useCallback(async () => {
    await persistFingerprint(() => ({
      codex,
      claude: { ...claude, "custom-headers": parseCustomHeaders(claudeCustomHeadersText) },
      gemini: geminiFingerprint,
      xai: xaiFingerprint,
      kimi: kimiFingerprint,
      antigravity: {
        ...antigravityFingerprint,
        "custom-headers": parseCustomHeaders(antigravityCustomHeadersText),
      },
    }));
  }, [
    antigravityCustomHeadersText,
    antigravityFingerprint,
    claude,
    claudeCustomHeadersText,
    codex,
    geminiFingerprint,
    kimiFingerprint,
    persistFingerprint,
    xaiFingerprint,
  ]);

  const saveGeminiFingerprint = useCallback(async () => {
    await persistFingerprint(() => ({
      codex,
      claude,
      gemini: {
        ...geminiFingerprint,
        "custom-headers": parseCustomHeaders(geminiCustomHeadersText),
      },
      xai: xaiFingerprint,
      kimi: kimiFingerprint,
      antigravity: {
        ...antigravityFingerprint,
        "custom-headers": parseCustomHeaders(antigravityCustomHeadersText),
      },
    }));
  }, [
    antigravityCustomHeadersText,
    antigravityFingerprint,
    claude,
    codex,
    geminiCustomHeadersText,
    geminiFingerprint,
    kimiFingerprint,
    persistFingerprint,
    xaiFingerprint,
  ]);

  const saveXAI = useCallback(async () => {
    await persistFingerprint(() => ({
      codex,
      claude,
      gemini: geminiFingerprint,
      xai: { ...xaiFingerprint, "custom-headers": parseCustomHeaders(xaiCustomHeadersText) },
      kimi: kimiFingerprint,
      antigravity: {
        ...antigravityFingerprint,
        "custom-headers": parseCustomHeaders(antigravityCustomHeadersText),
      },
    }));
  }, [
    antigravityCustomHeadersText,
    antigravityFingerprint,
    claude,
    codex,
    geminiFingerprint,
    kimiFingerprint,
    persistFingerprint,
    xaiCustomHeadersText,
    xaiFingerprint,
  ]);

  const saveGemini = useCallback(async () => {
    setSaving(true);
    setError("");
    try {
      const headers = parseHeadersJson(geminiHeadersText);
      await saveConfigYaml((root) => upsertGeminiHeaders(root, headers).root);
      notify({ type: "success", message: t("identity_fingerprint.saved") });
      await loadPage();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t("identity_fingerprint.save_failed");
      setError(message);
      notify({ type: "error", message });
    } finally {
      setSaving(false);
    }
  }, [geminiHeadersText, loadPage, notify, saveConfigYaml, t]);

  const saveKimi = useCallback(async () => {
    await persistFingerprint(() => ({
      codex,
      claude,
      gemini: geminiFingerprint,
      xai: xaiFingerprint,
      kimi: { ...kimiFingerprint, "custom-headers": parseCustomHeaders(kimiCustomHeadersText) },
      antigravity: {
        ...antigravityFingerprint,
        "custom-headers": parseCustomHeaders(antigravityCustomHeadersText),
      },
    }));
  }, [
    antigravityCustomHeadersText,
    antigravityFingerprint,
    claude,
    codex,
    geminiFingerprint,
    kimiCustomHeadersText,
    kimiFingerprint,
    persistFingerprint,
    xaiFingerprint,
  ]);

  const saveAntigravity = useCallback(async () => {
    await persistFingerprint(() => ({
      codex,
      claude,
      gemini: geminiFingerprint,
      xai: xaiFingerprint,
      kimi: kimiFingerprint,
      antigravity: {
        ...antigravityFingerprint,
        "custom-headers": parseCustomHeaders(antigravityCustomHeadersText),
      },
    }));
  }, [
    antigravityCustomHeadersText,
    antigravityFingerprint,
    claude,
    codex,
    geminiFingerprint,
    kimiFingerprint,
    persistFingerprint,
    xaiFingerprint,
  ]);

  const clearLearnedRecord = useCallback(
    async (provider: RuntimeProvider, accountKey: string) => {
      setSaving(true);
      setError("");
      try {
        await identityFingerprintApi.deleteLearned(provider, accountKey);
        notify({ type: "success", message: t("identity_fingerprint.learned_deleted") });
        await loadPage();
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : t("identity_fingerprint.learned_delete_failed");
        setError(message);
        notify({ type: "error", message });
      } finally {
        setSaving(false);
      }
    },
    [loadPage, notify, t],
  );

  const previewItems = useMemo<Array<[string, string]>>(
    () => [
      [t("identity_fingerprint.preview_client"), codex["user-agent"]],
      [t("identity_fingerprint.preview_version"), codex.version],
      [
        t("identity_fingerprint.preview_session"),
        codex["session-mode"] === "per-request"
          ? t("identity_fingerprint.session_per_request")
          : codex["session-mode"] === "fixed"
            ? codex["session-id"] || t("identity_fingerprint.preview_server_generated")
            : t("identity_fingerprint.session_server_stable"),
      ],
      [t("identity_fingerprint.preview_transport"), codex["websocket-beta"]],
      [t("identity_fingerprint.codex_beta_features"), codex["x-codex-beta-features"]],
    ],
    [codex, t],
  );

  const claudePreviewItems = useMemo<Array<[string, string]>>(
    () => [
      [t("identity_fingerprint.preview_client"), claude["user-agent"]],
      [t("identity_fingerprint.preview_version"), claude["cli-version"]],
      [t("identity_fingerprint.claude_entrypoint"), claude.entrypoint],
      [
        t("identity_fingerprint.preview_session"),
        claude["session-mode"] === "per-request"
          ? t("identity_fingerprint.session_per_request")
          : claude["session-mode"] === "fixed"
            ? claude["session-id"] || t("identity_fingerprint.preview_server_generated")
            : t("identity_fingerprint.session_server_stable"),
      ],
      [
        t("identity_fingerprint.claude_stainless_package_version"),
        claude["stainless-package-version"],
      ],
    ],
    [claude, t],
  );

  const kimiPreviewItems = useMemo<Array<[string, string]>>(
    () => [
      [t("identity_fingerprint.preview_client"), kimiFingerprint["user-agent"]],
      [t("identity_fingerprint.kimi_platform"), kimiFingerprint["x-msh-platform"]],
      [t("identity_fingerprint.preview_version"), kimiFingerprint["x-msh-version"]],
    ],
    [kimiFingerprint, t],
  );

  const geminiPreviewItems = useMemo<Array<[string, string]>>(
    () => [
      [t("identity_fingerprint.preview_client"), geminiFingerprint["user-agent"]],
      [t("identity_fingerprint.gemini_api_client"), geminiFingerprint["x-goog-api-client"]],
      [t("identity_fingerprint.gemini_client_metadata"), geminiFingerprint["client-metadata"]],
    ],
    [geminiFingerprint, t],
  );

  const xaiPreviewItems = useMemo<Array<[string, string]>>(
    () => [
      [t("identity_fingerprint.preview_client"), xaiFingerprint["user-agent"]],
      [t("identity_fingerprint.xai_client_identifier"), xaiFingerprint["x-grok-client-identifier"]],
      [t("identity_fingerprint.xai_client_version"), xaiFingerprint["x-grok-client-version"]],
      [
        t("identity_fingerprint.tls_preview_label"),
        xaiFingerprint["tls-fingerprint"].enabled
          ? `${xaiFingerprint["tls-fingerprint"].profile || "rustls"} (HTTP/2 + Account Isolation)`
          : t("identity_fingerprint.status_disabled"),
      ],
    ],
    [t, xaiFingerprint],
  );

  const antigravityPreviewItems = useMemo<Array<[string, string]>>(
    () => [
      [t("identity_fingerprint.preview_client"), antigravityFingerprint["user-agent"]],
      [t("identity_fingerprint.preview_version"), antigravityFingerprint.version],
    ],
    [antigravityFingerprint, t],
  );

  return {
    tab,
    setTab,
    codex,
    claude,
    geminiFingerprint,
    xaiFingerprint,
    kimiFingerprint,
    antigravityFingerprint,
    kimiCustomHeadersText,
    setKimiCustomHeadersText,
    antigravityCustomHeadersText,
    setAntigravityCustomHeadersText,
    geminiHeadersText,
    setGeminiHeadersText,
    geminiKeyCount,
    customHeadersText,
    setCustomHeadersText,
    claudeCustomHeadersText,
    setClaudeCustomHeadersText,
    geminiCustomHeadersText,
    setGeminiCustomHeadersText,
    xaiCustomHeadersText,
    setXAICustomHeadersText,
    learnedRecords,
    effectiveRecords,
    providerStatus,
    availableTLSProfiles,
    loading,
    saving,
    error,
    codexRecommendationsOpen,
    setCodexRecommendationsOpen,
    updateCodex,
    updateClaude,
    updateGeminiFingerprint,
    updateXAIFingerprint,
    updateKimiFingerprint,
    updateAntigravityFingerprint,
    parsedCodexCustomHeaders,
    restoreDefaults,
    restoreClaudeDefaults,
    restoreGeminiFingerprintDefaults,
    restoreXAIDefaults,
    restoreGeminiDefaults,
    restoreKimiDefaults,
    restoreAntigravityDefaults,
    applyCodexRecommendation,
    save,
    saveClaude,
    saveGeminiFingerprint,
    saveXAI,
    saveGemini,
    saveKimi,
    saveAntigravity,
    clearLearnedRecord,
    previewItems,
    claudePreviewItems,
    kimiPreviewItems,
    geminiPreviewItems,
    xaiPreviewItems,
    antigravityPreviewItems,
  };
}
