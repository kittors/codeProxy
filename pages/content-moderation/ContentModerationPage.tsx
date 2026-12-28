import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Activity,
  FlaskConical,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "@code-proxy/ui/icons";
import {
  contentModerationApi,
  NO_CONTENT_MODERATION_PROFILE_CAPABILITIES,
  type ContentModerationProfileCapabilities,
  type ContentModerationProfileView,
  type CreateContentModerationProfileInput,
  type PatchContentModerationProfileInput,
} from "@code-proxy/api-client";
import {
  Button,
  buttonClassName,
  GRID_WIDTH,
  Callout,
  Card,
  ConfirmModal,
  DataGrid,
  SettingGroup,
  GRID_ROW_ACTIONS_COLUMN,
  GridRowActions,
  PageHeader,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Tag,
  ToggleSwitch,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { ModerationChannelPickerModal } from "./components/ModerationChannelPickerModal";
import { ModerationMetricsModal } from "./components/ModerationMetricsModal";
import { ModerationTestModal } from "./components/ModerationTestModal";
import { ProfileEditorModal } from "./components/ProfileEditorModal";
import { SecretMaskingSwitch } from "./components/SecretMaskingSwitch";
import { WordPoliciesTab } from "./components/word-rules/WordPoliciesTab";
import { WordPoliciesSkeleton } from "./components/word-rules/WordPoliciesSkeleton";

/**
 * 页面的三个标签：敏感词（最常用，放第一个）、调用外部审核服务的审核配置、出站密钥脱敏。
 * 三者互不相干，各占一页，不再把开关和两种规则挤在同一屏。
 */
type PageTab = "words" | "profiles" | "masking";

const bindingCount = (profile: ContentModerationProfileView) =>
  Object.values(profile.binding_counts ?? {}).reduce((sum, count) => sum + (count ?? 0), 0);

const isPatchProfileInput = (
  input: CreateContentModerationProfileInput | PatchContentModerationProfileInput,
): input is PatchContentModerationProfileInput => "version" in input;

export function ContentModerationPage() {
  const { t } = useTranslation();
  const { notify } = useToast();
  const auth = useOptionalAuth();
  const canWrite = auth?.can("content_moderation.write") ?? true;
  const canTest = auth?.can("content_moderation.test") ?? true;
  const [profiles, setProfiles] = useState<ContentModerationProfileView[]>([]);
  const [capabilities, setCapabilities] = useState<ContentModerationProfileCapabilities>(
    NO_CONTENT_MODERATION_PROFILE_CAPABILITIES,
  );
  const [loading, setLoading] = useState(true);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modeUpdatingId, setModeUpdatingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorProfile, setEditorProfile] = useState<ContentModerationProfileView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContentModerationProfileView | null>(null);
  const [pickerProfile, setPickerProfile] = useState<ContentModerationProfileView | null>(null);
  const [testProfile, setTestProfile] = useState<ContentModerationProfileView | null>(null);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [tab, setTab] = useState<PageTab>("words");
  const [loaded, setLoaded] = useState(false);
  const [wordsDirty, setWordsDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<PageTab | null>(null);
  // 敏感词规则和密钥脱敏的接口只有新后端才有：后端没声明时不显示对应的标签，也不会去请求它。
  const wordsAvailable = capabilities.wordGuard;
  // 后端有新的「隐私脱敏」页时，这里只留一行指过去：设置和记录都在那边，这个开关只管密钥一项。
  const configCapabilities = useConfigCapabilities();
  const maskingMoved = configCapabilities.status === "ready" && configCapabilities.capabilities.privacyMasking;
  const activeTab: PageTab =
    (tab === "words" && !wordsAvailable) || (tab === "masking" && !capabilities.secretMasking)
      ? "profiles"
      : tab;

  // 敏感词页是按需挂载的：切到别的标签会卸载它，连同还没保存的草稿一起丢掉。
  // 有改动时先确认，和页内切换层级用同一套提示。
  const requestTab = (next: PageTab) => {
    if (next === activeTab) return;
    if (activeTab === "words" && wordsDirty) {
      setPendingTab(next);
      return;
    }
    setTab(next);
  };

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await contentModerationApi.listProfiles();
      setProfiles(list.items);
      setCapabilities(list.capabilities);
      setProfilesError(null);
    } catch (error) {
      // 读不到时表格显示出错态和「重试」，不是一张看起来「还没有审核配置」的空表。
      setProfilesError(error instanceof Error ? error.message : "");
    } finally {
      setLoading(false);
      // 读失败也算读过：按旧后端的能力显示，至少审核配置那一页能用。
      setLoaded(true);
    }
  }, [notify, t]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const openCreate = () => {
    setEditorProfile(null);
    setEditorOpen(true);
  };

  const openEdit = (profile: ContentModerationProfileView) => {
    setEditorProfile(profile);
    setEditorOpen(true);
  };

  const saveProfile = async (
    input: CreateContentModerationProfileInput | PatchContentModerationProfileInput,
  ) => {
    setSaving(true);
    try {
      let saved: ContentModerationProfileView;
      if (isPatchProfileInput(input)) {
        if (!editorProfile) return;
        saved = await contentModerationApi.patchProfile(editorProfile.id, input);
      } else {
        saved = await contentModerationApi.createProfile(input);
      }
      setProfiles((current) => {
        const exists = current.some((profile) => profile.id === saved.id);
        return exists
          ? current.map((profile) => (profile.id === saved.id ? saved : profile))
          : [...current, saved];
      });
      setEditorOpen(false);
      setEditorProfile(null);
      notify({ type: "success", message: t("content_moderation.profile_saved") });
    } catch (error) {
      notify({
        type: "error",
        message:
          error instanceof Error ? error.message : t("content_moderation.profile_save_failed"),
      });
    } finally {
      setSaving(false);
    }
  };

  const deleteProfile = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await contentModerationApi.deleteProfile(deleteTarget.id);
      setProfiles((current) => current.filter((profile) => profile.id !== deleteTarget.id));
      setDeleteTarget(null);
      notify({ type: "success", message: t("content_moderation.profile_deleted") });
    } catch (error) {
      notify({
        type: "error",
        message:
          error instanceof Error ? error.message : t("content_moderation.profile_delete_failed"),
      });
    } finally {
      setDeleting(false);
    }
  };

  const updateProfileMode = useCallback(
    async (profile: ContentModerationProfileView, enabled: boolean) => {
      if (enabled && profile.keyword_mode !== "keyword_only" && !profile.api_key_configured) {
        notify({
          type: "error",
          message: t("content_moderation.enable_api_key_required"),
        });
        return;
      }

      setModeUpdatingId(profile.id);
      try {
        const saved = await contentModerationApi.patchProfile(profile.id, {
          mode: enabled ? "pre_block" : "off",
          version: profile.version,
        });
        setProfiles((current) => current.map((item) => (item.id === saved.id ? saved : item)));
        notify({ type: "success", message: t("content_moderation.profile_mode_updated") });
      } catch (error) {
        notify({
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : t("content_moderation.profile_mode_update_failed"),
        });
        await loadProfiles();
      } finally {
        setModeUpdatingId(null);
      }
    },
    [loadProfiles, notify, t],
  );

  const columns = useMemo<DataGridColumn<ContentModerationProfileView>[]>(
    () => [
      {
        id: "name",
        header: t("content_moderation.profile_name"),
        width: GRID_WIDTH.badgeGroup,
        className: "font-medium text-sn-label",
        cell: (profile) => profile.name,
      },
      {
        id: "mode",
        header: t("content_moderation.enabled"),
        width: GRID_WIDTH.toggle,
        cell: (profile) => {
          const enabled = profile.mode === "pre_block";
          return (
            <div className="flex items-center gap-2">
              <ToggleSwitch
                checked={enabled}
                disabled={!canWrite || modeUpdatingId !== null}
                ariaLabel={t("content_moderation.toggle_enabled", { name: profile.name })}
                onCheckedChange={(next) => void updateProfileMode(profile, next)}
              />
              <span className="text-xs text-sn-label2">
                {enabled
                  ? t("content_moderation.mode_pre_block")
                  : t("content_moderation.mode_off")}
              </span>
            </div>
          );
        },
      },
      {
        id: "method",
        header: t("content_moderation.moderation_method"),
        width: GRID_WIDTH.badgeGroup,
        className: "text-sn-label2",
        cell: (profile) => t(`content_moderation.keyword_mode_${profile.keyword_mode}`),
      },
      {
        id: "backend",
        header: t("content_moderation.backend"),
        width: GRID_WIDTH.badgeGroup,
        cell: (profile) => <Tag>{t(`content_moderation.backend_${profile.backend}`)}</Tag>,
      },
      {
        id: "endpoint",
        header: t("content_moderation.endpoint_model"),
        width: 240,
        cell: (profile) => (
          <div className="min-w-0 text-xs">
            <p className="truncate font-mono text-sn-label2">
              {profile.base_url}
            </p>
            <p className="mt-1 truncate text-sn-label3">{profile.model}</p>
          </div>
        ),
      },
      {
        id: "apiKey",
        header: t("content_moderation.api_key"),
        width: GRID_WIDTH.name,
        cell: (profile) =>
          profile.api_key_configured ? (
            <span className="font-mono text-xs text-sn-label2 colorful:text-emerald-700 colorful:dark:text-emerald-200">
              {profile.api_key_masked ?? "****"}
            </span>
          ) : (
            <span className="text-xs text-sn-label3">{t("content_moderation.not_configured")}</span>
          ),
      },
      {
        id: "bindings",
        header: t("content_moderation.bindings"),
        width: GRID_WIDTH.badgeStacked,
        cell: (profile) => (
          <div className="text-xs text-sn-label2">
            <p>{t("content_moderation.binding_total", { count: bindingCount(profile) })}</p>
            <p className="mt-1 text-sn-label3">
              {t("content_moderation.binding_breakdown", {
                auth: profile.binding_counts.auth_file ?? 0,
                keys: profile.binding_counts.provider_key ?? 0,
                providers: profile.binding_counts.provider ?? 0,
              })}
            </p>
          </div>
        ),
      },
      {
        id: "updated",
        header: t("content_moderation.updated_at"),
        width: GRID_WIDTH.timestamp,
        cell: (profile) => (
          <span className="text-xs tabular-nums text-sn-label2">
            {new Intl.DateTimeFormat(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(profile.updated_at))}
          </span>
        ),
      },
      {
        id: "actions",
        header: t("content_moderation.actions"),
        ...GRID_ROW_ACTIONS_COLUMN,
        cell: (profile) => (
          <GridRowActions
            moreLabel={t("content_moderation.more_actions")}
            // 常用的放前面平铺（编辑、绑定渠道、测试），查看状态和删除收进「更多」，四个位置放得下、不溢出列宽。
            actions={[
              {
                key: "edit",
                label: t("content_moderation.edit_profile"),
                icon: <Pencil size={16} />,
                onClick: () => openEdit(profile),
                visible: canWrite,
              },
              {
                key: "channels",
                label: t("content_moderation.manage_channels"),
                icon: <Link2 size={16} />,
                onClick: () => setPickerProfile(profile),
                visible: canWrite,
              },
              {
                key: "test",
                label: t("content_moderation.test_profile"),
                icon: <FlaskConical size={16} />,
                onClick: () => setTestProfile(profile),
                visible: canTest,
              },
              {
                key: "metrics",
                label: t("content_moderation.view_status"),
                icon: <Activity size={16} />,
                onClick: () => setMetricsOpen(true),
              },
              {
                key: "delete",
                label: t("content_moderation.delete_profile"),
                icon: <Trash2 size={16} />,
                onClick: () => setDeleteTarget(profile),
                destructive: true,
                visible: canWrite,
              },
            ]}
          />
        ),
      },
    ],
    [canTest, canWrite, modeUpdatingId, t, updateProfileMode],
  );

  const profilesCard = (
    /* 外壳内容区就是页面面板：这里是页面分区（flat），不再包一张大卡。 */
    <Card
      flat
      className="md:flex md:min-h-0 md:flex-1 md:flex-col"
      bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
      title={t("content_moderation.tab_profiles")}
      description={t("content_moderation.description")}
      actions={
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadProfiles()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </Button>
          {canWrite ? (
            <Button size="sm" variant="primary" onClick={openCreate}>
              <Plus size={14} />
              {t("content_moderation.create_profile")}
            </Button>
          ) : null}
        </div>
      }
    >
      <DataGrid<ContentModerationProfileView>
        fill
        id="content-moderation-profiles"
        label={t("content_moderation.table_caption")}
        rows={profiles}
        columns={columns}
        rowKey={(profile) => profile.id}
        loading={loading}
        error={
          profilesError === null
            ? null
            : profilesError || t("content_moderation.profiles_load_failed")
        }
        onRetry={() => void loadProfiles()}
        empty={{
          scene: "inbox",
          title: t("content_moderation.empty_title"),
          description: t("content_moderation.empty_description"),
        }}
      />
    </Card>
  );

  // 各标签的高度模式不同：敏感词在宽屏是左右两栏、各自滚动，窄屏上下堆叠随页面流动；审核配置是
  // 整页一张表（桌面宽度钉满）；密钥脱敏只是一小段设置，随内容流动。
  const pageFill = activeTab === "words" ? "lg" : activeTab === "profiles" ? "md" : undefined;

  return (
    <div data-page-fill={loaded ? pageFill : "lg"} className="flex flex-1 flex-col">
      {wordsAvailable || capabilities.secretMasking ? (
        <Tabs value={activeTab} onValueChange={(next) => requestTab(next as PageTab)}>
          <PageHeader title={t("shell.nav_content_moderation")}>
            <TabsList>
              {wordsAvailable ? (
                <TabsTrigger value="words">{t("content_moderation.tab_words")}</TabsTrigger>
              ) : null}
              <TabsTrigger value="profiles">{t("content_moderation.tab_profiles")}</TabsTrigger>
              {capabilities.secretMasking ? (
                <TabsTrigger value="masking">{t("content_moderation.tab_masking")}</TabsTrigger>
              ) : null}
            </TabsList>
          </PageHeader>
        </Tabs>
      ) : (
        <PageHeader title={t("shell.nav_content_moderation")}>
          {/* 有哪几个页签要等后端声明能力，先占住这一行，免得内容往下跳。 */}
          {loaded ? null : <Skeleton className="h-8 w-52" rounded="full" />}
        </PageHeader>
      )}

      {!loaded ? (
        <WordPoliciesSkeleton />
      ) : activeTab === "words" ? (
        <WordPoliciesTab
          canWrite={canWrite}
          canTest={canTest}
          portalSupported={capabilities.wordPortal}
          onDirtyChange={setWordsDirty}
        />
      ) : activeTab === "masking" && maskingMoved ? (
        <Callout
          tone="neutral"
          title={t("content_moderation.secret_masking.moved_title")}
          actions={
            // 线上 /manage 是 BrowserRouter（basename /manage），本地开发是 HashRouter：手写 href 总有一边
            // 指错地方（hash 链接在 /manage 下点了不跳），只有路由的 Link 两边都对
            <Link to="/runtime/privacy-masking" className={buttonClassName({ size: "sm", variant: "secondary" })}>
              {t("content_moderation.secret_masking.moved_open")}
            </Link>
          }
        >
          {t("content_moderation.secret_masking.moved_desc")}
        </Callout>
      ) : activeTab === "masking" ? (
        <section className="max-w-3xl space-y-3">
          <h3 className="text-base font-semibold text-sn-label">
            {t("content_moderation.secret_masking.label")}
          </h3>
          <p className="text-xs leading-5 text-sn-label3">
            {t("content_moderation.secret_masking.explainer")}
          </p>
          <SettingGroup>
            <div className="px-4 py-3">
              <SecretMaskingSwitch canWrite={canWrite} />
            </div>
          </SettingGroup>
        </section>
      ) : (
        profilesCard
      )}

      <ProfileEditorModal
        open={editorOpen}
        profile={editorProfile}
        capabilities={capabilities}
        saving={saving}
        onClose={() => {
          if (saving) return;
          setEditorOpen(false);
          setEditorProfile(null);
        }}
        onSave={saveProfile}
      />

      <ModerationChannelPickerModal
        open={pickerProfile !== null}
        profile={pickerProfile}
        profiles={profiles}
        onClose={() => setPickerProfile(null)}
        onBindingsChanged={() => void loadProfiles()}
      />

      <ModerationTestModal profile={testProfile} onClose={() => setTestProfile(null)} />

      <ModerationMetricsModal open={metricsOpen} onClose={() => setMetricsOpen(false)} />

      <ConfirmModal
        open={pendingTab !== null}
        title={t("content_moderation.words.discard_title")}
        description={t("content_moderation.words.discard_description")}
        confirmText={t("content_moderation.words.discard_confirm")}
        variant="warning"
        onClose={() => setPendingTab(null)}
        onConfirm={() => {
          if (pendingTab) setTab(pendingTab);
          setPendingTab(null);
        }}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={t("content_moderation.delete_profile_title", { name: deleteTarget?.name ?? "" })}
        description={t("content_moderation.delete_lead")}
        subject={
          deleteTarget ? (
            <span className="flex min-w-0 items-center justify-between gap-3">
              <span className="truncate font-medium">{deleteTarget.name}</span>
              <span className="shrink-0 text-xs text-sn-label3">
                {t(`content_moderation.backend_${deleteTarget.backend}`)} ·{" "}
                {t(`content_moderation.keyword_mode_${deleteTarget.keyword_mode}`)}
              </span>
            </span>
          ) : null
        }
        consequences={[t("content_moderation.delete_consequence_settings")]}
        confirmText={t("content_moderation.delete_confirm")}
        busy={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void deleteProfile()}
      >
        {/* 服务端拒绝删除仍有渠道绑定的配置：提前说清楚，并指向能解绑的地方。 */}
        {deleteTarget && bindingCount(deleteTarget) > 0 ? (
          <Callout tone="warning">
            {t("content_moderation.delete_blocked_bindings", {
              count: bindingCount(deleteTarget),
            })}
          </Callout>
        ) : null}
      </ConfirmModal>
    </div>
  );
}
