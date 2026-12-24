import type { Dispatch, SetStateAction } from "react";
import { formatInteger } from "@code-proxy/domain";
import { Download, RefreshCw, Search, Trash2 } from "@code-proxy/ui/icons";
import type { LogLevel, ParsedLogLine } from "../logsHelpers";
import {
  LOG_NEUTRAL_BADGE,
  getLevelStyles,
} from "../logsHelpers";
import { Button, NumberFlowText, ScrollFade, Tag, surface, type TagTone } from "@code-proxy/ui";
import { EmptyState } from "@code-proxy/ui";
import { TextInput } from "@code-proxy/ui";
import { ToggleSwitch } from "@code-proxy/ui";
import { Card } from "@code-proxy/ui";

const INFO_TAG_CLASS =
  "colorful:!bg-sky-50 colorful:!text-sky-700 colorful:dark:!bg-sky-500/10 colorful:dark:!text-sky-200";
const SUCCESS_TAG_CLASS =
  "colorful:!bg-emerald-50 colorful:!text-emerald-700 colorful:dark:!bg-emerald-500/10 colorful:dark:!text-emerald-200";

function getLevelTagProps(level: LogLevel): { tone: TagTone; className?: string } {
  switch (level) {
    case "info":
      return { tone: "neutral", className: INFO_TAG_CLASS };
    case "warn":
      return { tone: "warn" };
    case "error":
    case "fatal":
      return { tone: "bad" };
    case "debug":
    case "trace":
      return { tone: "neutral", className: "text-sn-label3" };
    default:
      return { tone: "neutral" };
  }
}

function getStatusTagProps(statusCode: number): { tone: TagTone; className?: string } {
  if (statusCode >= 500) return { tone: "bad" };
  if (statusCode >= 400) return { tone: "warn" };
  if (statusCode >= 300) return { tone: "neutral", className: INFO_TAG_CLASS };
  if (statusCode >= 200) return { tone: "neutral", className: SUCCESS_TAG_CLASS };
  return { tone: "neutral" };
}

function RequestPath({ children }: { children: string }) {
  return (
    <code
      className={`inline-block max-w-full rounded-md px-2 py-0 font-mono text-xs font-medium leading-5 ${LOG_NEUTRAL_BADGE}`}
    >
      <span className="break-all">{children}</span>
    </code>
  );
}

