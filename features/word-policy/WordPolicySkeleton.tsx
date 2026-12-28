import { Skeleton, SkeletonGroup, SkeletonRows, surface } from "@code-proxy/ui";

/** 一份词表还没读到时：标题和说明、一行工具、规则表。 */
export function WordPolicySkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2 py-1">
          <Skeleton className="h-4 w-32" rounded="sm" />
          <Skeleton className="h-2 w-80 max-w-full opacity-60" rounded="sm" />
        </div>
        <Skeleton className="h-5 w-9 shrink-0" rounded="full" />
      </div>
      <Skeleton className="h-7 w-40" rounded="full" />
      <div className={`${surface({ radius: "xl" })} flex min-h-96 flex-1 flex-col overflow-hidden px-4 lg:min-h-0`}>
        <SkeletonRows
          rows={18}
          columns="minmax(0,2.2fr) minmax(0,1.6fr) 4rem 4rem"
          cells={["text", "text", "switch", "actions"]}
        />
      </div>
    </SkeletonGroup>
  );
}
