import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { UserRound } from "@code-proxy/ui/icons";
import { extractApiErrorCode, isApiClientError } from "@code-proxy/api-client";
import { normalizeUsername } from "@code-proxy/domain";
import {
  Button,
  CurrentPasswordInput,
  FormField,
  Modal,
  TextInput,
  rules,
  useFormValidation,
} from "@code-proxy/ui";
import { displayNameRules, usernameRules } from "./rules";
import { isWrongCurrentPassword } from "./wrongPassword";

const FORM_ID = "account-profile-form";

export type AccountNames = { username: string; display_name: string };

/**
 * 改一个后台账号的用户名和显示名称：自己的、本租户成员的、平台管理员替租户管理员改的，都用这一个。
 *
 * 用户名就是登录名，改了以后只能用新名字登录，所以写在输入框下面。改自己的用户名还要当前密码
 * （`own`）：拿到一个没退出的会话，不等于能把这个账号改成自己的。
 */
export function AccountProfileModal({
  account,
  own = false,
  onSubmit,
  onClose,
}: {
  /** 要改的账号；null 时关闭。 */
  account: AccountNames | null;
  own?: boolean;
  /** 只带改动过的字段；失败时抛出，由弹窗显示。 */
  onSubmit: (changes: Partial<AccountNames> & { current_password?: string }) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [form, setForm] = useState({ username: "", displayName: "", password: "" });
  const [failure, setFailure] = useState<{ field?: "username" | "password"; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const renamed =
    account !== null && normalizeUsername(form.username) !== normalizeUsername(account.username);
  const askPassword = own && renamed;
  const validation = useFormValidation(form, {
    username: usernameRules,
    displayName: displayNameRules,
    password: askPassword ? [rules.required()] : undefined,
  });
  const { reset } = validation;

  useEffect(() => {
    if (!account) return;
    setForm({ username: account.username, displayName: account.display_name, password: "" });
    setFailure(null);
    setBusy(false);
    reset();
  }, [account, reset]);

  const update = (patch: Partial<typeof form>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setFailure(null);
  };

  const submit = async () => {
    if (!account) return;
    if (!validation.validate()) {
      validation.focusFirstInvalid(formRef.current);
      return;
    }
    const displayName = form.displayName.trim();
    if (!renamed && displayName === account.display_name) {
      onClose();
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await onSubmit({
        ...(renamed ? { username: normalizeUsername(form.username) } : {}),
        ...(displayName !== account.display_name ? { display_name: displayName } : {}),
        ...(askPassword ? { current_password: form.password } : {}),
      });
    } catch (error) {
      const code = isApiClientError(error) ? extractApiErrorCode(error.payload) : "";
      if (code === "username_taken") {
        setFailure({ field: "username", text: t("identity_admin.username_taken") });
      } else if (isWrongCurrentPassword(error)) {
        setFailure({ field: "password", text: t("identity_admin.current_password_wrong") });
      } else if (code === "version_conflict") {
        setFailure({ text: t("identity_admin.account_changed_elsewhere") });
      } else {
        setFailure({
          text: error instanceof Error ? error.message : t("identity_admin.operation_failed"),
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={account !== null}
      title={t(own ? "identity_admin.my_account" : "identity_admin.edit_account")}
      icon={<UserRound />}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={busy}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
        id={FORM_ID}
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <FormField
          label={t("identity_admin.username")}
          required
          description={t(
            renamed ? "identity_admin.username_rename_effect" : "identity_admin.username_hint",
          )}
          error={
            validation.error("username") ??
            (failure?.field === "username" ? failure.text : undefined)
          }
        >
          <TextInput
            value={form.username}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            {...validation.bind("username")}
            onChange={(event) => update({ username: event.target.value })}
          />
        </FormField>
        <FormField
          label={t("identity_admin.display_name")}
          required
          description={t("identity_admin.display_name_hint")}
          error={validation.error("displayName")}
        >
          <TextInput
            value={form.displayName}
            autoComplete="off"
            {...validation.bind("displayName")}
            onChange={(event) => update({ displayName: event.target.value })}
          />
        </FormField>
        {askPassword ? (
          <FormField
            label={t("identity_admin.current_password")}
            required
            description={t("identity_admin.rename_needs_password")}
            error={
              validation.error("password") ??
              (failure?.field === "password" ? failure.text : undefined)
            }
          >
            <CurrentPasswordInput
              value={form.password}
              {...validation.bind("password")}
              onChange={(event) => update({ password: event.target.value })}
            />
          </FormField>
        ) : null}
        {failure && !failure.field ? (
          <p role="alert" className="text-xs text-err">
            {failure.text}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
