import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronDown, ChevronUp, ShieldCheck } from "@code-proxy/ui/icons";
import { VendorIcon } from "@code-proxy/assets";
import { EmptyState, Button, Callout, Drawer, SegmentedControl, SkeletonLines, Tag } from "@code-proxy/ui";
import type { MaskRecord, MaskRecordDetail, MaskValueHit } from "@code-proxy/api-client";
import { formatNumber } from "@code-proxy/domain";
import { FINDER_KEYS, clientMeta, valueShape } from "./maskKinds";
import { KindDot, MaskValue, useKindLabel } from "./KindChip";

const PLACEHOLDER = /\{\{[A-Z][A-Z0-9_]*_[a-z2-7]{8}(?:[a-z2-7]{8})?\}\}/g;

type View = "upstream" | "yours";

/**
 * 一个请求的脱敏详情：这一路发生了什么（收到 → 找到 → 替换 → 发出或拦下 → 换回），上游看到的
 * 原文片段（占位符按类目上色），以及每个值是什么、谁找到的、在哪、回复里换回了几处。
 *
 * 原值不在服务器上留存，「你的请求」一栏把占位符显示成值的样子（开头几个字符和长度），
 * 不是原值。选中一个值，片段里它出现的地方亮起，其余淡下去。
 */
