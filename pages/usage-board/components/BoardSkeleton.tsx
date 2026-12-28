import { Card, Skeleton, SkeletonGroup } from "@code-proxy/ui";

const BARS = [62, 78, 80, 58, 34, 18, 46, 66, 74, 40, 52, 22, 20, 28];
const NAMES = ["w-32", "w-28", "w-36", "w-24", "w-32", "w-28", "w-36", "w-24"];

/** 「每天用了多少」：指标条、柱图、账号 × 日期的格子，右边是「谁在用」的方块图。 */
function DailySkeleton() {
  return (
    <Card>
      <div className="mb-3 flex h-7 items-center justify-between gap-6">
        <Skeleton className="h-3 w-56 max-w-full" rounded="sm" />
        <Skeleton className="h-7 w-28 shrink-0" rounded="full" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex items-end justify-between gap-3 p-3">
            <div className="space-y-2">
              <Skeleton className="h-3 w-20" rounded="sm" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-2 w-28 opacity-60" rounded="sm" />
            </div>
            <div className="hidden h-7 items-end gap-0.5 xl:flex">
              {BARS.slice(0, 9).map((height, bar) => (
                <Skeleton key={bar} className="w-1.5" rounded="sm" style={{ height: `${height}%` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-6 xl:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="flex h-32 items-end gap-1 pl-44 max-md:pl-0">
            {BARS.map((height, bar) => (
              <Skeleton key={bar} className="flex-1" style={{ height: `${height}%` }} />
            ))}
          </div>
          <div className="mt-6 space-y-1">
            {NAMES.map((width, row) => (
              <div key={row} className="flex h-7 items-center gap-1">
                <span className="flex w-43 shrink-0 items-center gap-2 max-md:hidden">
                  <Skeleton className="size-4 shrink-0" rounded="full" />
                  <Skeleton className={`h-3 ${width}`} rounded="sm" />
                </span>
                {BARS.map((_, cell) => (
                  <Skeleton key={cell} className="h-6 flex-1" rounded="sm" />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3 max-xl:hidden">
          <Skeleton className="h-3 w-24" rounded="sm" />
          <div className="grid min-h-0 flex-1 grid-cols-[1.4fr_1fr_0.8fr] grid-rows-[1.3fr_1fr_0.8fr] gap-1">
            {["row-span-2", "", "", "", "", "row-span-1", "", ""].map((span, index) => (
              <Skeleton key={index} className={span} />
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** 「重置周期」：一行一个账号，左边是名字和当前用量，右边是历次周期的方块。 */
function PeriodsSkeleton() {
  return (
    <Card>
      <Skeleton className="h-3 w-64 max-w-full" rounded="sm" />
      <div className="mt-3 divide-y divide-sn-line [mask-image:linear-gradient(#000_55%,transparent)]">
        {NAMES.map((width, row) => (
          <div key={row} className="flex items-center gap-6 py-4">
            <span className="flex w-48 shrink-0 items-center gap-3">
              <Skeleton className="size-5 shrink-0" rounded="full" />
              <span className="min-w-0 flex-1 space-y-2">
                <Skeleton className={`h-3 ${width}`} rounded="sm" />
                <Skeleton className="h-2 w-20 opacity-60" rounded="sm" />
              </span>
            </span>
            <span className="w-52 shrink-0 space-y-2 max-lg:hidden">
              <Skeleton className="h-3 w-24" rounded="sm" />
              <Skeleton className="h-2 w-full" rounded="full" />
            </span>
            <span className="flex min-w-0 flex-1 gap-1">
              {BARS.slice(0, 8).map((_, cell) => (
                <Skeleton key={cell} className="h-11 flex-1" />
              ))}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function BoardSkeleton({ tab, label }: { tab: "daily" | "periods"; label: string }) {
  return (
    <SkeletonGroup label={label}>
      {tab === "periods" ? <PeriodsSkeleton /> : <DailySkeleton />}
    </SkeletonGroup>
  );
}
