import { Pencil, Plus, Trash2, TriangleAlert } from "@code-proxy/ui/icons";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { detectApiBaseFromLocation, modelsApi } from "@code-proxy/api-client";
import {
  channelGroupsApi,
  type ChannelGroupChannelDetail,
} from "@code-proxy/api-client/endpoints/channel-groups";
import { normalizeProviderKey } from "@code-proxy/domain";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import {
  ccSwitchImportConfigsApi,
  NO_CC_SWITCH_IMPORT_CAPABILITIES,
  type CcSwitchImportCapabilities,
} from "@code-proxy/api-client/endpoints/ccswitch-import-configs";
import { Button, GRID_WIDTH, NumberFlowText } from "@code-proxy/ui";
import { Card } from "@code-proxy/ui";
import { ConfirmModal } from "@code-proxy/ui";
import { useToast } from "@code-proxy/ui";
import { DataGrid, GRID_ROW_ACTIONS_COLUMN, GridRowActions, type DataGridColumn } from "@code-proxy/ui";
import { HoverTooltip } from "@code-proxy/ui";
import {
  CcSwitchClientIcon,
  CcSwitchImportConfigModal,
  createConfigDraft,
  getPrimaryModel,
  getRouteModels,
  presetModelsRefusedByGroup,
  type CcSwitchChannelGroupOption,
} from "@features/ccswitch-import";
import {
  normalizeCcSwitchImportConfigList,
  type CcSwitchImportConfigListItem,
} from "@code-proxy/domain/ccswitch/ccswitchImportConfigList";
import {
  getCcSwitchClientConfig,
  LEGACY_CC_SWITCH_CLIENT_TYPES,
  type CcSwitchClientType,
} from "@code-proxy/domain/ccswitch/ccswitchClients";

/** 表格里的模型、渠道分组等次要标签：中性淡底，不描边。 */
const NEUTRAL_TAG = "bg-sn-label/[0.05] text-sn-label2 dark:bg-white/[0.07]";

/** New presets start on Codex, like the earlier editor; the app can be switched before saving. */
const NEW_PRESET_CLIENT: CcSwitchClientType = "codex";

const normalizeModelOwnerKey = (value: string): string =>
  value.trim().replace(/\s+/g, "-").toLowerCase();

const getChannelGroupModelOwnerKeys = (
  details: readonly ChannelGroupChannelDetail[] | undefined,
  channels: readonly string[] | undefined,
): string[] => {
  const keys = new Set<string>();
  for (const channel of channels ?? []) {
    const key = normalizeModelOwnerKey(String(channel ?? ""));
    if (key) keys.add(key);
  }
  for (const detail of details ?? []) {
    const values = [
      detail.source,
      detail.name,
      ...(detail.default_tags ?? []),
      ...(detail.custom_tags ?? []),
      ...(detail.display_tags ?? []),
    ];
    for (const value of values) {
      const key = normalizeModelOwnerKey(String(value ?? ""));
      if (key) keys.add(key);
    }
  }
  return Array.from(keys);
};

const getChannelGroupMappedModelOwnerKeys = (
  details: readonly ChannelGroupChannelDetail[] | undefined,
  channels: readonly string[] | undefined,
  ownerByAuthGroup: Record<string, string>,
): string[] => {
  const keys = new Set<string>();
  for (const channel of channels ?? []) {
    const authGroup = normalizeProviderKey(String(channel ?? ""));
    const owner = normalizeModelOwnerKey(ownerByAuthGroup[authGroup] ?? "");
    if (owner) keys.add(owner);
  }
  for (const detail of details ?? []) {
    const values = [
      detail.source,
      detail.name,
      ...(detail.default_tags ?? []),
      ...(detail.custom_tags ?? []),
      ...(detail.display_tags ?? []),
    ];
    for (const value of values) {
      const authGroup = normalizeProviderKey(String(value ?? ""));
      const owner = normalizeModelOwnerKey(ownerByAuthGroup[authGroup] ?? "");
      if (owner) keys.add(owner);
    }
  }
  return Array.from(keys);
};

