import { useTranslation } from "react-i18next";
import { PageHeader, Skeleton, Tabs, TabsList, TabsTrigger, surface } from "@code-proxy/ui";
import { MaskingExplainer } from "./MaskingExplainer";
import { MaskingFeedRows } from "./MaskingFeed";
import { MaskingSummaryCard } from "./MaskingSummaryCard";

const nothing = () => undefined;

/** 后端能力还没读到时的「隐私脱敏」页：标题、页签、说明都是真的，只有数字和记录是占位。 */
export function MaskingOverviewLoading({ pageTitle }: { pageTitle: string }) {
  const { t } = useTranslation();
  return (
    <>
      <Tabs value="overview" onValueChange={nothing}>
        <PageHeader title={pageTitle}>
          <TabsList aria-label={t("privacy_masking.title")} className="max-w-full">
            <TabsTrigger value="overview">{t("privacy_masking.tab.overview")}</TabsTrigger>
            <TabsTrigger value="settings">{t("privacy_masking.tab.settings")}</TabsTrigger>
          </TabsList>
        </PageHeader>
      </Tabs>
      <div className="flex flex-col gap-4">
        <MaskingSummaryCard
          summary={null}
          enabled={false}
          days={7}
          onDays={nothing}
          onSelect={nothing}
          onOpenSettings={nothing}
        />
        <MaskingExplainer />
        <section className={surface({ radius: "xl" })}>
          <div className="space-y-3 px-4 pt-4 pb-1" aria-hidden="true">
            <Skeleton className="h-7 w-32" rounded="full" />
            <div className="flex gap-1.5">
              {["w-16", "w-20", "w-24", "w-20"].map((width, index) => (
                <Skeleton key={index} className={`h-6 ${width}`} rounded="full" />
              ))}
            </div>
          </div>
          <MaskingFeedRows label={t("common.loading")} />
        </section>
      </div>
    </>
  );
}
