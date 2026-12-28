import type { CreateEndUserResult } from "@code-proxy/api-client";
import { SecretRevealModal } from "@code-proxy/ui";
import { useTranslation } from "react-i18next";
import { portalUrl } from "@features/portal-links";

export interface EndUserCreatedSecretsModalProps {
  createdSecrets: CreateEndUserResult | null;
  onClose: () => void;
}

/**
 * 创建账号后一次性展示的邀请信息：门户地址、用户名、生成的密码、初始 API Key 各一行、各自可复制，
 * 底部「复制邀请信息」按「名称：值」逐行拼好，整段发给对方就能用。地址和用户名不是秘密，
 * 一起列出来是因为少了它们，对方拿到密码也不知道去哪儿登录。
 */
export function EndUserCreatedSecretsModal({
  createdSecrets,
  onClose,
}: EndUserCreatedSecretsModalProps) {
  const { t } = useTranslation();

  return (
    <SecretRevealModal
      open={Boolean(createdSecrets)}
      onClose={onClose}
      title={t("end_users.copy_secrets")}
      warning={t("end_users.secrets_one_time_hint")}
      copyAllText={t("end_users.copy_invitation")}
      items={[
        { label: t("end_users.portal_address"), value: createdSecrets ? portalUrl() : "" },
        { label: t("end_users.username"), value: createdSecrets?.user.username ?? "" },
        { label: t("end_users.password_label"), value: createdSecrets?.generated_password ?? "" },
        {
          label: t("end_users.initial_api_key", { defaultValue: "初始 API Key" }),
          value: createdSecrets?.default_api_key?.key ?? "",
        },
      ]}
    />
  );
}
