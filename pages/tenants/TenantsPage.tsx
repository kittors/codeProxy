import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Ban, CalendarClock, Eye, Pencil, Plus, UserCog } from "@code-proxy/ui/icons";
import { identityApi, type TenantAdminIdentity, type TenantIdentity } from "@code-proxy/api-client";
import {
  Button,
  DataGrid,
  gridRowActionsColumn,
  GRID_WIDTH,
  GridRowActions,
  PageHeader,
  SecretRevealModal,
  StatusTag,
  useToast,
  type DataGridColumn,
} from "@code-proxy/ui";
import { PermissionGate } from "@app/providers/PermissionGate";
import { useAuth } from "@app/providers/AuthProvider";
import { AccountProfileModal, useLoginAddress } from "@features/identity-rules";
import { resolvePasswordApiError } from "@features/password-policy";
import { normalizeUsername } from "@code-proxy/domain";
import { CreateTenantModal, type CreateTenantForm } from "./CreateTenantModal";
import { EditTenantModal, type EditTenantValues } from "./EditTenantModal";
import {
  TenantAdminPasswordModal,
  TenantAdminsModal,
  type TenantAdminPasswordForm,
} from "./TenantAdminModals";
import { DisableTenantConfirm, RenewTenantModal, TenantDetailsModal } from "./TenantDialogs";
import { toIsoDateTime } from "./tenantForm";