export function MaskingRecordDrawer({
  record,
  detail,
  loading,
  onClose,
  onPrev,
  onNext,
}: {
  record: MaskRecord | null;
  detail: MaskRecordDetail | null;
  loading: boolean;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const kindLabel = useKindLabel();
  const [view, setView] = useState<View>("upstream");
  const [picked, setPicked] = useState<string>("");
  const data: MaskRecord | null = detail ?? record;
  const byPlaceholder = useMemo(() => {
    const map = new Map<string, MaskValueHit>();
    for (const value of detail?.values ?? []) if (value.placeholder) map.set(value.placeholder, value);
    return map;
  }, [detail]);

  if (!data) return null;
  const client = clientMeta(data.client);
  const clientName = client.label ?? t("privacy_masking.client.other");
  const when = new Date(data.at).toLocaleString(i18n.language, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const restored = data.restored ?? data.values.reduce((sum, v) => sum + (v.restored ?? 0), 0);
  const took = data.took_us
    ? data.took_us >= 1000
      ? `${formatNumber(data.took_us / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ms`
      : `${data.took_us} µs`
    : "";

  const steps: Array<{ title: string; sub: string; tone?: "held" | "muted" }> = [
    { title: t("privacy_masking.detail.step_received"), sub: t("privacy_masking.detail.from", { client: clientName }) },
    {
      title: t("privacy_masking.detail.step_found", { count: data.distinct }),
      sub: took ? t("privacy_masking.detail.took", { took }) : t("privacy_masking.detail.by_rules"),
    },
    { title: t("privacy_masking.detail.step_replaced", { count: data.places }), sub: t("privacy_masking.detail.with_placeholders") },
    data.blocked
      ? { title: t("privacy_masking.detail.step_held"), sub: t("privacy_masking.detail.not_sent"), tone: "held" }
      : { title: t("privacy_masking.detail.step_sent"), sub: data.channel ?? "" },
    data.blocked
      ? { title: t("privacy_masking.detail.step_back"), sub: t("privacy_masking.detail.nothing_sent"), tone: "muted" }
      : restored > 0
        ? { title: t("privacy_masking.detail.step_back_n", { count: restored }), sub: t("privacy_masking.detail.before_client", { client: clientName }) }
        : { title: t("privacy_masking.detail.step_back"), sub: t("privacy_masking.detail.nothing_named"), tone: "muted" },
  ];

  const ink = (text: string): ReactNode[] => {
    const out: ReactNode[] = [];
    let last = 0;
    for (const match of text.matchAll(PLACEHOLDER)) {
      const p = match[0];
      const at = match.index ?? 0;
      out.push(text.slice(last, at));
      const hit = byPlaceholder.get(p);
      const kind = hit?.kind ?? p.slice(2, p.lastIndexOf("_"));
      const lit = picked === "" || picked === p;
      out.push(
        <MaskValue key={`${at}-${p}`} kind={kind} masked={view === "upstream"} dim={!lit}>
          {view === "upstream" ? p : `${valueShape(hit?.head)}${hit ? ` (${hit.len})` : ""}`}
        </MaskValue>,
      );
      last = at + p.length;
    }
    out.push(text.slice(last));
    return out;
  };

  return (
    <Drawer
      open={!!record}
      onClose={onClose}
      title={t("privacy_masking.detail.title", { when })}
      description={
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {client.vendor ? <VendorIcon modelId={client.vendor} size={14} /> : null}
          {clientName}
          <ArrowRight size={12} aria-hidden="true" />
          {data.blocked ? (
            <span className="text-rose-600 dark:text-rose-300">{t("privacy_masking.feed.not_sent")}</span>
          ) : (
            <>
              {data.provider ? <VendorIcon modelId={data.provider} size={14} /> : null}
              {data.channel}
            </>
          )}
          {data.model ? <span className="text-sn-label3">· {data.model}</span> : null}
        </span>
      }
      icon={<ShieldCheck size={20} aria-hidden="true" />}
      widthClassName="sm:max-w-2xl"
      footer={
        <div className="flex w-full items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-sn-label3">{t("privacy_masking.detail.no_values_kept")}</p>
          <Button size="sm" variant="ghost" onClick={onPrev} disabled={!onPrev} aria-label={t("privacy_masking.detail.newer")}>
            <ChevronUp size={14} aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" onClick={onNext} disabled={!onNext} aria-label={t("privacy_masking.detail.older")}>
            <ChevronDown size={14} aria-hidden="true" />
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* 手机上五格并排，英文和俄语的步骤名会互相压住：改成一步一行。 */}
        <ol className="grid gap-2 sm:grid-cols-5 sm:gap-1.5" aria-label={t("privacy_masking.detail.what_happened")}>
          {steps.map((step, index) => (
            <li key={index} className="relative flex min-w-0 items-center gap-2 sm:block">
              <div
                className={[
                  "h-4 w-1 shrink-0 rounded-full sm:mb-2 sm:h-1 sm:w-auto",
                  step.tone === "held" ? "bg-rose-500" : step.tone === "muted" ? "bg-sn-label/[0.08] dark:bg-white/[0.1]" : "bg-(--pm-a)",
                ].join(" ")}
              />
              <p className={`shrink-0 text-xs font-medium ${step.tone === "held" ? "text-rose-600 dark:text-rose-300" : step.tone === "muted" ? "text-sn-label3" : "text-sn-label"}`}>
                {step.title}
              </p>
              <p className="ml-auto min-w-0 truncate text-xs text-sn-label3 sm:mt-0.5 sm:ml-0 sm:text-2xs" title={step.sub}>
                {step.sub}
              </p>
            </li>
          ))}
        </ol>

        {data.blocked ? (
          <Callout tone="danger" title={t("privacy_masking.detail.held_title")}>
            {t("privacy_masking.detail.held_body", {
              kinds: [...new Set(data.values.filter((v) => v.action === "block").map((v) => kindLabel(v.kind)))].join("、"),
            })}
          </Callout>
        ) : null}

        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-sn-label">{t("privacy_masking.detail.content")}</h3>
            <SegmentedControl
              size="sm"
              ariaLabel={t("privacy_masking.detail.content")}
              value={view}
              onChange={setView}
              options={[
                { value: "upstream", label: t("privacy_masking.detail.view_upstream") },
                { value: "yours", label: t("privacy_masking.detail.view_yours") },
              ]}
            />
          </div>
          {loading ? (
            <div className="rounded-xl bg-sn-subtle p-4" aria-busy="true">
              <SkeletonLines rows={3} />
            </div>
          ) : detail?.snippets && detail.snippets.length > 0 ? (
            <ul className="space-y-2">
              {detail.snippets.map((snippet, index) => (
                <li key={index} className="rounded-xl bg-sn-subtle px-3 py-3">
                  <p className="mb-1.5 flex items-center gap-2 text-2xs text-sn-label3">
                    {snippet.role ? <Tag size="compact">{snippet.role}</Tag> : null}
                    <span className="truncate font-mono">{snippet.field}</span>
                  </p>
                  <p className="font-mono text-xs leading-6 break-words whitespace-pre-wrap text-sn-label2">{ink(snippet.text)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact scene="inbox" title={t("privacy_masking.detail.snippets_gone")} />
          )}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-medium text-sn-label">
            {t("privacy_masking.detail.values", { count: data.distinct, places: data.places })}
          </h3>
          <ul className="grid gap-2">
            {(detail?.values ?? data.values).map((value, index) => {
              const key = value.placeholder ?? `${value.kind}-${index}`;
              const active = picked !== "" && picked === value.placeholder;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setPicked(active || !value.placeholder ? "" : value.placeholder)}
                    aria-pressed={active}
                    className={[
                      "w-full rounded-xl px-3 py-3 text-left transition-colors",
                      active
                        ? "bg-sn-active shadow-[inset_0_0_0_1px_var(--sn-line-control)]"
                        : "bg-sn-subtle hover:bg-sn-hover",
                    ].join(" ")}
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
                      <KindDot kind={value.kind} />
                      <span className="font-medium text-sn-label">{kindLabel(value.kind)}</span>
                      {value.action ? (
                        <Tag size="compact" tone={value.action === "block" ? "bad" : "warn"}>
                          {t(`privacy_masking.action.${value.action}`)}
                        </Tag>
                      ) : null}
                      <span className="ml-auto text-sn-label3 tabular-nums">×{value.n}</span>
                      {/* 值一定单独一行：开头、长度和占位符都不截断，也不挤成两行。 */}
                      <span className="flex w-full min-w-0 flex-wrap items-center gap-2 pl-4 font-mono">
                        <span className="text-sn-label">{valueShape(value.head)}</span>
                        <span className="text-2xs whitespace-nowrap text-sn-label3">
                          {t("privacy_masking.values.length", { count: value.len })}
                        </span>
                        <ArrowRight size={12} aria-hidden="true" className="shrink-0 text-sn-label3" />
                        {value.action === "warn" ? (
                          <span className="text-sn-label2">{t("privacy_masking.detail.as_written")}</span>
                        ) : (
                          <MaskValue kind={value.kind} masked>
                            {value.placeholder ?? "{{…}}"}
                          </MaskValue>
                        )}
                      </span>
                    </span>
                    <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 pl-4 text-2xs text-sn-label3">
                      <span>{t(FINDER_KEYS[value.by])}</span>
                      {value.field ? <span className="truncate font-mono">{value.field}</span> : null}
                      <span>
                        {data.blocked
                          ? t("privacy_masking.detail.not_sent_short")
                          : value.restored
                            ? t("privacy_masking.detail.restored_n", { count: value.restored })
                            : t("privacy_masking.detail.not_named")}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Drawer>
  );
}
