import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, RefreshCw } from "@code-proxy/ui/icons";
import { hasVendorIcon, VendorIcon } from "@code-proxy/assets";
import {
  Button,
  Callout,
  Card,
  CountBadge,
  DataGridPagination,
  EmptyState,
  FilterBar,
  NumberFlow,
  OverflowTooltip,
  PageHeader,
  Tag,
  copyTextToClipboard,
  iconHueClass,
  useToast,
  usePaged,
  Skeleton,
  SkeletonGroup,
} from "@code-proxy/ui";
import {
  addAvailabilityModel,
  emptyModelPricing,
  formatModelPriceAmount,
  hasModelPricing,
  loadConfiguredModelAvailability,
  loadModelPathAvailability,
  modelConfigLookupIds,
  type ModelAvailabilityItem,
  type ModelAvailabilitySource,
  type ModelPricing,
} from "@features/model-availability";
import {
  buildModelVendorStats,
  getModelVendorKey,
  ModelVendorTile,
  type ModelVendorKey,
} from "@features/model-tags";
import { ModelCapabilityBadges } from "../models/components/ModelCapabilityBadges";

type PlazaModel = {
  id: string;
  description: string;
  ownedBy: string;
  sources?: ModelAvailabilitySource[];
  pricing: ModelPricing;
  inputModalities: string[];
  outputModalities: string[];
  supportsVision: boolean;
};

type VendorFilter = "all" | ModelVendorKey;

/** 一页的卡片数：能被两列、三列、四列整除，最后一排不缺口。 */
const PAGE_SIZES = [48, 96, 192] as const;

type SourceSummary = {
  label: string;
  actualModelId: string;
  mapped: boolean;
};

const formatSourceLabel = (source: ModelAvailabilitySource): string => {
  const label = source.label.trim();
  const provider = source.provider?.trim();
  if (!label || !provider) return label;

  const parts = label.split(" · ").map((part) => part.trim());
  if (parts.length === 2 && parts[0].toLowerCase() === provider.toLowerCase()) {
    return `${parts[1]} · ${parts[0]}`;
  }
  return label;
};

