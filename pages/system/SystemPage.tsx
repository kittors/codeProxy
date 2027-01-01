import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ExternalLink,
  Globe,
  GitBranch,
  CalendarClock,
  MonitorSmartphone,
  KeyRound,
} from "@code-proxy/ui/icons";
import { Icon as SatinIcon } from "satin-ui/react";
import { useAuth } from "@app/providers/AuthProvider";
import {
  Button,
  Card,
  GitHubIcon,
  GITHUB_PANEL_SLUG,
  GITHUB_PANEL_URL,
  GITHUB_PROJECT_SLUG,
  GITHUB_PROJECT_URL,
  PageHeader,
  surface,
  copyTextToClipboard,
  useToast,
} from "@code-proxy/ui";
import { useConfigCapabilities } from "@features/backend-capabilities";
import { SystemUpdateCard } from "@features/online-update";
import { keyUsageUrl, portalUrl, tenantPortalUrl } from "@features/portal-links";

/* ═══════════════════════════════════════════════════════════
   InfoCard — compact grid card with icon
   ═══════════════════════════════════════════════════════════ */

function InfoCard({
  icon: Icon,
  label,
  value,
  mono = false,
  copyable = false,
  link = false,
}: {
  icon: typeof Globe;
  label: string;
  value: string;
  mono?: boolean;
  copyable?: boolean;
  link?: boolean;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void copyTextToClipboard(value).then((ok) => {
      if (!ok) {
        notify({ type: "error", message: t("notification.copy_failed") });
        return;
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      notify({ type: "success", message: t("system_page.copied"), duration: 1200 });
    });
  };

  const hasCopy = copyable && value && value !== "—";
  const hasExternal = link && value && value !== "—";

  return (
    <Card
      padding="compact"
      bodyClassName="mt-0"
      className={[
        // 悬停只把投影换成抬起一档的 shadow-sn-lift，不另写一套阴影。
        "group transition-shadow hover:shadow-sn-lift",
        hasCopy || hasExternal ? "pr-11" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {hasCopy ? (
        <Button
          variant="ghost"
          size="xs"
          onClick={handleCopy}
          className="sn-ibtn !absolute right-2 top-2 !text-sn-label3 opacity-100 transition hover:!text-sn-label sm:opacity-0 sm:group-hover:opacity-100"
          title={t("system_page.copy")}
          aria-label={t("system_page.copy")}
        >
          <span
            className={copied ? "sn-swap sn-on" : "sn-swap"}
            aria-hidden="true"
          >
            <span className="sn-a">
              <SatinIcon name="copy" size={14} />
            </span>
            <span className="sn-b text-emerald-500">
              <SatinIcon name="check" size={14} />
            </span>
          </span>
        </Button>
      ) : null}

      <div className="mb-1 flex items-center gap-2">
        <Icon size={14} className="hidden text-sn-label3 sm:block" aria-hidden="true" />
        <span className="text-xs font-medium text-sn-label3">
          {label}
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-hidden">
        {link ? (
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 wrap-anywhere text-sm font-medium tabular-nums text-sn-label underline decoration-sn-label-off underline-offset-2 hover:decoration-sn-label2"
          >
            {mono ? <span className="font-mono leading-none">{value}</span> : value}
          </a>
        ) : (
          <span className="truncate text-sm font-medium tabular-nums text-sn-label">
            {mono ? <span className="font-mono leading-none">{value}</span> : value}
          </span>
        )}
        {link ? (
          <ExternalLink size={12} className="hidden shrink-0 text-sn-label-off sm:inline" />
        ) : null}
      </div>
    </Card>
  );
}

/* ═══════════════════════════════════════════════════════════
   Main Page
   ═══════════════════════════════════════════════════════════ */

export function SystemPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const backend = useConfigCapabilities();
  // 旧后端的门户不认租户，只有一个地址。
  const tenantSlug =
    backend.status === "ready" && backend.capabilities.registration
      ? (auth.state.principal?.effective_tenant?.slug ?? "")
      : "";
  const apiKeyUsageUrl = keyUsageUrl();

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
      <PageHeader
        title={t("shell.nav_system")}
        description={t("system_page.subtitle")}
      />
      <div className="flex min-w-0 flex-col gap-4">

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <InfoCard
          icon={Globe}
          label={t("system_page.api_base")}
          value={auth.state.apiBase || "—"}
          mono
          copyable
        />
        <InfoCard
          icon={Globe}
          label={t("system_page.mgmt_endpoint")}
          value={auth.meta.managementEndpoint || "—"}
          mono
          copyable
        />
        <InfoCard
          icon={GitBranch}
          label={t("system_page.version")}
          value={auth.state.serverVersion ?? "—"}
        />
        <InfoCard
          icon={CalendarClock}
          label={t("system_page.build_time")}
          value={auth.state.serverBuildDate ?? "—"}
          mono
        />
        <InfoCard
          icon={MonitorSmartphone}
          label={t("system_page.ui_version")}
          value={__APP_VERSION__ || "—"}
        />
        {tenantSlug ? (
          <InfoCard
            icon={KeyRound}
            label={t("system_page.tenant_portal")}
            value={tenantPortalUrl(tenantSlug)}
            link
          />
        ) : null}
        <InfoCard
          icon={KeyRound}
          label={t(tenantSlug ? "system_page.any_tenant_portal" : "system_page.api_key_portal")}
          value={portalUrl()}
          link
        />
        <InfoCard
          icon={KeyRound}
          label={t("system_page.api_key_usage")}
          value={apiKeyUsageUrl}
          link
        />
      </div>

      <section aria-label={t("system_page.github_section")} className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-sn-label3">
          <GitHubIcon size={14} className="text-sn-label2" />
          <span>{t("system_page.github_section")}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              key: "backend",
              title: t("system_page.github_backend_repo"),
              slug: GITHUB_PROJECT_SLUG,
              url: GITHUB_PROJECT_URL,
            },
            {
              key: "panel",
              title: t("system_page.github_panel_repo"),
              slug: GITHUB_PANEL_SLUG,
              url: GITHUB_PANEL_URL,
            },
          ].map((repo) => (
            <a
              key={repo.key}
              href={repo.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex items-center gap-3 px-4 py-3 text-left no-underline transition-[box-shadow,background-color,transform] duration-150 ease-[var(--sn-ease-out)] hover:bg-[var(--sn-fill-hover)] hover:shadow-sn-lift active:scale-[0.99] ${surface({ radius: "xl" })}`}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--sn-accent)] text-[var(--sn-on-primary)]">
                <GitHubIcon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-sn-label3">{repo.title}</span>
                <span className="mt-0.5 block truncate font-mono text-sm font-semibold text-sn-label">
                  {repo.slug}
                </span>
                <span className="mt-0.5 block truncate text-xs text-sn-label3">{repo.url}</span>
              </span>
              <SatinIcon
                name="arrow-up-right"
                size={16}
                className="shrink-0 text-sn-label3 transition-transform duration-150 ease-[var(--sn-ease-out)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sn-label"
              />
            </a>
          ))}
        </div>
      </section>

      <SystemUpdateCard className="shrink-0" />
      </div>
    </div>
  );
}