export function CcSwitchImportSettingsPage() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  const { notify } = useToast();
  const [configs, setConfigs] = useState<CcSwitchImportConfigListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [draft, setDraft] = useState<CcSwitchImportConfigListItem>(() =>
    createConfigDraft(NEW_PRESET_CLIENT),
  );
  // The apps this backend accepts. A backend without the `client-types` field predates
  // OpenCode / OpenClaw / Hermes and would reject them on save.
  const [clientTypes, setClientTypes] = useState<readonly CcSwitchClientType[]>(
    LEGACY_CC_SWITCH_CLIENT_TYPES,
  );
  // Fields beyond the base row (the Codex context window) are shown and sent only when the
  // backend reports it stores them.
  const [capabilities, setCapabilities] = useState<CcSwitchImportCapabilities>(
    NO_CC_SWITCH_IMPORT_CAPABILITIES,
  );
  const [pendingDelete, setPendingDelete] = useState<CcSwitchImportConfigListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [channelGroupsLoading, setChannelGroupsLoading] = useState(false);
  const [channelGroupOptions, setChannelGroupOptions] = useState<CcSwitchChannelGroupOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    setChannelGroupsLoading(true);
    Promise.all([
      channelGroupsApi.list(),
      modelsApi.getAuthGroupModelOwnerMappingMap().catch(() => ({})),
    ])
      .then(([items, ownerMappings]) => {
        if (cancelled) return;
        setChannelGroupOptions(
          items
            .filter((item) => item.implicit !== true || item.name === "default")
            .map((item) => ({
              value: String(item.name ?? "")
                .trim()
                .toLowerCase(),
              label: String(item.name ?? "")
                .trim()
                .toLowerCase(),
              description:
                typeof item.description === "string" && item.description.trim()
                  ? item.description.trim()
                  : undefined,
              routePath: Array.isArray(item["path-routes"]) ? item["path-routes"][0] : "",
              allowedModels: Array.isArray(item["allowed-models"]) ? item["allowed-models"] : [],
              excludedModels: Array.isArray(item["excluded-models"]) ? item["excluded-models"] : [],
              followUpstreamModels: item["follow-upstream-models"] === true,
              discoveredModels: Array.isArray(item["discovered-models"])
                ? item["discovered-models"]
                : [],
              channels: Array.isArray(item.channels) ? item.channels : [],
              modelOwnerKeys: getChannelGroupModelOwnerKeys(item.channelDetails, item.channels),
              authoritativeModelOwnerKeys: getChannelGroupMappedModelOwnerKeys(
                item.channelDetails,
                item.channels,
                ownerMappings,
              ),
            }))
            .filter((item) => item.value)
            .sort((left, right) => left.label.localeCompare(right.label)),
        );
      })
      .catch(() => {
        if (cancelled) return;
        setChannelGroupOptions([]);
      })
      .finally(() => {
        if (!cancelled) setChannelGroupsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    ccSwitchImportConfigsApi
      .snapshot()
      .then((snapshot) => {
        if (cancelled) return;
        setConfigs(snapshot.configs);
        setClientTypes(snapshot.clientTypes ?? LEGACY_CC_SWITCH_CLIENT_TYPES);
        setCapabilities(snapshot.capabilities);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // 读不到时表格显示出错态和「重试」，不是一张看起来「还没有配置」的空表。
        setLoadError(error instanceof Error ? error.message : "");
        setConfigs([]);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const columns = useMemo<DataGridColumn<CcSwitchImportConfigListItem>[]>(
    () => [
      {
        id: "client",
        header: t("ccswitch.config_table_client"),
        width: 224,
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-3">
            <CcSwitchClientIcon clientType={row.clientType} className="h-5 w-5" />
            <div className="min-w-0">
              <div className="truncate font-medium text-sn-label">
                {t(getCcSwitchClientConfig(row.clientType).labelKey)}
              </div>
              <div className="truncate font-mono text-xs text-sn-label3">{row.routePath || "/"}</div>
            </div>
          </div>
        ),
      },
      {
        id: "provider",
        header: t("ccswitch.config_table_provider"),
        width: GRID_WIDTH.nameStacked,
        overflowTooltip: (row) =>
          row.note ? `${row.providerName}\n${row.note}` : row.providerName,
        cell: (row) => (
          <div className="min-w-0">
            <div className="truncate font-medium text-sn-label">
              {row.providerName}
            </div>
            <div className="truncate text-xs text-sn-label3">
              {row.note || t("ccswitch.config_no_remark")}
            </div>
          </div>
        ),
      },
      {
        id: "model",
        header: t("ccswitch.config_table_model"),
        width: GRID_WIDTH.name,
        overflowTooltip: (row) => {
          const models = row.clientType === "claude" ? [] : getRouteModels(row);
          return models.length > 1 ? models.join("\n") : getPrimaryModel(row);
        },
        cell: (row) => {
          const primary = getPrimaryModel(row);
          const others =
            row.clientType === "claude"
              ? 0
              : getRouteModels(row).filter((model) => model !== primary).length;
          const group = (row.allowedChannelGroups[0] ?? "").trim().toLowerCase();
          const refused = presetModelsRefusedByGroup(
            row,
            channelGroupOptions.find((option) => option.value === group),
          );
          const refusedMessage = t("ccswitch.config_unserved_models", {
            group,
            models: refused.join(", "),
          });
          return (
            <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
              <span
                className={`inline-flex min-w-0 overflow-hidden text-ellipsis whitespace-nowrap rounded-md px-2 py-1 font-mono text-xs ${NEUTRAL_TAG}`}
              >
                {primary}
              </span>
              {others > 0 ? (
                <span className="shrink-0 text-xs text-sn-label3">
                  {t("ccswitch.config_table_more_models", { count: others })}
                </span>
              ) : null}
              {refused.length > 0 ? (
                <HoverTooltip content={refusedMessage} className="shrink-0">
                  <TriangleAlert
                    size={14}
                    role="img"
                    aria-label={refusedMessage}
                    data-testid="ccswitch-row-unserved-models"
                    className="text-amber-600 dark:text-amber-300"
                  />
                </HoverTooltip>
              ) : null}
            </span>
          );
        },
      },
      {
        id: "groups",
        header: t("ccswitch.config_table_groups"),
        width: GRID_WIDTH.nameStacked,
        overflowTooltip: (row) =>
          row.allowedChannelGroups.length > 0 ? row.allowedChannelGroups.join(", ") : null,
        cell: (row) =>
          row.allowedChannelGroups.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {row.allowedChannelGroups.map((group) => (
                <span
                  key={group}
                  className={`rounded-full px-2 py-1 text-xs font-medium ${NEUTRAL_TAG}`}
                >
                  {group}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-xs text-sn-label3">
              {t("ccswitch.import_channel_group_none")}
            </span>
          ),
      },
      {
        id: "actions",
        header: t("ccswitch.config_table_actions"),
        ...GRID_ROW_ACTIONS_COLUMN,
        cell: (row) => (
          <GridRowActions
            actions={[
              {
                key: "edit",
                label: t("ccswitch.config_edit"),
                icon: <Pencil />,
                onClick: () => {
                  setModalMode("edit");
                  setDraft(row);
                  setModalOpen(true);
                },
              },
              {
                key: "delete",
                label: t("ccswitch.config_delete"),
                icon: <Trash2 />,
                destructive: true,
                onClick: () => setPendingDelete(row),
              },
            ]}
          />
        ),
      },
    ],
    [channelGroupOptions, t],
  );

  const persistConfigs = async (next: CcSwitchImportConfigListItem[]) => {
    const normalized = normalizeCcSwitchImportConfigList(next);
    await ccSwitchImportConfigsApi.replace(normalized, capabilities);
    setConfigs(normalized);
  };
  const importBaseUrl = auth?.state.apiBase || detectApiBaseFromLocation();

  return (
    <div data-page-fill="md" className="space-y-6 md:flex md:min-h-0 md:flex-1 md:flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 md:shrink-0">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-normal text-sn-label">
            {t("ccswitch.settings_title")}
          </h2>
          <p className="max-w-3xl text-sm text-sn-label2">
            {t("ccswitch.settings_description")}
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setModalMode("create");
            setDraft(createConfigDraft(NEW_PRESET_CLIENT));
            setModalOpen(true);
          }}
        >
          <Plus size={14} />
          {t("ccswitch.config_new")}
        </Button>
      </div>

      {/* 外壳内容区就是页面面板：配置列表是页面里的一个分区（flat），不再包一张卡。 */}
      <Card
        flat
        title={t("ccswitch.config_table_title")}
        description={
          <NumberFlowText
            template={t("ccswitch.config_table_description", {
              count: configs.length,
              skipInterpolation: true,
            })}
            tokens={{ count: { value: configs.length, format: (v) => Math.round(v).toLocaleString() } }}
          />
        }
        className="md:flex md:min-h-0 md:flex-1 md:flex-col"
        bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
      >
        <DataGrid<CcSwitchImportConfigListItem>
          fill
          id="ccswitch-import-configs"
          label={t("ccswitch.config_table_caption")}
          rows={configs}
          columns={columns}
          rowKey={(row) => row.id}
          loading={loading}
          error={loadError === null ? null : loadError || t("common.load_failed")}
          onRetry={() => setReloadToken((value) => value + 1)}
          empty={{ title: t("ccswitch.config_list_empty") }}
        />
      </Card>

      <CcSwitchImportConfigModal
        open={modalOpen}
        mode={modalMode}
        value={draft}
        baseUrl={importBaseUrl}
        channelGroupOptions={channelGroupOptions}
        channelGroupsLoading={channelGroupsLoading}
        clientTypes={clientTypes}
        codexContextWindowSupported={capabilities.codexContextWindow}
        onClose={() => setModalOpen(false)}
        onSave={async (value) => {
          const next =
            modalMode === "edit"
              ? configs.map((item) => (item.id === value.id ? value : item))
              : [value, ...configs];
          try {
            await persistConfigs(next);
            setModalOpen(false);
            notify({
              type: "success",
              message: t(
                modalMode === "edit" ? "ccswitch.config_updated" : "ccswitch.config_created",
              ),
            });
          } catch (error: unknown) {
            notify({
              type: "error",
              message: error instanceof Error ? error.message : t("common.save_failed"),
            });
          }
        }}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={t("ccswitch.config_delete_title")}
        description={t("ccswitch.config_delete_lead")}
        subject={
          pendingDelete ? (
            <span className="flex min-w-0 items-center justify-between gap-3">
              <span className="truncate font-medium">{pendingDelete.providerName}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium ${NEUTRAL_TAG}`}>
                {t(getCcSwitchClientConfig(pendingDelete.clientType).labelKey)}
              </span>
            </span>
          ) : null
        }
        consequences={[t("ccswitch.config_delete_consequence")]}
        confirmText={t("ccswitch.config_delete_confirm")}
        // 异步删除期间锁住按钮，避免连点删两次。
        busy={deleting}
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeleting(true);
          try {
            await persistConfigs(configs.filter((item) => item.id !== pendingDelete.id));
            setPendingDelete(null);
            notify({ type: "success", message: t("ccswitch.config_deleted") });
          } catch (error: unknown) {
            notify({
              type: "error",
              message: error instanceof Error ? error.message : t("common.save_failed"),
            });
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
