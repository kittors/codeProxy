import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, Pencil, RefreshCw, UserCog } from "@code-proxy/ui/icons";
import type { TenantAdminIdentity, TenantIdentity } from "@code-proxy/api-client";
import {
  Avatar,
  Button,
  Callout,
  CheckboxField,
  ChoiceCards,
  DetailList,
  FormField,
  Modal,
  StatusTag,
  TextInput,
  useFormValidation,
} from "@code-proxy/ui";
import { passwordRules, useLoginAddress } from "@features/identity-rules";

/**
 * 一个租户的管理员账号：用什么地址、什么用户名登录，以及改名、改密码。
 *
 * 用户名以前只在新建租户时填一次、之后哪里都看不到，记错了就只剩「用户名或密码错误」。
 */
export function TenantAdminsModal({
  tenant,
  name,
  locale,
  onRename,
  onSetPassword,
  onClose,
}: {
  tenant: TenantIdentity | null;
  name: string;
  locale: string;
  onRename: (admin: TenantAdminIdentity) => void;
  onSetPassword: (admin: TenantAdminIdentity) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const loginAddress = useLoginAddress();
  const admins = tenant?.admins ?? [];
  return (
    <Modal
      open={tenant !== null}
      title={t("identity_admin.tenant_admins_title", { name })}
      icon={<UserCog />}
      size="md"
      onClose={onClose}
    >
      <div className="space-y-4">
        <DetailList
          items={[
            {
              label: t("identity_admin.login_address"),
              value: loginAddress,
              copyValue: loginAddress,
              wide: true,
            },
          ]}
        />
        {admins.length ? (
          <ul className="space-y-3">
            {admins.map((admin) => (
              <li key={admin.id} className="flex flex-wrap items-center gap-3">
                <span aria-hidden="true" className="inline-flex shrink-0">
                  <Avatar name={admin.display_name || admin.username} size={32} decorative />
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-sn-label">{admin.username}</span>
                    {admin.status === "active" ? null : (
                      <StatusTag tone={admin.status === "locked" ? "warn" : "neutral"}>
                        {t(
                          admin.status === "locked"
                            ? "identity_admin.status_locked"
                            : "identity_admin.status_disabled",
                        )}
                      </StatusTag>
                    )}
                  </div>
                  <div className="truncate text-xs text-sn-label3">
                    {admin.display_name}
                    {" · "}
                    {admin.last_login_at
                      ? t("identity_admin.last_login_at", {
                          time: new Date(admin.last_login_at).toLocaleString(locale),
                        })
                      : t("identity_admin.never_logged_in")}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" onClick={() => onRename(admin)}>
                    <Pencil size={14} />
                    {t("identity_admin.rename_account")}
                  </Button>
                  <Button size="sm" onClick={() => onSetPassword(admin)}>
                    <KeyRound size={14} />
                    {t("identity_admin.set_password")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Callout tone="warning">{t("identity_admin.tenant_without_admin")}</Callout>
        )}
      </div>
    </Modal>
  );
}

export type TenantAdminPasswordForm = { password: string; must_change_password: boolean };

/** 平台管理员给租户管理员设密码：让服务器生成一个，或者自己指定。 */
export function TenantAdminPasswordModal({
  admin,
  busy,
  onSubmit,
  onClose,
}: {
  admin: TenantAdminIdentity | null;
  busy: boolean;
  /** 密码留空表示由服务器生成；返回服务端给出的密码策略错误（没有则 null）。 */
  onSubmit: (form: TenantAdminPasswordForm) => Promise<string | null>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [password, setPassword] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const validation = useFormValidation(
    { password },
    { password: mode === "manual" ? passwordRules : undefined },
  );
  const { reset } = validation;

  useEffect(() => {
    if (!admin) return;
    setMode("auto");
    setPassword("");
    setMustChange(true);
    setServerError(null);
    reset();
  }, [admin, reset]);

  const submit = async () => {
    if (!validation.validate()) {
      validation.focusFirstInvalid(formRef.current);
      return;
    }
    setServerError(
      await onSubmit({
        password: mode === "manual" ? password : "",
        must_change_password: mustChange,
      }),
    );
  };

  return (
    <Modal
      open={admin !== null}
      title={t("identity_admin.set_password")}
      description={
        admin
          ? t("identity_admin.reset_password_desc", {
              name: admin.display_name,
              username: admin.username,
            })
          : undefined
      }
      icon={<KeyRound />}
      tone="warning"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="tenant-admin-password-form" variant="primary" loading={busy}>
            {t("identity_admin.save_password")}
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
        id="tenant-admin-password-form"
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <ChoiceCards<"auto" | "manual">
          ariaLabel={t("identity_admin.new_password")}
          value={mode}
          onChange={(next) => {
            setMode(next);
            setPassword("");
            setServerError(null);
          }}
          options={[
            {
              value: "auto",
              label: t("identity_admin.password_mode_auto"),
              description: t("identity_admin.password_generate_desc"),
              icon: <RefreshCw />,
            },
            {
              value: "manual",
              label: t("identity_admin.password_mode_manual"),
              description: t("identity_admin.password_mode_manual_desc"),
              icon: <KeyRound />,
            },
          ]}
        />
        {mode === "manual" ? (
          <FormField
            label={t("identity_admin.new_password")}
            required
            description={t("identity_admin.password_requirement")}
            error={validation.error("password") ?? serverError ?? undefined}
          >
            <TextInput
              type="password"
              value={password}
              autoComplete="new-password"
              {...validation.bind("password")}
              onChange={(event) => {
                setPassword(event.target.value);
                setServerError(null);
              }}
            />
          </FormField>
        ) : null}
        <CheckboxField
          checked={mustChange}
          label={t("identity_admin.must_change_on_login")}
          description={t("identity_admin.must_change_on_login_desc")}
          onCheckedChange={setMustChange}
        />
        <Callout tone="warning">{t("identity_admin.set_password_effects")}</Callout>
      </form>
    </Modal>
  );
}
