import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "@code-proxy/ui/icons";
import {
  AnimatedNumber,
  Button,
  EmptyState,
  NumberFlow,
  SectionHeader,
  SegmentedControl,
  Skeleton,
  StatusTag,
  surface,
} from "@code-proxy/ui";
import type { MaskSummary } from "@code-proxy/api-client";
import { formatInteger } from "@code-proxy/domain";
import { formatCompact } from "./format";
import { MaskingFlow } from "./flow/MaskingFlow";
import type { MaskCategory } from "./maskKinds";
import { MaskingCategoryBar } from "./MaskingCategoryBar";
import { MaskingDayBars } from "./MaskingDayBars";
import { MaskingExplainer } from "./MaskingExplainer";
import "./summary.css";

/** 占位照着加载完的样子：左边大数字、分类条、按天的柱子，右边两列节点中间一扇门。 */
function SummaryBodySkeleton() {
  const side = (reverse: boolean) => (
    <div className="flex w-36 flex-col justify-around">
      {["w-16", "w-24", "w-20", "w-14"].map((width) => (
        <div key={width} className={`flex items-center gap-3 ${reverse ? "" : "flex-row-reverse"}`}>
          <Skeleton className="size-9 shrink-0" rounded="lg" />
          <Skeleton className={`h-3 ${width}`} rounded="sm" />
        </div>
      ))}
    </div>
  );
  return (
    <div className="pm-hero" aria-hidden="true">
      <div className="flex flex-col gap-4">
        <div className="space-y-3">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-3 w-48" rounded="sm" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-2 w-full" rounded="full" />
          <Skeleton className="h-3 w-40" rounded="sm" />
        </div>
        <div className="flex h-14 items-end gap-1.5">
          {[90, 60, 78, 46, 30, 52, 86].map((height, index) => (
            <Skeleton
              key={index}
              className="flex-1"
              rounded="sm"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
      <div className="flex h-60 items-stretch justify-between gap-6 max-lg:hidden">
        {side(false)}
        <Skeleton className="h-16 w-12 self-center" rounded="lg" />
        {side(true)}
      </div>
    </div>
  );
}

/**
 * 观测页的头卡：这段时间没让上游看到的有多少（处数是主角，副指标是不同的值、请求数和被拦下的
 * 请求），分哪几类，每天各多少；右边是从哪些客户端来、发往哪些渠道；最下面一行说脱敏怎么做的。
 *
 * 脱敏关着、也从没遮过任何东西时，不摆一个 0 出来让人以为「坏了」，而是说清现在请求原样发往
 * 上游，并给出打开的入口。门户只读、开不开由管理员决定：那里只说明，不给入口；流向图右边是上游
 * 厂商而不是渠道，不能点来筛选。
 */
export function MaskingSummaryCard({
  summary,
  enabled,
  days,
  onDays,
  selectedClient,
  selectedChannel,
  category = null,
  onSelect,
  onOpenSettings,
  scope = "tenant",
}: {
  summary: MaskSummary | null;
  enabled: boolean;
  days: 7 | 30;
  onDays: (days: 7 | 30) => void;
  selectedClient?: string;
  selectedChannel?: string;
  /** 下面的列表正在看哪一类：图上跟着只亮这一类。 */
  category?: MaskCategory | null;
  onSelect: (side: "client" | "channel", id: string) => void;
  onOpenSettings: () => void;
  scope?: "tenant" | "portal";
}) {
  const { t } = useTranslation();
  const [pointed, setPointed] = useState<MaskCategory | null>(null);
  const [explaining, setExplaining] = useState(false);
  const toggleExplaining = () => setExplaining((open) => !open);
  const card = `${surface({ radius: "xl" })} pm-summary`;
  const explainer = <MaskingExplainer open={explaining} onToggle={toggleExplaining} />;

  if (summary && summary.requests === 0 && !enabled) {
    return (
      <section className={card}>
        <EmptyState
          scene="off"
          title={
            scope === "portal"
              ? t("privacy_masking.portal.off_title")
              : t("privacy_masking.off.title")
          }
          description={
            scope === "portal"
              ? t("privacy_masking.portal.off_desc")
              : t("privacy_masking.off.description")
          }
          action={
            scope === "portal" ? undefined : (
              <Button size="sm" variant="primary" onClick={onOpenSettings}>
                <ShieldCheck size={14} aria-hidden="true" />
                {t("privacy_masking.off.turn_on")}
              </Button>
            )
          }
        />
        {explainer}
      </section>
    );
  }

  return (
    <section className={card} aria-labelledby="pm-summary-title">
      <SectionHeader
        as="h2"
        titleId="pm-summary-title"
        title={t("privacy_masking.summary.title")}
        description={
          enabled || !summary
            ? t("privacy_masking.summary.subtitle_on")
            : t("privacy_masking.summary.subtitle_off")
        }
        actions={
          <>
            {/* 设置和统计还没到，先不说「开着」还是「关着」。 */}
            {summary ? (
              <StatusTag tone={enabled ? "ok" : "neutral"}>
                {enabled ? t("privacy_masking.status_on") : t("privacy_masking.status_off")}
              </StatusTag>
            ) : (
              <Skeleton className="h-5 w-16" rounded="full" />
            )}
            <SegmentedControl
              size="sm"
              ariaLabel={t("privacy_masking.range_aria")}
              value={String(days) as "7" | "30"}
              onChange={(value) => onDays(value === "30" ? 30 : 7)}
              options={[
                { value: "7", label: t("privacy_masking.range_7") },
                { value: "30", label: t("privacy_masking.range_30") },
              ]}
            />
          </>
        }
      />

      {summary ? (
        <div className="pm-hero">
          <div className="pm-hero-side">
            <div>
              <p className="pm-total">
                <AnimatedNumber value={summary.places} format={(v) => formatInteger(v)} />
                <span>{t("privacy_masking.summary.places", { count: summary.places })}</span>
              </p>
              <ul className="pm-facts">
                <li>
                  <b>
                    <NumberFlow value={summary.distinct} format={formatCompact} />
                  </b>
                  {t("privacy_masking.summary.distinct")}
                </li>
                <li>
                  <b>
                    <NumberFlow value={summary.requests} format={formatCompact} />
                  </b>
                  {t("privacy_masking.summary.requests")}
                </li>
                {summary.blocked > 0 ? (
                  <li data-held="">
                    <b>
                      <NumberFlow value={summary.blocked} format={formatCompact} />
                    </b>
                    {t("privacy_masking.summary.blocked")}
                  </li>
                ) : null}
              </ul>
            </div>
            <MaskingCategoryBar kinds={summary.kinds} onPoint={setPointed} />
            <MaskingDayBars days={summary.days} />
          </div>
          {summary.clients.length > 0 && summary.channels.length > 0 ? (
            <MaskingFlow
              summary={summary}
              selectedClient={selectedClient}
              selectedChannel={selectedChannel}
              category={pointed ?? category}
              onSelect={onSelect}
              channelsSelectable={scope !== "portal"}
              explaining={explaining}
              onExplain={toggleExplaining}
            />
          ) : (
            <EmptyState compact title={t("privacy_masking.summary.nothing_yet")} />
          )}
        </div>
      ) : (
        <SummaryBodySkeleton />
      )}
      {explainer}
    </section>
  );
}
