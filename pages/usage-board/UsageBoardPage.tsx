import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { maskSensitiveIdentity } from "@code-proxy/domain";
import {
  Button,
  Callout,
  Card,
  EmptyState,
  PageHeader,
  SegmentedControl,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  useChartAppearanceKey,
  useSensitiveDataMasking,
  useTheme,
} from "@code-proxy/ui";
import { ArrowUpCircle, Gauge, RefreshCw, Search } from "@code-proxy/ui/icons";
import { useOptionalAuth } from "@app/providers/AuthProvider";
import { AccountDetail } from "./components/AccountDetail";
import { BoardFilters } from "./components/BoardFilters";
import { DailyCard } from "./components/DailyCard";
import { PeriodsCard } from "./components/PeriodsCard";
import { metricHue } from "./components/boardParts";
import { BOARD_TABS, RANGES, useBoardView, type BoardTab } from "./hooks/useBoardView";
import { useUsageBoard } from "./hooks/useUsageBoard";
import { openBook } from "./model/board";
import { matcher } from "./model/filter";
import "./usage-board.css";
import "./periods.css";

/**
 * 「额度用量」页（运行观测下）：一个标签看每天的额度花在哪个账号、哪个用户身上，另一个标签看 AI
 * 账号的每个重置周期用掉了多少。两边用同一组筛选；点某个账号能看它全部的周期。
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

  const view = useBoardView();
  const { range, tab } = view;
  const { data, error, unsupported, loading, reload } = useUsageBoard(
    Number(range),
    canSeeConsumers,
  );
  const accounts = data?.board.accounts;
  // 地址栏里带着一个已经没有账号的分类时，当作没筛。
  const provider = accounts?.some((item) => item.provider === view.filter.provider)
    ? view.filter.provider
    : "";
  const plan = accounts?.some(
    (item) => item.plan === view.filter.plan && (!provider || item.provider === provider),
  )
    ? view.filter.plan
    : "";
  const { state } = view.filter;
  const query = view.deferredQuery;
  const keep = useMemo(
    () => matcher({ query, provider, plan, state }),
    [query, provider, plan, state],
  );
  const book = useMemo(
    () => (data ? openBook(data.board, data.consumers, keep) : null),
    [data, keep],
  );
  const resetKey = `${query}|${provider}|${plan}|${state}|${range}`;
  const hue = metricHue("share", isDark);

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
            <SegmentedControl
              ariaLabel={t("usage_board.range_aria")}
              value={range}
              onChange={view.setRange}
              options={RANGES.map((value) => ({
                value,
                label: t("usage_board.range", { count: Number(value) }),
              }))}
            />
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
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Tabs value={tab} onValueChange={(next) => view.setTab(next as BoardTab)}>
            <TabsList aria-label={t("shell.nav_usage_board")}>
              {BOARD_TABS.map((key) => (
                <TabsTrigger key={key} value={key}>
                  {t(`usage_board.tab.${key}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {accounts && accounts.length > 1 ? (
            <BoardFilters
              accounts={accounts}
              filter={{ ...view.filter, provider, plan }}
              active={keep !== null}
              onChange={view.setFilter}
            />
          ) : null}
        </div>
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
          key={`${appearanceKey}|${tab}`}
          className="ub-panel"
          // 换范围时留着旧数据、压暗一点，新的到了再换，不闪骨架屏。
          style={{ opacity: loading && data.board.days.length !== Number(range) ? 0.55 : 1 }}
          aria-busy={loading}
        >
          {book.accounts.length === 0 && (keep !== null || tab === "periods") ? (
            <Card>
              {keep ? (
                <EmptyState
                  icon={<Search size={20} aria-hidden="true" />}
                  title={t("usage_board.filter.empty")}
                  description={t("usage_board.filter.empty_desc")}
                />
              ) : (
                <EmptyState
                  icon={<Gauge size={20} aria-hidden="true" />}
                  title={t("usage_board.no_accounts")}
                  description={t("usage_board.no_accounts_desc")}
                />
              )}
            </Card>
          ) : tab === "daily" ? (
            <DailyCard
              book={book}
              isDark={isDark}
              canSeeConsumers={canSeeConsumers && data.consumers !== null}
              nameOf={nameOf}
              onOpen={view.openAccount}
              resetKey={resetKey}
            />
          ) : (
            <PeriodsCard
              board={data.board}
              accounts={book.accounts}
              nowMs={data.receivedAt}
              hue={hue}
              nameOf={nameOf}
              sort={view.sort}
              onSort={view.setSort}
              onOpen={view.openAccount}
              resetKey={resetKey}
            />
          )}
        </div>
      ) : error ? null : (
        <BoardSkeleton tab={tab} />
      )}
      {data ? (
        <AccountDetail
          account={data.board.accounts.find((item) => item.subject === view.account) ?? null}
          days={data.board.days}
          pick={view.pick}
          stamp={data.receivedAt}
          nowMs={data.receivedAt}
          hue={hue}
          nameOf={nameOf}
          onClose={view.closeAccount}
        />
      ) : null}
    </section>
  );
}

function BoardSkeleton({ tab }: { tab: BoardTab }) {
  if (tab === "periods") {
    return (
      <Card aria-hidden="true">
        <div className="space-y-5">
          <Skeleton className="h-4 w-80 max-w-full" />
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-center gap-6">
              <Skeleton className="h-9 w-44" rounded="lg" />
              <Skeleton className="h-9 w-56 max-md:hidden" rounded="lg" />
              <Skeleton className="h-14 flex-1" rounded="lg" />
            </div>
          ))}
        </div>
      </Card>
    );
  }
  return (
    <Card aria-hidden="true">
      <div className="space-y-4">
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-20" rounded="lg" />
          ))}
        </div>
        <Skeleton className="h-80" rounded="lg" />
      </div>
    </Card>
  );
}
