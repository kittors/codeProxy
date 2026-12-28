import { useTranslation } from "react-i18next";
import { Skeleton } from "@code-proxy/ui";
import { WordPolicySkeleton } from "@features/word-policy";

/** 敏感词页的占位：左边四层规则集，右边一份词表。 */
export function WordPoliciesSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6 lg:min-h-0 lg:flex-1 lg:flex-row">
      <div className="grid grid-cols-2 content-start gap-1 lg:w-64 lg:shrink-0 lg:grid-cols-1" aria-hidden="true">
        {["w-20", "w-24", "w-16", "w-20"].map((width, index) => (
          <div key={index} className="flex h-14 items-center gap-3 px-3">
            <Skeleton className="size-4 shrink-0" rounded="sm" />
            <span className="min-w-0 flex-1 space-y-2">
              <Skeleton className={`h-3 ${width}`} rounded="sm" />
              <Skeleton className="h-2 w-32 opacity-60" rounded="sm" />
            </span>
          </div>
        ))}
      </div>
      <WordPolicySkeleton label={t("common.loading")} />
    </div>
  );
}
