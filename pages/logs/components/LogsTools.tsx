import { useTranslation } from "react-i18next";
import { Button, DropdownMenu, TextInput, buttonClassName } from "@code-proxy/ui";
import { Download, SlidersHorizontal } from "@code-proxy/ui/icons";

/** 开着时圆点变绿并轻轻闪动，一眼看得出日志还在往下走。 */
export function AutoRefreshToggle({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-pressed={on}
      title={t("logs_page.auto_refresh_desc")}
      onClick={() => onChange(!on)}
      className={buttonClassName({ variant: "secondary" })}
    >
      <span aria-hidden="true" className="relative inline-flex size-2">
        {on ? (
          <span className="absolute inset-0 rounded-full bg-emerald-500/60 motion-safe:animate-ping" />
        ) : null}
        <span
          className={[
            "relative size-2 rounded-full transition-colors",
            on ? "bg-emerald-500" : "bg-sn-label3/60",
          ].join(" ")}
        />
      </span>
      {t("logs_page.auto_refresh")}
    </button>
  );
}

export function LogsViewMenu({
  hideManagement,
  onHideManagementChange,
  showRaw,
  onShowRawChange,
}: {
  hideManagement: boolean;
  onHideManagementChange: (on: boolean) => void;
  showRaw: boolean;
  onShowRawChange: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  const changed = hideManagement || showRaw;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={buttonClassName({
            variant: "secondary",
            iconOnly: true,
            className: "relative",
          })}
          aria-label={t("data_grid.view")}
          title={t("data_grid.view")}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          {changed ? (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 size-1.5 rounded-full bg-[var(--sn-accent)]"
            />
          ) : null}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="min-w-64">
          <DropdownMenu.CheckboxItem
            checked={hideManagement}
            onCheckedChange={onHideManagementChange}
          >
            <Option title={t("logs_page.hide_mgmt")} hint={t("logs_page.hide_mgmt_desc")} />
          </DropdownMenu.CheckboxItem>
          <DropdownMenu.CheckboxItem checked={showRaw} onCheckedChange={onShowRawChange}>
            <Option title={t("logs_page.show_raw")} hint={t("logs_page.raw_desc")} />
          </DropdownMenu.CheckboxItem>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const Option = ({ title, hint }: { title: string; hint: string }) => (
  <span className="grid py-1">
    <span>{title}</span>
    <span className="text-xs text-sn-label3">{hint}</span>
  </span>
);

/** 拿着请求 ID 直接下载那一次请求的日志，回车也行。 */
export function RequestLogDownload({
  value,
  onChange,
  onDownload,
}: {
  value: string;
  onChange: (value: string) => void;
  onDownload: () => void;
}) {
  const { t } = useTranslation();
  const empty = value.trim().length === 0;
  return (
    <form
      className="flex min-w-0 items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!empty) onDownload();
      }}
    >
      <TextInput
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder={t("logs_page.request_id_placeholder")}
        aria-label={t("logs_page.request_id_download_title")}
        name="request_log_id"
        autoComplete="off"
        spellCheck={false}
        className="w-44"
      />
      <Button type="submit" variant="secondary" disabled={empty}>
        <Download size={14} aria-hidden="true" />
        {t("logs_page.download")}
      </Button>
    </form>
  );
}
