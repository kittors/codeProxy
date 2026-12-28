import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Button, StatusTag } from "@code-proxy/ui";

/** 每张卡片各自保存：改了才出现「未保存」和「放弃」，保存按钮一直在原位。 */
export function CardActions({
  dirty,
  saving,
  invalid = false,
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  invalid?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {dirty ? (
        <>
          <StatusTag tone="warn" role="status">
            {t("portal_settings.unsaved")}
          </StatusTag>
          <Button size="sm" disabled={saving} onClick={onDiscard}>
            {t("portal_settings.discard")}
          </Button>
        </>
      ) : null}
      <Button
        size="sm"
        variant="primary"
        loading={saving}
        disabled={!dirty || invalid}
        onClick={onSave}
      >
        {t("common.save")}
      </Button>
    </div>
  );
}
