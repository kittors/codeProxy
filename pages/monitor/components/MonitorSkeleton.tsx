import { Skeleton, surface } from "@code-proxy/ui";

const card = `${surface({ radius: "xl" })} p-4`;
const Title = ({ className = "w-24" }: { className?: string }) => (
  <Skeleton className={`h-4 ${className}`} />
);

/** 首次加载的骨架：和真实版面同一套栅格、同样的行高，数据到位时只有内容变，位置不跳。 */
export function MonitorSkeleton() {
  return (
    <div className="mc-page" aria-hidden="true">
      <div className={`${surface({ radius: "xl" })} mc-now`}>
        <div className="mc-health">
          <div className="flex h-7 items-center">
            <Title />
          </div>
          <Skeleton className="mt-3 h-9 w-20" rounded="lg" />
          <Skeleton className="mt-3 h-5" />
          <div className="mt-4 space-y-2">
            {["w-11/12", "w-4/5", "w-2/3"].map((width) => (
              <Skeleton key={width} className={`h-4 ${width}`} />
            ))}
          </div>
        </div>
        <div className="mc-live">
          <div className="flex h-7 items-center">
            <Title className="w-40" />
          </div>
          <div className="mc-live-stats">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index}>
                <Skeleton className="h-4 w-16" />
                <Skeleton className="mt-1 h-6 w-12" />
              </div>
            ))}
          </div>
          <Skeleton className="mt-3 min-h-32 flex-1" rounded="lg" />
        </div>
      </div>
      <div className={card}>
        <div className="flex h-7 items-center">
          <Title className="w-32" />
        </div>
        <div className="mc-metrics mt-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="mc-metric">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="mt-2 h-7 w-24" />
              <Skeleton className="mt-1 h-4 w-28" />
              <Skeleton className="mt-3 h-7" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-4 h-72" rounded="lg" />
      </div>
      <div className="mc-pair">
        {[0, 1].map((index) => (
          <div key={index} className={card}>
            <div className="flex h-7 items-center">
              <Title />
            </div>
            <Skeleton className="mt-3 h-66" rounded="lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
