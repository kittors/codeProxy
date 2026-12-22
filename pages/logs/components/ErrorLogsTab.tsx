import type { Dispatch, SetStateAction } from "react";
import { Download, RefreshCw } from "@code-proxy/ui/icons";
import { formatInteger } from "@code-proxy/domain";
import type { ErrorLogItem } from "../logsHelpers";
import { LOG_NEUTRAL_BADGE, getStatusStyles } from "../logsHelpers";
import { Button, ScrollFade } from "@code-proxy/ui";
import { Card } from "@code-proxy/ui";
import { EmptyState } from "@code-proxy/ui";
import { TextInput } from "@code-proxy/ui";

type Translate = (key: string, options?: Record<string, unknown>) => string;

const textValue = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const numberValue = (value: number | undefined): string | undefined => {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return String(value);
};

const formatRoute = (file: ErrorLogItem): string | undefined => {
  const group = textValue(file.route_group);
  const path = textValue(file.route_path);
  if (group && path) return `${group} · ${path}`;
  return group ?? path;
};

const formatTimestamp = (value: number | undefined): string | undefined => {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return new Date(value < 1e12 ? value * 1000 : value).toLocaleString();
};

// 诊断标签与日志页同一套淡底：5xx 红、4xx 琥珀，其余中性，不描边。错误日志里的 2xx / 3xx
// 不走日志页多彩风格下的绿 / 天蓝，两种风格都保持中性。
const statusBadgeClass = (status: number | undefined): string =>
  typeof status === "number" && Number.isFinite(status) && status >= 400
    ? getStatusStyles(status)
    : LOG_NEUTRAL_BADGE;

const neutralBadgeClass = LOG_NEUTRAL_BADGE;

const buildDiagnosticBadges = (file: ErrorLogItem, t: Translate) => {
  const status = numberValue(file.status);
  const upstreamStatus = numberValue(file.upstream_status);
  const errorCode = textValue(file.error_code);
  const rejectedBy = textValue(file.rejected_by);
  const provider = textValue(file.provider);
  const model = textValue(file.model);
  const requestID = textValue(file.request_id);
  const items = [
    status
      ? {
          key: "status",
          label: t("logs_page.error_status"),
          value: status,
          className: statusBadgeClass(file.status),
        }
      : undefined,
    errorCode
      ? {
          key: "error_code",
          label: t("logs_page.error_code"),
          value: errorCode,
          className: neutralBadgeClass,
        }
      : undefined,
    rejectedBy
      ? {
          key: "rejected_by",
          label: t("logs_page.rejected_by"),
          value: rejectedBy,
          className: neutralBadgeClass,
        }
      : undefined,
    upstreamStatus
      ? {
          key: "upstream_status",
          label: t("logs_page.upstream_status"),
          value: upstreamStatus,
          className: statusBadgeClass(file.upstream_status),
        }
      : undefined,
    provider
      ? {
          key: "provider",
          label: t("logs_page.provider"),
          value: provider,
          className: neutralBadgeClass,
        }
      : undefined,
    model
      ? {
          key: "model",
          label: t("logs_page.model"),
          value: model,
          className: neutralBadgeClass,
        }
      : undefined,
    requestID
      ? {
          key: "request_id",
          label: t("logs_page.request_id"),
          value: requestID,
          className: neutralBadgeClass,
        }
      : undefined,
  ];
  return items.filter(
    (
      item,
    ): item is {
      key: string;
      label: string;
      value: string;
      className: string;
    } => Boolean(item),
  );
};

function DiagnosticLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 text-xs sm:grid-cols-[7rem_minmax(0,1fr)]">
      <span className="text-sn-label3">{label}</span>
      <code className="min-w-0 break-all rounded bg-sn-label/[0.05] px-2 py-0.5 font-mono text-xs leading-4 text-sn-label2 dark:bg-white/[0.07]">
        {value}
      </code>
    </div>
  );
}