export function TenantsPage() {
  const { notify } = useToast();
  const { t, i18n } = useTranslation();
  const {
    state: { principal },
    can,
  } = useAuth();
  const loginAddress = useLoginAddress();
  const [items, setItems] = useState<TenantIdentity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailsTenant, setDetailsTenant] = useState<TenantIdentity | null>(null);
  const [editTenant, setEditTenant] = useState<TenantIdentity | null>(null);
  const [renewTenant, setRenewTenant] = useState<TenantIdentity | null>(null);
  const [disableTenant, setDisableTenant] = useState<TenantIdentity | null>(null);
  const [adminsOf, setAdminsOf] = useState<string | null>(null);
  const [renameAdmin, setRenameAdmin] = useState<TenantAdminIdentity | null>(null);
  const [passwordAdmin, setPasswordAdmin] = useState<TenantAdminIdentity | null>(null);
  /** 刚建好或刚改过密码的账号：地址、用户名、密码一起给出，整组复制给对方。 */
  const [handover, setHandover] = useState<{ username: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const adminsTenant = items.find((item) => item.id === adminsOf) ?? null;
  // 旧后端的列表不带管理员，也没有改名改密的接口。
  const showAdmins = items.some((item) => item.admins);
  const manageAdmins = showAdmins && Boolean(principal?.platform_admin);

  const tenantName = useCallback(
    (tenant: TenantIdentity) => (tenant.type === "system" ? t("shell.system_tenant") : tenant.name),
    [t],
  );

  // ponytail: reuse auth_files picker labels; promote to common.* if more pages need them
  const dateTimePickerLabels = useMemo(
    () => ({
      picker: t("auth_files.subscription_date_picker"),
      open: t("auth_files.subscription_date_picker_open"),
      previousMonth: t("auth_files.subscription_date_picker_previous_month"),
      nextMonth: t("auth_files.subscription_date_picker_next_month"),
      today: t("auth_files.subscription_date_picker_today"),
      clear: t("auth_files.subscription_date_picker_clear"),
      hour: t("auth_files.subscription_date_picker_hour"),
      minute: t("auth_files.subscription_date_picker_minute"),
    }),
    [t],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems((await identityApi.tenants()).items ?? []);
      setLoadError(null);
    } catch (error) {
      // 读不到列表时表格显示出错态和「重试」，不再是一张看起来「没有租户」的空表。
      setLoadError(error instanceof Error ? error.message : "");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      success: string,
      // Lets a caller translate a failure it recognises. Without it every
      // rejection fell through to error.message, which is the server's English
      // text — the reason a bad tenant admin password surfaced as an English
      // toast even though the panel had the translations for it.
      resolveError?: (error: unknown) => string | null,
    ) => {
      setBusy(true);
      try {
        await action();
        await load();
        notify({ type: "success", message: success });
        return true;
      } catch (error) {
        const resolved = resolveError?.(error) ?? null;
        notify({
          type: "error",
          message:
            resolved ??
            (error instanceof Error ? error.message : t("identity_admin.operation_failed")),
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load, notify, t],
  );

  const statusLabel = useCallback(
    (status: TenantIdentity["effective_status"]) =>
      t(
        status === "active"
          ? "identity_admin.status_active"
          : status === "expired"
            ? "identity_admin.status_expired"
            : status === "suspended"
              ? "identity_admin.status_suspended"
              : "identity_admin.status_disabled",
      ),
    [t],
  );

  const columns = useMemo<DataGridColumn<TenantIdentity>[]>(
    () => [
      {
        id: "tenant",
        skeleton: "two-line",
        header: t("identity_admin.tenant"),
        width: 256,
        cell: (item) => (
          <div className="min-w-0">
            <div className="truncate font-medium text-sn-label">{tenantName(item)}</div>
            <div className="truncate text-xs text-sn-label3">{item.slug}</div>
          </div>
        ),
      },
      ...(showAdmins
        ? [
            {
              id: "admins",
              header: t("identity_admin.admin_username"),
              width: GRID_WIDTH.name,
              cell: (item: TenantIdentity) => {
                const [first, ...others] = item.admins ?? [];
                if (!first) {
                  return <span className="text-sn-warning">{t("identity_admin.no_admin")}</span>;
                }
                return (
                  <div className="truncate">
                    {first.username}
                    {others.length ? (
                      <span className="text-sn-label3">{` +${others.length}`}</span>
                    ) : null}
                  </div>
                );
              },
            },
          ]
        : []),
      {
        id: "status",
        header: t("identity_admin.status"),
        width: GRID_WIDTH.status,
        cell: (item) => (
          <StatusTag
            tone={
              item.effective_status === "active"
                ? "ok"
                : item.effective_status === "expired"
                  ? "warn"
                  : "bad"
            }
          >
            {statusLabel(item.effective_status)}
          </StatusTag>
        ),
      },
      {
        id: "expires",
        header: t("identity_admin.expires"),
        width: GRID_WIDTH.timestamp,
        cell: (item) =>
          item.expires_at
            ? new Date(item.expires_at).toLocaleString(i18n.language)
            : t("identity_admin.never_expires"),
      },
      {
        id: "version",
        header: t("identity_admin.version"),
        width: GRID_WIDTH.badge,
        cell: (item) => item.version,
      },
      {
        id: "actions",
        header: t("identity_admin.actions"),
        ...gridRowActionsColumn(
          (can("platform.tenants.update") ? 4 : 1) + (manageAdmins ? 1 : 0),
        ),
        cell: (item) => {
          // 没有权限：整列都没有这几个按钮（visible）。系统租户：只是这一行不能改，
          // 位置留空（unavailable），查看按钮和别的行对齐。
          const canUpdateTenants = can("platform.tenants.update");
          const isSystemTenant = item.type === "system";
          return (
            <GridRowActions
              maxInline={5}
              moreLabel={t("common.more_actions")}
              actions={[
                {
                  key: "view",
                  label: t("identity_admin.view"),
                  icon: <Eye size={14} />,
                  onClick: () => setDetailsTenant(item),
                },
                {
                  key: "edit",
                  label: t("identity_admin.edit"),
                  icon: <Pencil size={14} />,
                  visible: canUpdateTenants,
                  unavailable: isSystemTenant,
                  onClick: () => setEditTenant(item),
                },
                {
                  key: "admins",
                  label: t("identity_admin.tenant_admins"),
                  icon: <UserCog size={14} />,
                  visible: manageAdmins,
                  unavailable: isSystemTenant,
                  onClick: () => setAdminsOf(item.id),
                },
                {
                  key: "renew",
                  label: t("identity_admin.renew"),
                  icon: <CalendarClock size={14} />,
                  visible: canUpdateTenants,
                  unavailable: isSystemTenant,
                  onClick: () => setRenewTenant(item),
                },
                {
                  key: "disable",
                  label: t("identity_admin.disable"),
                  icon: <Ban size={14} />,
                  visible: canUpdateTenants,
                  unavailable: isSystemTenant,
                  destructive: true,
                  onClick: () => setDisableTenant(item),
                },
              ]}
            />
          );
        },
      },
    ],
    [can, i18n.language, manageAdmins, showAdmins, statusLabel, t, tenantName],
  );

  /** 创建成功返回 null；服务端拒绝管理员密码时返回该错误，由弹窗显示在密码框下。 */
  const createTenant = async (form: CreateTenantForm): Promise<string | null> => {
    const expiresAtIso = toIsoDateTime(form.expires_at);
    if (!expiresAtIso) return null; // 弹窗已按同一规则拦下，这里只为类型收窄。
    let policyError: string | null = null;
    const success = await run(
      () =>
        identityApi.createTenant({
          ...form,
          expires_at: expiresAtIso,
        }),
      t("identity_admin.tenant_created"),
      (error) => {
        // A server-side password rejection belongs under the field, exactly
        // where the local check would have put it.
        policyError = resolvePasswordApiError(error, t);
        return policyError;
      },
    );
    if (success) {
      setCreateOpen(false);
      setHandover({
        username: normalizeUsername(form.admin_username),
        password: form.admin_password,
      });
    }
    return policyError;
  };

  const renameTenantAdmin = async (changes: { username?: string; display_name?: string }) => {
    if (!adminsTenant || !renameAdmin) return;
    await identityApi.renameTenantAdmin(adminsTenant.id, renameAdmin.id, {
      ...changes,
      version: renameAdmin.version,
    });
    setRenameAdmin(null);
    notify({ type: "success", message: t("identity_admin.account_renamed") });
    await load();
  };

  const setAdminPassword = async (form: TenantAdminPasswordForm): Promise<string | null> => {
    if (!adminsTenant || !passwordAdmin) return null;
    let policyError: string | null = null;
    let generated = "";
    const success = await run(
      async () => {
        const saved = await identityApi.setTenantAdminPassword(
          adminsTenant.id,
          passwordAdmin.id,
          form,
        );
        generated = saved.generated_password;
      },
      t("identity_admin.password_reset"),
      (error) => {
        policyError = resolvePasswordApiError(error, t);
        return policyError;
      },
    );
    if (success) {
      setPasswordAdmin(null);
      setHandover({ username: passwordAdmin.username, password: generated || form.password });
    }
    return policyError;
  };

  const saveTenant = async (values: EditTenantValues) => {
    if (!editTenant) return;
    const success = await run(
      () =>
        identityApi.updateTenant(editTenant.id, {
          ...values,
          version: editTenant.version,
        }),
      t("identity_admin.tenant_details_updated"),
    );
    if (success) setEditTenant(null);
  };

  const renew = async (expiresAtIso: string) => {
    if (!renewTenant) return;
    const success = await run(
      () =>
        identityApi.updateTenant(renewTenant.id, {
          expires_at: expiresAtIso,
          version: renewTenant.version,
        }),
      t("identity_admin.tenant_expiry_updated"),
    );
    if (success) setRenewTenant(null);
  };

  return (
    <section data-page-fill="always" className="flex flex-1 flex-col">
      {/* 不再包一层卡片：外壳内容区就是这一页的面板，标题和表格直接落在上面（同请求日志页）。 */}
      <div className="flex min-h-0 flex-1 flex-col">
        <PageHeader
          title={t("shell.nav_tenants")}
          description={t("identity_admin.tenants_description")}
          actions={
            <PermissionGate permission="platform.tenants.create">
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus size={16} />
                {t("identity_admin.new_tenant")}
              </Button>
            </PermissionGate>
          }
        />

        {/* 表格 fill 铺满页面剩余高度、再多就内部滚动：加载、空、行少、行多都是同一个框，分页条和横向滚动条不随行数移动；不设最小高度保底——页面高度被窗口钉死，保底只会在矮窗口下把表格挤出页面（见请求日志页）。 */}
        <div className="flex min-h-0 flex-1 flex-col">
          <DataGrid<TenantIdentity>
            fill
            id="identity-tenants"
            label={t("identity_admin.tenants_title")}
            rows={items}
            columns={columns}
            rowKey={(item) => item.id}
            loading={loading}
            error={loadError === null ? null : loadError || t("identity_admin.operation_failed")}
            onRetry={() => void load()}
            empty={{ title: t("identity_admin.no_tenants") }}
          />
        </div>
      </div>

      <CreateTenantModal
        open={createOpen}
        busy={busy}
        locale={i18n.language}
        dateTimePickerLabels={dateTimePickerLabels}
        onSubmit={createTenant}
        onClose={() => setCreateOpen(false)}
      />

      <TenantDetailsModal
        tenant={detailsTenant}
        name={detailsTenant ? tenantName(detailsTenant) : ""}
        statusLabel={statusLabel}
        locale={i18n.language}
        onClose={() => setDetailsTenant(null)}
      />

      <EditTenantModal
        tenant={editTenant}
        busy={busy}
        locale={i18n.language}
        onSubmit={(values) => void saveTenant(values)}
        onClose={() => setEditTenant(null)}
      />

      <RenewTenantModal
        tenant={renewTenant}
        name={renewTenant ? tenantName(renewTenant) : ""}
        busy={busy}
        locale={i18n.language}
        dateTimePickerLabels={dateTimePickerLabels}
        onSubmit={(iso) => void renew(iso)}
        onClose={() => setRenewTenant(null)}
      />

      <TenantAdminsModal
        tenant={adminsTenant}
        name={adminsTenant ? tenantName(adminsTenant) : ""}
        locale={i18n.language}
        onRename={setRenameAdmin}
        onSetPassword={setPasswordAdmin}
        onClose={() => setAdminsOf(null)}
      />

      <AccountProfileModal
        account={renameAdmin}
        onSubmit={renameTenantAdmin}
        onClose={() => setRenameAdmin(null)}
      />

      <TenantAdminPasswordModal
        admin={passwordAdmin}
        busy={busy}
        onSubmit={setAdminPassword}
        onClose={() => setPasswordAdmin(null)}
      />

      <SecretRevealModal
        open={handover !== null}
        title={t("identity_admin.admin_handover_title")}
        description={t("identity_admin.admin_handover_desc")}
        items={
          handover
            ? [
                { label: t("identity_admin.login_address"), value: loginAddress },
                { label: t("identity_admin.username"), value: handover.username },
                { label: t("identity_admin.password"), value: handover.password },
              ]
            : []
        }
        onClose={() => setHandover(null)}
      />

      <DisableTenantConfirm
        tenant={disableTenant}
        name={disableTenant ? tenantName(disableTenant) : ""}
        busy={busy}
        onClose={() => setDisableTenant(null)}
        onConfirm={() => {
          if (!disableTenant) return;
          void run(
            () => identityApi.deleteTenant(disableTenant.id, disableTenant.version),
            t("identity_admin.tenant_disabled"),
          ).then((success) => {
            if (success) setDisableTenant(null);
          });
        }}
      />
    </section>
  );
}
