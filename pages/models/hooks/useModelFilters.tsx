import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelIcon, type FilterField } from "@code-proxy/ui";
import { resolveModelCapabilities, type ModelCapabilityKey } from "@features/model-availability";
import { getModelVendorKey } from "@features/model-tags";
import { hasModelPricingData, normalizeOwnerValue } from "../modelsUtils";
import type { ModelItem, ModelOwnerPreset } from "../types";

const CAPABILITIES: ReadonlyArray<{ key: ModelCapabilityKey; label: string }> = [
  { key: "text", label: "models_page.capability_text" },
  { key: "vision", label: "models_page.capability_vision" },
  { key: "image", label: "models_page.capability_image_output" },
  { key: "video", label: "models_page.capability_video" },
  { key: "audio", label: "models_page.capability_audio" },
];

const priceStateOf = (model: ModelItem) =>
  model.priceLocked ? "locked" : hasModelPricingData(model) ? "priced" : "unpriced";

const tally = <T,>(items: readonly T[], keysOf: (item: T) => readonly string[]) => {
  const counts = new Map<string, number>();
  for (const item of items)
    for (const key of keysOf(item)) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
};

/** 模型目录的搜索与筛选。上千个模型时先让输入框跟手，列表稍后跟上。 */
export function useModelFilters(models: ModelItem[], owners: ModelOwnerPreset[]) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState("");
  const [status, setStatus] = useState("");
  const [price, setPrice] = useState("");
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const words = useDeferredValue(search.trim().toLowerCase());

  // 能力要看模型名和模态推断，先算好一次，换筛选条件时不再重算。
  const facts = useMemo(
    () =>
      models.map((model) => ({
        model,
        owner: normalizeOwnerValue(model.owned_by),
        price: priceStateOf(model),
        capabilities: resolveModelCapabilities(model),
        haystack: `${model.id} ${model.owned_by} ${model.description}`.toLowerCase(),
      })),
    [models],
  );

  const filtered = useMemo(
    () =>
      facts
        .filter(
          (fact) =>
            (!owner || fact.owner === owner) &&
            (!status || (fact.model.enabled ? "enabled" : "disabled") === status) &&
            // 「已定价」包含手工定价的。
            (!price || fact.price === price || (price === "priced" && fact.price === "locked")) &&
            (capabilities.length === 0 ||
              capabilities.every((key) => fact.capabilities.includes(key as ModelCapabilityKey))) &&
            (!words || fact.haystack.includes(words)),
        )
        .map((fact) => fact.model),
    [capabilities, facts, owner, price, status, words],
  );

  const fields = useMemo<FilterField[]>(() => {
    const byOwner = tally(facts, (fact) => [fact.owner]);
    const byPrice = tally(facts, (fact) => [fact.price]);
    const byCapability = tally(facts, (fact) => fact.capabilities);
    const enabled = facts.filter((fact) => fact.model.enabled).length;
    const locked = byPrice.get("locked") ?? 0;
    return [
      {
        id: "owner",
        label: t("models_page.col_owner"),
        value: owner,
        onChange: setOwner,
        allLabel: t("models_page.all_owners"),
        allCount: facts.length,
        options: owners
          .map((item) => {
            const vendor = getModelVendorKey(item.value);
            const brand = vendor === "other" ? item.value : vendor;
            return {
              value: item.value,
              label: item.label || item.value,
              searchText: item.description,
              count: byOwner.get(item.value) ?? 0,
              icon: <ModelIcon modelId={brand} size={16} />,
            };
          })
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      },
      {
        id: "status",
        label: t("models_page.col_status"),
        value: status,
        onChange: setStatus,
        allCount: facts.length,
        options: [
          { value: "enabled", label: t("models_page.enabled"), count: enabled },
          { value: "disabled", label: t("models_page.disabled"), count: facts.length - enabled },
        ],
      },
      {
        id: "price",
        label: t("models_page.col_price"),
        value: price,
        onChange: setPrice,
        allCount: facts.length,
        options: [
          {
            value: "priced",
            label: t("models_page.priced"),
            count: (byPrice.get("priced") ?? 0) + locked,
          },
          {
            value: "unpriced",
            label: t("models_page.not_priced"),
            count: byPrice.get("unpriced") ?? 0,
          },
          ...(locked > 0
            ? [{ value: "locked", label: t("models_page.price_locked"), count: locked }]
            : []),
        ],
      },
      {
        id: "capability",
        label: t("models_page.col_capabilities"),
        values: capabilities,
        onChange: setCapabilities,
        options: CAPABILITIES.filter(({ key }) => byCapability.has(key)).map(({ key, label }) => ({
          value: key,
          label: t(label),
          count: byCapability.get(key),
        })),
      },
    ];
  }, [capabilities, facts, owner, owners, price, status, t]);

  const clear = useCallback(() => {
    setSearch("");
    setOwner("");
    setStatus("");
    setPrice("");
    setCapabilities([]);
  }, []);

  return {
    search,
    setSearch,
    owner,
    setOwner,
    fields,
    filtered,
    clear,
    active: Boolean(search.trim() || owner || status || price || capabilities.length),
  };
}