export function ErrorLogsTab({
  t,
  errorLogsLoading,
  errorLogs,
  requestLogId,
  setRequestLogId,
  handleDownloadRequestLog,
  loadErrorLogs,
  downloadErrorLog,
}: {
  t: Translate;
  errorLogsLoading: boolean;
  errorLogs: ErrorLogItem[];
  requestLogId: string;
  setRequestLogId: Dispatch<SetStateAction<string>>;
  handleDownloadRequestLog: () => Promise<void>;
  loadErrorLogs: () => Promise<void>;
  downloadErrorLog: (file: ErrorLogItem) => Promise<void>;
}) {
  return (
    // 页签本身是页面（flat）；「按请求 ID 下载」和「错误日志文件」是其中仅有的两张卡片，
    // 文件列表里每一项不再垫淡底块，用数据行的细分隔线分开。
    <Card
      flat
      className="md:flex md:min-h-0 md:flex-1 md:flex-col"
      bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
      title={t("logs_page.error_logs_title")}
      description={t("logs_page.error_fetch_desc")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadErrorLogs()}
            disabled={errorLogsLoading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t("logs_page.refresh_list")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 md:flex md:min-h-0 md:flex-1 md:flex-col md:space-y-0 md:gap-4">
        <Card className="md:shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sn-label">
                {t("logs_page.request_id_download_title")}
              </p>
              <p className="mt-1 text-sm text-sn-label2">
                {t("logs_page.request_id_download_desc")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <TextInput
                size="sm"
                value={requestLogId}
                onChange={(e) => setRequestLogId(e.currentTarget.value)}
                placeholder={t("logs_page.request_id_placeholder")}
                name="request_log_id"
                autoComplete="off"
                spellCheck={false}
                className="w-44"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleDownloadRequestLog()}
                disabled={requestLogId.trim().length === 0}
              >
                <Download size={14} aria-hidden="true" />
                {t("logs_page.download")}
              </Button>
            </div>
          </div>
        </Card>

        <Card
          className="md:flex md:min-h-0 md:flex-1 md:flex-col"
          bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
        >
          <p className="text-sm font-semibold text-sn-label">{t("logs_page.error_log_files")}</p>
          <p className="mt-1 text-sm text-sn-label2">{t("logs_page.error_log_list_desc")}</p>

          <ScrollFade className="mt-3 md:min-h-0 md:flex-1 md:overflow-y-auto">
            {errorLogsLoading ? (
              <div className="text-sm text-sn-label2">
                {t("logs_page.loading")}
              </div>
            ) : errorLogs.length === 0 ? (
              <EmptyState
                title={t("logs_page.no_error_logs")}
                description={t("logs_page.no_error_desc")}
              />
            ) : (
              <div className="divide-y divide-sn-line">
                {errorLogs.map((file) => {
                  const badges = buildDiagnosticBadges(file, t);
                  const originalUrl = textValue(file.original_url);
                  const effectiveUrl = textValue(file.effective_url);
                  const route = formatRoute(file);
                  const errorType = textValue(file.error_type);
                  const modified = formatTimestamp(file.modified);
                  return (
                    <div
                      key={file.name}
                      className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="min-w-0">
                          <p className="break-all font-mono text-xs text-sn-label">{file.name}</p>
                          <p className="mt-1 text-xs text-sn-label2">
                            {typeof file.size === "number"
                              ? t("logs_page.bytes", { size: formatInteger(file.size) })
                              : "--"}{" "}
                            · {modified ?? "--"}
                          </p>
                        </div>

                        {badges.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {badges.map((badge) => (
                              <span
                                key={badge.key}
                                className={`inline-flex h-5 max-w-full items-center gap-1 rounded px-2 text-xs leading-4 ${badge.className}`}
                              >
                                <span className="shrink-0 text-current opacity-65">
                                  {badge.label}
                                </span>
                                <span className="min-w-0 truncate font-medium">{badge.value}</span>
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <div className="space-y-1.5">
                          {originalUrl ? (
                            <DiagnosticLine
                              label={t("logs_page.original_url")}
                              value={originalUrl}
                            />
                          ) : null}
                          {effectiveUrl && effectiveUrl !== originalUrl ? (
                            <DiagnosticLine
                              label={t("logs_page.effective_url")}
                              value={effectiveUrl}
                            />
                          ) : null}
                          {route ? (
                            <DiagnosticLine label={t("logs_page.route")} value={route} />
                          ) : null}
                          {errorType ? (
                            <DiagnosticLine label={t("logs_page.error_type")} value={errorType} />
                          ) : null}
                        </div>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="shrink-0 self-start"
                        onClick={() => void downloadErrorLog(file)}
                      >
                        <Download size={14} aria-hidden="true" />
                        {t("logs_page.download")}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollFade>
        </Card>
      </div>
    </Card>
  );
}