export function LiveLogsTab({
  t,
  loading,
  refreshing,
  filteredLines,
  visibleLines,
  parsedVisibleLines,
  canLoadMore,
  latestLabel,
  handleRefresh,
  handleDownloadLogs,
  setConfirmClearOpen,
  search,
  setSearch,
  optionsOpen,
  setOptionsOpen,
  autoRefresh,
  setAutoRefresh,
  hideManagement,
  setHideManagement,
  showRawLogs,
  setShowRawLogs,
  quotaSummary,
  scrollToBottom,
  isAtBottom,
  containerRef,
  onScroll,
}: {
  t: (key: string, options?: Record<string, unknown>) => string;
  loading: boolean;
  refreshing: boolean;
  filteredLines: string[];
  visibleLines: string[];
  parsedVisibleLines: ParsedLogLine[];
  canLoadMore: boolean;
  latestLabel: string;
  handleRefresh: () => void;
  handleDownloadLogs: () => void;
  setConfirmClearOpen: Dispatch<SetStateAction<boolean>>;
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  optionsOpen: boolean;
  setOptionsOpen: Dispatch<SetStateAction<boolean>>;
  autoRefresh: boolean;
  setAutoRefresh: Dispatch<SetStateAction<boolean>>;
  hideManagement: boolean;
  setHideManagement: Dispatch<SetStateAction<boolean>>;
  showRawLogs: boolean;
  setShowRawLogs: Dispatch<SetStateAction<boolean>>;
  quotaSummary: string;
  scrollToBottom: () => void;
  isAtBottom: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  return (
    // 整个页签就是页面本身：标题区、搜索和选项直接落在外壳内容区上（flat），
    // 只有下面的日志列表是一张卡片——以前是「大卡 → 选项小卡 + 日志淡底块 → 描边列表」三层。
    // 不加 overflow-hidden：日志卡片贴着页签底边，裁掉的话卡片的投影会被切掉。
    <Card
      flat
      className="md:flex md:min-h-0 md:flex-1 md:flex-col"
      bodyClassName="md:flex md:min-h-0 md:flex-1 md:flex-col"
      title={t("logs_page.live_logs")}
      description={
        <NumberFlowText
          template={t("logs_page.latest_label", {
            time: latestLabel,
            max: "{{max}}",
          })}
          tokens={{ max: { value: filteredLines.length, format: (v) => formatInteger(v) } }}
        />
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            disabled={loading || refreshing}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t("logs_page.refresh")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleDownloadLogs}
            disabled={loading || filteredLines.length === 0}
          >
            <Download size={14} aria-hidden="true" />
            {t("logs_page.download")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmClearOpen(true)}
            disabled={loading || refreshing}
          >
            <Trash2 size={14} aria-hidden="true" />
            {t("logs_page.clear")}
          </Button>
        </div>
      }
      loading={loading}
    >
      <div className="space-y-2 md:shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 sm:max-w-md">
            <TextInput
              size="sm"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              placeholder={t("logs_page.search_placeholder")}
              type="search"
              name="log_search"
              autoComplete="off"
              spellCheck={false}
              startAdornment={<Search size={14} className="text-sn-label3" aria-hidden="true" />}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setOptionsOpen((prev) => !prev)}
          >
            {optionsOpen ? t("logs_page.collapse_options") : t("logs_page.expand_options")}
          </Button>
          <div className="ml-auto hidden text-xs text-sn-label2 lg:block">{quotaSummary}</div>
        </div>
        <div className="text-xs text-sn-label2 lg:hidden">{quotaSummary}</div>

        {optionsOpen ? (
          <div className="grid gap-4 pt-1 pb-1 sm:grid-cols-2">
            <ToggleSwitch
              label={t("logs_page.auto_refresh")}
              description={t("logs_page.auto_refresh_desc")}
              checked={autoRefresh}
              onCheckedChange={setAutoRefresh}
              disabled={loading}
            />
            <ToggleSwitch
              label={t("logs_page.hide_mgmt")}
              description={t("logs_page.hide_mgmt_desc")}
              checked={hideManagement}
              onCheckedChange={setHideManagement}
              disabled={loading}
            />
            <ToggleSwitch
              label={t("logs_page.show_raw")}
              description={t("logs_page.raw_desc")}
              checked={showRawLogs}
              onCheckedChange={setShowRawLogs}
              disabled={loading}
            />
          </div>
        ) : null}
      </div>

      <div
        className={[
          surface({ radius: "xl" }),
          "mt-4 overflow-hidden md:flex md:min-h-0 md:flex-1 md:flex-col",
        ].join(" ")}
      >
        <div className="flex min-h-11 items-center justify-between gap-3 px-4 pt-3 pb-1 text-xs text-sn-label2">
          <div className="min-w-0">
            <span className="inline-flex flex-wrap items-center gap-1 tabular-nums">
              <NumberFlowText
                template={t("logs_page.showing_lines", {
                  visible: "{{visible}}",
                  total: "{{total}}",
                })}
                tokens={{
                  visible: { value: visibleLines.length, format: (v) => formatInteger(v) },
                  total: { value: filteredLines.length, format: (v) => formatInteger(v) },
                }}
              />
              {canLoadMore ? <span>{t("logs_page.scroll_up_hint")}</span> : null}
            </span>
          </div>
          <div className="shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={scrollToBottom}
              disabled={visibleLines.length === 0 || isAtBottom}
              className={
                visibleLines.length === 0 || isAtBottom ? "pointer-events-none opacity-0" : ""
              }
            >
              {t("logs_page.jump_to_latest")}
            </Button>
          </div>
        </div>
        {/* 列表上下渐隐：表头行下面不画分隔线，滚上去的日志在这里淡出，而不是被硬生生截断。 */}
        <ScrollFade
          ref={containerRef}
          onScroll={onScroll}
          className="max-h-[480px] overflow-y-auto px-4 pb-3 text-sn-label md:max-h-none md:min-h-0 md:flex-1"
        >
          {visibleLines.length === 0 ? (
            <div className="px-1 py-4">
              <EmptyState
                title={t("logs_page.no_logs")}
                description={t("logs_page.no_logs_desc")}
              />
            </div>
          ) : showRawLogs ? (
            <pre
              spellCheck={false}
              className="whitespace-pre-wrap break-words font-mono text-xs leading-4"
            >
              {visibleLines.join("\n")}
            </pre>
          ) : (
            <div className="overflow-x-auto">
              {/* 一行一条日志，行与行之间只留数据行的细分隔线。 */}
              <div className="min-w-[640px] divide-y divide-sn-line">
                {parsedVisibleLines.map((line, index) => {
                  const levelStyles = line.level ? getLevelStyles(line.level) : null;
                  const rowClassName = [
                    "px-3 py-2",
                    "hover:bg-sn-hover",
                    levelStyles?.row,
                  ]
                    .filter(Boolean)
                    .join(" ");

                  const hasMeta = Boolean(
                    line.level ||
                      line.source ||
                      line.requestId ||
                      typeof line.statusCode === "number" ||
                      line.latency ||
                      line.ip ||
                      line.method ||
                      line.path,
                  );

                  return (
                    <div
                      key={`${filteredLines.length - visibleLines.length + index}`}
                      className={rowClassName}
                    >
                      <div className="flex items-start gap-3">
                        <div className="inline-flex h-5 w-36 shrink-0 items-center tabular-nums text-xs leading-4 text-sn-label3">
                          {line.timestamp ?? ""}
                        </div>
                        <div className="min-w-0 flex-1">
                          {hasMeta ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {line.level ? (
                                <Tag {...getLevelTagProps(line.level)}>
                                  {line.level.toUpperCase()}
                                </Tag>
                              ) : null}
                              {line.source ? (
                                <Tag className="text-sn-label3">{line.source}</Tag>
                              ) : null}
                              {line.requestId ? (
                                <Tag className="font-mono">{line.requestId}</Tag>
                              ) : null}
                              {typeof line.statusCode === "number" ? (
                                <Tag {...getStatusTagProps(line.statusCode)}>
                                  {line.statusCode}
                                </Tag>
                              ) : null}
                              {line.latency ? <Tag>{line.latency}</Tag> : null}
                              {line.ip ? <Tag className="font-mono">{line.ip}</Tag> : null}
                              {line.method ? <Tag>{line.method}</Tag> : null}
                              {line.path ? <RequestPath>{line.path}</RequestPath> : null}
                            </div>
                          ) : null}
                          <div
                            className={[
                              hasMeta ? "mt-1" : "min-h-5",
                              "whitespace-pre-wrap break-words font-mono text-xs leading-4 text-sn-label",
                            ].join(" ")}
                          >
                            {line.message}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </ScrollFade>
      </div>
    </Card>
  );
}