const summarizeSources = (
  sources: ModelAvailabilitySource[] | undefined,
  modelId: string,
): SourceSummary[] => {
  const seen = new Set<string>();
  const entries: SourceSummary[] = [];
  for (const source of sources ?? []) {
    const label = formatSourceLabel(source);
    if (!label) continue;
    const actualModelId = source.upstreamModelId?.trim() || source.modelId?.trim() || modelId;
    const key = `${label}\x00${actualModelId}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      label,
      actualModelId,
      mapped: Boolean(actualModelId && actualModelId !== modelId),
    });
  }
  return entries;
};

function PriceChip({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  // 价格不再是一格一格的描边小卡片（卡中卡），只是价格条里的一列：标签 + 数值。
  return (
    <div className="min-w-0">
      <div className="text-2xs font-medium text-sn-label3">{label}</div>
      <div
        className={[
          "mt-0.5 truncate font-mono text-xs font-semibold tabular-nums",
          muted ? "text-sn-label3" : "text-sn-label",
        ].join(" ")}
      >
        {value}
      </div>
    </div>
  );
}

function formatPriceCell(amount: number, notPriced: string): string {
  if (!Number.isFinite(amount) || amount <= 0) return notPriced;
  return `$${formatModelPriceAmount(amount)}`;
}

/** 和 ModelPlazaCard 同高同形：图标、名字、标签、一行说明、底下三格价格。 */
function PlazaCardSkeleton() {
  return (
    <Card padding="compact" bodyClassName="flex h-47 flex-col">
      <div className="flex items-start gap-3">
        <Skeleton className="size-6 shrink-0" />
        <div className="min-w-0 flex-1 space-y-3 pt-1">
          <Skeleton className="h-3 w-32" rounded="sm" />
          <div className="flex gap-1">
            <Skeleton className="h-5 w-16" rounded="full" />
            <Skeleton className="h-5 w-12" rounded="full" />
          </div>
        </div>
      </div>
      <Skeleton className="mt-3 h-2 w-4/5 opacity-60" rounded="sm" />
      <Skeleton className="mt-6 h-2 w-2/5 opacity-60" rounded="sm" />
      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-sn-line pt-3">
        {[0, 1, 2].map((index) => (
          <span key={index} className="space-y-2">
            <Skeleton className="h-2 w-8 opacity-60" rounded="sm" />
            <Skeleton className="h-3 w-12" rounded="sm" />
          </span>
        ))}
      </div>
    </Card>
  );
}

function ModelPlazaCard({
  model,
  onCopied,
}: {
  model: PlazaModel;
  onCopied: (ok: boolean) => void;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const sourceEntries = useMemo(
    () => summarizeSources(model.sources, model.id),
    [model.id, model.sources],
  );
  const priced = hasModelPricing(model.pricing);
  const notPriced = t("model_plaza.not_priced");
  const sourceSummary = sourceEntries
    .map((entry) =>
      entry.mapped ? `${entry.label} → ${entry.actualModelId}` : entry.label,
    )
    .join(" · ");

  const handleCopy = () => {
    void copyTextToClipboard(model.id).then((ok) => {
      onCopied(ok);
      if (!ok) return;
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  // 价格条与卡片正文用 1px 极细线分隔，保持卡片通透底色。
  const priceGrid =
    model.pricing.mode === "call" ? (
      <div className="grid grid-cols-1 gap-2 border-t border-sn-line pt-2">
        <PriceChip
          label={t("model_plaza.price_per_call")}
          value={formatPriceCell(model.pricing.pricePerCall, notPriced)}
          muted={model.pricing.pricePerCall <= 0}
        />
      </div>
    ) : (
      <div className="grid grid-cols-3 gap-2 border-t border-sn-line pt-2">
        <PriceChip
          label={t("model_plaza.input_price")}
          value={formatPriceCell(model.pricing.inputPricePerMillion, notPriced)}
          muted={model.pricing.inputPricePerMillion <= 0}
        />
        <PriceChip
          label={t("model_plaza.output_price")}
          value={formatPriceCell(model.pricing.outputPricePerMillion, notPriced)}
          muted={model.pricing.outputPricePerMillion <= 0}
        />
        <PriceChip
          label={t("model_plaza.cache_price")}
          value={formatPriceCell(
            model.pricing.cacheReadPricePerMillion > 0
              ? model.pricing.cacheReadPricePerMillion
              : model.pricing.cachedPricePerMillion,
            notPriced,
          )}
          muted={
            model.pricing.cacheReadPricePerMillion <= 0 &&
            model.pricing.cachedPricePerMillion <= 0
          }
        />
      </div>
    );


  return (
    <div data-testid="model-plaza-card" className="h-full min-h-[180px]">
      <Card
        padding="compact"
        bodyClassName="mt-0 flex h-full min-h-[156px] flex-col"
        className="group h-full transition-shadow hover:shadow-sn-lift"
      >
        <div className="flex items-start gap-3">
          <ModelVendorTile modelId={model.id} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex h-6 min-w-0 items-center gap-1.5">
                  <h3
                    className="truncate text-sm leading-5 font-semibold text-sn-label"
                    title={model.id}
                  >
                    <span className="font-mono leading-none">{model.id}</span>
                  </h3>
                </div>
                {model.ownedBy ? (
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
                    {(() => {
                      const vendorKey = getModelVendorKey(model.ownedBy);
                      const brandId = vendorKey === "other" ? model.ownedBy : vendorKey;
                      return (
                        <Tag tone="brand" vendor={brandId} className="shrink-0">
                          {hasVendorIcon(brandId) ? <VendorIcon modelId={brandId} size={12} /> : null}
                          <span>{model.ownedBy}</span>
                        </Tag>
                      );
                    })()}
                    <ModelCapabilityBadges
                      model={{
                        id: model.id,
                        inputModalities: model.inputModalities,
                        outputModalities: model.outputModalities,
                        supportsVision: model.supportsVision,
                      }}
                      size="sm"
                      showUnknown={false}
                    />
                  </div>
                ) : (
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
                    <p className="truncate text-2xs text-sn-label3">
                      {t("model_plaza.no_owner")}
                    </p>
                    <ModelCapabilityBadges
                      model={{
                        id: model.id,
                        inputModalities: model.inputModalities,
                        outputModalities: model.outputModalities,
                        supportsVision: model.supportsVision,
                      }}
                      size="sm"
                      showUnknown={false}
                    />
                  </div>
                )}
              </div>
              <Button
                size="xs"
                variant="ghost"
                onClick={handleCopy}
                className="shrink-0 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                title={t("model_plaza.copy_id")}
                aria-label={t("model_plaza.copy_id")}
              >
                {copied ? (
                  <Check size={12} className="text-emerald-500" />
                ) : (
                  <Copy size={12} className={`text-sn-label3 ${iconHueClass(Copy)}`} />
                )}
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-2 min-h-8 min-w-0 flex-1" data-testid="model-description-space">
          <p
            className="line-clamp-2 break-words text-xs leading-4 text-sn-label3"
            data-testid="model-description-clamp"
          >
            {model.description?.trim()
              ? model.description
              : t("model_plaza.no_description")}
          </p>
        </div>

        <div className="mt-2 min-h-4">
          {sourceSummary ? (
            <OverflowTooltip content={sourceSummary} className="block w-full min-w-0">
              <p
                className="truncate text-2xs text-sn-label3"
                data-testid="model-plaza-source"
              >
                {sourceSummary}
              </p>
            </OverflowTooltip>
          ) : (
            <p className="truncate text-2xs text-transparent" aria-hidden="true">
              —
            </p>
          )}
        </div>

        <div className="mt-auto pt-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-2xs font-medium text-sn-label3">
              {t("model_plaza.pricing")}
            </span>
            {!priced ? (
              <span className="text-2xs text-sn-label3">
                {t("model_plaza.not_priced")}
              </span>
            ) : model.pricing.mode === "token" ? (
              <span className="text-2xs text-sn-label3">
                {t("model_plaza.per_million")}
              </span>
            ) : null}
          </div>
          {priceGrid}
        </div>
      </Card>
    </div>
  );
}

function mergePlazaModels(
  configuredItems: ModelAvailabilityItem[],
  pathModelIds: string[],
  useMappedOwnerModels: boolean,
  configuredScoped: boolean,
): PlazaModel[] {
  const configuredById = new Map<string, ModelAvailabilityItem>();
  for (const item of configuredItems) addAvailabilityModel(configuredById, item);
  // When configured-availability is scoped (tenant channel-group allow-list),
  // it is the source of truth. Path-only IDs used to re-introduce models that
  // AllowedModels already removed (e.g. xAI live discovery via path-availability).
  // Mapped-owner mode likewise trusts the configured list only.
  // Unscoped tenants keep path ∪ configured enrichment.
  const nextIds =
    useMappedOwnerModels || configuredScoped
      ? configuredItems.map((item) => item.id)
      : [...pathModelIds, ...configuredItems.map((item) => item.id)];

  return Array.from(new Set(nextIds))
    .sort((a, b) => a.localeCompare(b))
    .map((id) => {
      const exactConfigured = configuredById.get(id.toLowerCase());
      let configured = exactConfigured;
      for (const candidate of modelConfigLookupIds(id)) {
        configured = configuredById.get(candidate);
        if (configured) break;
      }
      const inputModalities = configured?.inputModalities ?? [];
      const outputModalities = configured?.outputModalities ?? [];
      return {
        id,
        description: configured?.description?.trim() ?? "",
        ownedBy: exactConfigured?.owned_by?.trim() ?? "",
        sources: exactConfigured?.sources,
        pricing: configured?.pricing ?? emptyModelPricing(),
        inputModalities,
        outputModalities,
        supportsVision:
          configured?.supportsVision ??
          inputModalities.some((m) => m.toLowerCase() === "image"),
      };
    });
}

export function ModelPlazaPage() {
  const { t } = useTranslation();
  const { notify } = useToast();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [models, setModels] = useState<PlazaModel[]>([]);
  const [filter, setFilter] = useState("");
  const [selectedVendor, setSelectedVendor] = useState<VendorFilter>("all");

  const loadModels = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [configuredAvailability, pathAvailability] = await Promise.all([
        loadConfiguredModelAvailability().catch(() => null),
        loadModelPathAvailability().catch(() => null),
      ]);

      const useMappedOwnerModels = configuredAvailability?.usesMappedOwners === true;
      const configuredScoped = configuredAvailability?.scoped === true;
      const rootV1ModelIds =
        pathAvailability?.items
          .filter((item) =>
            item.paths.some(
              (path) =>
                path.scope === "root" && path.method === "GET" && path.path === "/v1/models",
            ),
          )
          .map((item) => item.id) ?? [];

      setModels(
        mergePlazaModels(
          configuredAvailability?.items ?? [],
          rootV1ModelIds,
          useMappedOwnerModels,
          configuredScoped,
        ),
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("model_plaza.load_failed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  const vendorStats = useMemo(
    () => buildModelVendorStats(
      models.map((model) => model.id),
      t("common.other"),
    ),
    [models, t],
  );

  const filteredModels = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return models.filter((model) => {
      if (selectedVendor !== "all" && getModelVendorKey(model.id) !== selectedVendor) {
        return false;
      }
      if (!needle) return true;
      const sourceText = summarizeSources(model.sources, model.id)
        .map((entry) => `${entry.label} ${entry.actualModelId}`)
        .join(" ")
        .toLowerCase();
      return (
        model.id.toLowerCase().includes(needle) ||
        model.description.toLowerCase().includes(needle) ||
        model.ownedBy.toLowerCase().includes(needle) ||
        sourceText.includes(needle)
      );
    });
  }, [filter, models, selectedVendor]);

  const handleCopied = useCallback(
    (ok: boolean) => {
      notify(
        ok
          ? { type: "success", message: t("model_plaza.copied"), duration: 1200 }
          : { type: "error", message: t("notification.copy_failed") },
      );
    },
    [notify, t],
  );

  const { shown, paged, pagination } = usePaged(
    filteredModels,
    PAGE_SIZES[0],
    `${selectedVendor}|${filter}`,
  );

  return (
    // 不要在根节点加 overflow-x-hidden：会把 overflow-y 计算成 auto，
    // 从而切断相对 AppShell 滚动容器的 sticky 吸顶。
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title={t("shell.nav_model_plaza")}
        description={t("model_plaza.subtitle")}
        meta={loading && models.length === 0 ? null : (
          <span className="inline-flex items-center gap-1">
            <CountBadge className="ml-0">
              <NumberFlow effect="fade" value={filteredModels.length} format={(v) => String(Math.round(v))} />
            </CountBadge>
            {filter || selectedVendor !== "all" ? (
              <span className="inline-flex items-center gap-0.5 text-2xs tabular-nums text-sn-label3">
                <span>/</span>
                <NumberFlow effect="fade" value={models.length} format={(v) => String(Math.round(v))} />
              </span>
            ) : null}
          </span>
        )}
        actions={
          <Button variant="secondary" onClick={() => void loadModels()} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {t("model_plaza.refresh")}
          </Button>
        }
      >
        <FilterBar
          search={{ value: filter, onChange: setFilter, placeholder: t("model_plaza.search") }}
          filters={[
            {
              id: "vendor",
              width: "lg",
              label: t("model_plaza.vendor"),
              allLabel: t("model_plaza.vendor_all"),
              value: selectedVendor,
              emptyValue: "all",
              onChange: (value) => setSelectedVendor(value as VendorFilter),
              options: vendorStats.map((stat) => ({
                value: stat.key,
                label: stat.label,
                count: stat.count,
                icon: <VendorIcon modelId={stat.key} size={14} />,
              })),
            },
          ]}
        />
      </PageHeader>

      <div className="flex min-w-0 flex-col gap-4">
        {error ? (
          <Callout tone="danger" role="alert">
            {error}
          </Callout>
        ) : null}

        {loading && models.length === 0 ? (
          <SkeletonGroup
            label={t("model_plaza.loading")}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
          >
            {Array.from({ length: 12 }, (_, index) => (
              <PlazaCardSkeleton key={index} />
            ))}
          </SkeletonGroup>
        ) : filteredModels.length > 0 ? (
          <>
            <div
              className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
              data-testid="model-plaza-grid"
            >
              {shown.map((model) => (
                <ModelPlazaCard key={model.id} model={model} onCopied={handleCopied} />
              ))}
            </div>
            {paged ? (
              <DataGridPagination {...pagination} pageSizeOptions={[...PAGE_SIZES]} />
            ) : null}
          </>
        ) : (
          <EmptyState
            fill
            scene={models.length === 0 ? "folder" : "search"}
            title={models.length === 0 ? t("model_plaza.no_models") : t("model_plaza.no_match")}
            description={
              models.length === 0
                ? t("model_plaza.no_models_desc")
                : t("model_plaza.no_match_desc")
            }
          />
        )}
      </div>
    </div>
  );
}
