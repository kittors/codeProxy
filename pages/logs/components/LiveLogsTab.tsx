import { formatInteger } from "@code-proxy/domain";
import { ArrowDown } from "@code-proxy/ui/icons";
import type { LogLevel, ParsedLogLine } from "../logsHelpers";
import { LOG_NEUTRAL_BADGE, getLevelStyles } from "../logsHelpers";
import {
  EmptyState,
  NumberFlowText,
  ScrollFade,
  SkeletonGroup, SkeletonRows,
  Tag,
  buttonClassName,
  surface,
  type TagTone,
} from "@code-proxy/ui";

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
  filteredLines,
  visibleLines,
  parsedVisibleLines,
  canLoadMore,
  showRawLogs,
  scrollToBottom,
  isAtBottom,
  containerRef,
  onScroll,
}: {
  t: (key: string, options?: Record<string, unknown>) => string;
  loading: boolean;
  filteredLines: string[];
  visibleLines: string[];
  parsedVisibleLines: ParsedLogLine[];
  canLoadMore: boolean;
  showRawLogs: boolean;
  scrollToBottom: () => void;
  isAtBottom: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  const showJump = visibleLines.length > 0 && !isAtBottom;
  return (
    // 整个页签只有这一张卡片，日志在卡片里滚动。
    <div
      className={[
        surface({ radius: "xl" }),
        "relative w-full overflow-hidden md:flex md:min-h-0 md:flex-1 md:flex-col",
      ].join(" ")}
    >
      <p className="flex min-h-10 flex-wrap items-center gap-1 px-4 pt-3 pb-1 text-xs tabular-nums text-sn-label2">
        <NumberFlowText
          template={t("logs_page.showing_lines", { visible: "{{visible}}", total: "{{total}}" })}
          tokens={{
            visible: { value: visibleLines.length, format: (v) => formatInteger(v) },
            total: { value: filteredLines.length, format: (v) => formatInteger(v) },
          }}
        />
        {canLoadMore ? (
          <span className="text-sn-label3">{t("logs_page.scroll_up_hint")}</span>
        ) : null}
      </p>
      {loading && visibleLines.length === 0 ? (
        <SkeletonGroup label={t("logs_page.loading")} className="px-4 md:min-h-0 md:flex-1">
          <SkeletonRows
            divided={false}
            rows={16}
            columns="9rem 3.5rem minmax(0,1fr)"
            cells={["text", "pill", "text"]}
          />
        </SkeletonGroup>
      ) : (
        // 列表上下渐隐：表头行下面不画分隔线，滚上去的日志在这里淡出，而不是被硬生生截断。
        <ScrollFade
          ref={containerRef}
          onScroll={onScroll}
          className="max-h-[480px] overflow-y-auto px-4 pb-3 text-sn-label md:max-h-none md:min-h-0 md:flex-1"
        >
          {visibleLines.length === 0 ? (
            <EmptyState
              fill
              title={t("logs_page.no_logs")}
              description={t("logs_page.no_logs_desc")}
            />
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
                  const rowClassName = ["px-3 py-2", "hover:bg-sn-hover", levelStyles?.row]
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
                                <Tag {...getStatusTagProps(line.statusCode)}>{line.statusCode}</Tag>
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
      )}
      {/* 往上翻的时候才浮出来，不占表头的位置。 */}
      <button
        type="button"
        data-show={showJump || undefined}
        tabIndex={showJump ? undefined : -1}
        aria-hidden={showJump ? undefined : true}
        onClick={scrollToBottom}
        className={buttonClassName({
          variant: "secondary",
          className:
            "!absolute right-4 bottom-4 z-10 shadow-lg transition-[opacity,translate] duration-200 not-data-show:pointer-events-none not-data-show:translate-y-2 not-data-show:opacity-0 motion-reduce:transition-none",
        })}
      >
        <ArrowDown size={14} aria-hidden="true" />
        {t("logs_page.jump_to_latest")}
      </button>
    </div>
  );
}
