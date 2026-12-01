import { Skeleton } from "@code-proxy/ui";

/**
 * 「字段」Tab 同构骨架屏：贴合真实左右对齐设置行结构，彻底消灭裸文字「加载中...」与大白洞。
 */
export function FieldsTabSkeleton() {
  return (
    <div
      className="space-y-6"
      data-testid="auth-file-fields-loading"
      aria-busy="true"
      aria-hidden="true"
    >
      <div className="space-y-1.5">
        <Skeleton className="block h-3 w-20" rounded="sm" />
        <div className="divide-y divide-sn-line border-t border-sn-line">
          <div className="grid grid-cols-1 items-center gap-x-8 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="space-y-2">
              <Skeleton className="block h-3.5 w-28" rounded="sm" />
              <Skeleton className="block h-3 w-56 max-w-full" rounded="sm" />
            </div>
            <Skeleton className="block h-9 w-full" rounded="md" />
          </div>
          <div className="grid grid-cols-1 items-center gap-x-8 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="space-y-2">
              <Skeleton className="block h-3.5 w-36" rounded="sm" />
              <Skeleton className="block h-3 w-64 max-w-full" rounded="sm" />
            </div>
            <Skeleton className="block h-6 w-11" rounded="full" />
          </div>
          <div className="grid grid-cols-1 items-center gap-x-8 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="space-y-2">
              <Skeleton className="block h-3.5 w-40" rounded="sm" />
              <Skeleton className="block h-3 w-72 max-w-full" rounded="sm" />
            </div>
            <Skeleton className="block h-6 w-11" rounded="full" />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <Skeleton className="block h-3 w-20" rounded="sm" />
        <div className="divide-y divide-sn-line border-t border-sn-line">
          <div className="grid grid-cols-1 items-center gap-x-8 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="space-y-2">
              <Skeleton className="block h-3.5 w-24" rounded="sm" />
              <Skeleton className="block h-3 w-48 max-w-full" rounded="sm" />
            </div>
            <Skeleton className="block h-9 w-full" rounded="md" />
          </div>
          <div className="grid grid-cols-1 items-center gap-x-8 gap-y-2.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="space-y-2">
              <Skeleton className="block h-3.5 w-32" rounded="sm" />
              <Skeleton className="block h-3 w-60 max-w-full" rounded="sm" />
            </div>
            <Skeleton className="block h-9 w-full" rounded="md" />
          </div>
        </div>
      </div>
    </div>
  );
}
