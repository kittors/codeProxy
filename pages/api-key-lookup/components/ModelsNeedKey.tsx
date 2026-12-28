import { useTranslation } from "react-i18next";
import { Button, EmptyState } from "@code-proxy/ui";

/** 模型列表要用一把可用的 Key 去问；账号下一把都没有时，请用户先去建。 */
export function ModelsNeedKey({ onOpenKeys }: { onOpenKeys: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      fill
      scene="lock"
      title={t("portal_desk.models.need_key")}
      description={t("portal_desk.models.need_key_hint")}
      action={
        <Button size="sm" variant="primary" onClick={onOpenKeys}>
          {t("portal_desk.models.go_keys")}
        </Button>
      }
    />
  );
}
