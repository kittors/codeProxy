import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { VendorIcon } from "@code-proxy/assets";
import { maskSensitiveIdentity } from "@code-proxy/domain";
import {
  Button,
  Callout,
  EmptyState,
  PageHeader,
  SegmentedControl,
  Select,
  Skeleton,
  surface,
  useChartAppearanceKey,
  useSensitiveDataMasking,
  useTheme,
} from "@code-proxy/ui";
import { ArrowUpCircle, RefreshCw } from "@code-proxy/ui/icons";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { providerDisplayName } from "@features/pool-capacity";
import { DailyCard } from "./components/DailyCard";
import { PeriodsCard } from "./components/PeriodsCard";
import { metricHue } from "./components/boardParts";
import { useUsageBoard } from "./hooks/useUsageBoard";
import { openBook } from "./model/board";
import "./usage-board.css";

const RANGES = ["7", "14", "30", "90"] as const;
type Range = (typeof RANGES)[number];

/**
 * 「额度用量」页（运行观测下）：AI 账号的每个重置周期用掉了多少额度，每天又花在哪个账号、哪个
 * 用户身上。范围和服务商写在地址栏里，链接发给别人看到的是同一屏。
 */
export function UsageBoardPage() {
  const { t } = useTranslation();
  const auth = useOptionalAuth();
  const canSeeConsumers = auth?.can("monitor.read") ?? true;
  const {
    state: { mode },
  } = useTheme();
  const isDark = mode === "dark";
  const appearanceKey = useChartAppearanceKey();
  const [masked] = useSensitiveDataMasking();
  const nameOf = useCallback(
    (name: string) => (masked ? maskSensitiveIdentity(name) : name),
    [masked],
  );

  const [params, setParams] = useSearchParams();
  const asked = params.get("days");
  const range: Range = RANGES.find((value) => value === asked) ?? "14";
  const provider = params.get("provider") ?? "";
  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const { data, error, unsupported, loading, reload } = useUsageBoard(
    Number(range),
    canSeeConsumers,
  );
  const providers = useMemo(
    () => [...new Set((data?.board.accounts ?? []).map((account) => account.provider))].sort(),
    [data],
  );
  // 地址栏里带着一个已经没有账号的服务商时，当作没筛。
  const activeProvider = providers.includes(provider) ? provider : "";
  const book = useMemo(
    () => (data ? openBook(data.board, data.consumers, activeProvider) : null),
    [data, activeProvider],
  );

  if (unsupported) {
    return (
      <section>
        <PageHeader title={t("shell.nav_usage_board")} />
        <EmptyState
          icon={<ArrowUpCircle size={20} aria-hidden="true" />}
          title={t("usage_board.unsupported_title")}
          description={t("usage_board.unsupported_desc")}
        />
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title={t("shell.nav_usage_board")}
        description={t("usage_board.subtitle")}
        actions={
          <>
            {providers.length > 1 ? (
              <div className="w-40">
                <Select
                  value={activeProvider}
                  onChange={(value) => setParam("provider", value)}
                  aria-label={t("usage_board.provider_aria")}
                  options={[
                    { value: "", label: t("usage_board.all_providers") },
                    ...providers.map((key) => ({
                      value: key,
                      label: (
                        <span className="flex min-w-0 items-center gap-2">
                          <VendorIcon modelId={key} size={14} />
                          <span className="truncate">{providerDisplayName(key)}</span>
                        </span>
                      ),
                    })),
                  ]}
                />
              </div>
            ) : null}
            <Button variant="secondary" size="md" onClick={reload} disabled={loading}>
              <RefreshCw
                size={16}
                aria-hidden="true"
                className={loading ? "motion-safe:animate-spin" : undefined}
              />
              {t("common.refresh")}
            </Button>
          </>
        }
      >
        <SegmentedControl
          size="sm"
          ariaLabel={t("usage_board.range_aria")}
          value={range}
          onChange={(value) => setParam("days", value === "14" ? "" : value)}
          options={RANGES.map((value) => ({
            value,
            label: t("usage_board.range", { count: Number(value) }),
          }))}
        />
      </PageHeader>

      {error ? (
        <Callout
          tone="danger"
          role="alert"
          title={t("usage_board.load_failed")}
          className="mb-4"
          actions={
            <Button size="sm" variant="secondary" onClick={reload}>
              {t("common.retry")}
            </Button>
          }
        >
          {error}
        </Callout>
      ) : null}

      {data && book ? (
        <div
          key={appearanceKey}
          className="space-y-4 transition-opacity duration-200 motion-reduce:transition-none"
          // 换范围时留着旧数据、压暗一点，新的到了再换，不闪骨架屏。
          style={{ opacity: loading && data.board.days.length !== Number(range) ? 0.55 : 1 }}
          aria-busy={loading}
        >
          <PeriodsCard
            board={data.board}
            accounts={book.accounts}
            nowMs={data.receivedAt}
            hue={metricHue("share", isDark)}
            nameOf={nameOf}
          />
          <DailyCard
            book={book}
            isDark={isDark}
            canSeeConsumers={canSeeConsumers && data.consumers !== null}
            nameOf={nameOf}
          />
        </div>
      ) : error ? null : (
        <BoardSkeleton />
      )}
    </section>
  );
}

function BoardSkeleton() {
  const card = `${surface({ radius: "xl" })} p-4`;
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className={`${card} space-y-4`}>
        <Skeleton className="h-4 w-32" />
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex items-center gap-5">
            <Skeleton className="h-8 w-44" rounded="lg" />
            <Skeleton className="h-12 flex-1" rounded="lg" />
          </div>
        ))}
      </div>
      <div className={`${card} space-y-4`}>
        <Skeleton className="h-4 w-32" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-20" rounded="lg" />
          ))}
        </div>
        <Skeleton className="h-64" rounded="lg" />
      </div>
    </div>
  );
}
