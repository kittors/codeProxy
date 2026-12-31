import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Callout, EmptyState, SectionLoader, copyTextToClipboard, useToast } from "@code-proxy/ui";
import { Check, Copy, Search } from "@code-proxy/ui/icons";
import { formatModelPriceAmount, hasModelPricing, ModelCapabilityBadges } from "@features/model-availability";
import { buildModelVendorStats, getModelVendorKey, type ModelVendorKey } from "@features/model-tags";
import { RefreshButton, vendorTint, VendorMark } from "@features/portal-desk";
import type { PublicModelItem } from "@features/portal-desk/data/publicUsageApi";
import type { PublicModels } from "./usePublicModels";
import "./portal-models.css";

type VendorFilter = "all" | ModelVendorKey;

/** 厂商键是小写的代号；这里给人看，用他们自己的写法。表里没有的照原样显示。 */
const MAKER_NAMES: Partial<Record<ModelVendorKey, string>> = {
  gpt: "GPT",
  claude: "Claude",
  gemini: "Gemini",
  deepseek: "DeepSeek",
  qwen: "Qwen",
  kimi: "Kimi",
  llama: "Llama",
  mistral: "Mistral",
  glm: "GLM",
  minimax: "MiniMax",
  grok: "Grok",
  hunyuan: "Hunyuan",
  mimo: "MiMo",
};

const price = (amount: number): string | null =>
  Number.isFinite(amount) && amount > 0 ? `$${formatModelPriceAmount(amount)}` : null;

function Price({ label, amount }: { label: string; amount: number }) {
  const { t } = useTranslation();
  const value = price(amount);
  return (
    <span role="cell" className="dk-price" data-none={value ? undefined : ""}>
      <span className="dk-cap">{label}</span>
      {value ?? t("model_plaza.not_priced")}
    </span>
  );
}

/** 今天就变的只写钟点，隔天的带上星期。 */
const whenText = (at: number, locale: string) => {
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(locale, { ...(today ? {} : { weekday: "short" }), hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
};

/** 按几倍算：便宜了、贵了、按原价，颜色各不一样；分时段的写下次什么时候变成多少。 */
function Rate({ value, next }: { value: number; next?: PublicModelItem["rateNext"] }) {
  const { t, i18n } = useTranslation();
  return (
    <span role="cell" className="dk-price dk-rate" data-rate={value < 1 ? "less" : value > 1 ? "more" : undefined}>
      <span className="dk-cap">{t("portal_desk.models.rate")}</span>
      <span>{t("billing_rate.value", { rate: value })}</span>
      {next ? (
        <small>{t("portal_desk.models.rate_next", { time: whenText(next.at, i18n.language), rate: next.rate })}</small>
      ) : null}
    </span>
  );
}

/** 价目表里的一行：名字（点一下就复制）、能力、说明，右边是倍率（rated）和三档价格。 */
function ModelRow({ model, rated }: { model: PublicModelItem; rated: boolean }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [copied, setCopied] = useState(false);
  const { pricing } = model;
  const cache = pricing.cacheReadPricePerMillion > 0 ? pricing.cacheReadPricePerMillion : pricing.cachedPricePerMillion;
  return (
    <div role="row" className="dk-menu-row" data-testid="apikey-lookup-model-card">
      <div role="cell" className="dk-menu-what">
        <div className="dk-menu-name">
          <button
            type="button"
            data-done={copied ? "" : undefined}
            aria-label={t("portal_desk.models.copy", { model: model.id })}
            onClick={() => {
              void copyTextToClipboard(model.id).then((ok) => {
                if (!ok) {
                  notify({ type: "error", message: t("notification.copy_failed") });
                  return;
                }
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            <span>{model.id}</span>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          </button>
          {copied ? (
            <small role="status">{t("model_plaza.copied")}</small>
          ) : (
            <ModelCapabilityBadges
              model={{
                id: model.id,
                inputModalities: model.inputModalities,
                outputModalities: model.outputModalities,
                supportsVision: model.supportsVision,
              }}
              size="sm"
              showUnknown={false}
              tagClassName="dk-can"
            />
          )}
        </div>
        {model.description?.trim() ? (
          <p className="line-clamp-2" title={model.description} data-testid="model-description-clamp">
            {model.description}
          </p>
        ) : null}
      </div>
      {model.rate === undefined ? null : <Rate value={model.rate} next={model.rateNext} />}
      {!hasModelPricing(pricing) ? (
        <span role="cell" className="dk-price dk-price-wide" data-none="" data-whole={rated && model.rate === undefined ? "" : undefined}>
          {t("portal_desk.models.no_price")}
        </span>
      ) : pricing.mode === "call" ? (
        <span role="cell" className="dk-price dk-price-wide">
          {t("portal_desk.models.per_call", { price: price(pricing.pricePerCall) ?? "$0" })}
        </span>
      ) : (
        <>
          <Price label={t("model_plaza.input_price")} amount={pricing.inputPricePerMillion} />
          <Price label={t("model_plaza.output_price")} amount={pricing.outputPricePerMillion} />
          <Price label={t("model_plaza.cache_price")} amount={cache} />
        </>
      )}
    </div>
  );
}

/**
 * 可用模型：一张按厂商分组的价目表。价格已经乘好倍率，倍率单独一列写明按几倍算。用户来这里只为两件事——找到要填的模型名、比一比价格，
 * 所以名字能直接复制，价格上下对齐。
 */
export function PortalModels({ source: { models, loading, error, forAccount, refresh } }: { source: PublicModels }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [vendor, setVendor] = useState<VendorFilter>("all");
  const vendors = useMemo(
    () =>
      buildModelVendorStats(models.map((model) => model.id), t("common.other")).map((item) => ({
        ...item,
        label: MAKER_NAMES[item.key] ?? item.label,
      })),
    [models, t],
  );
  // 刷新或换账号后选中的厂商可能没了。
  const picked = vendors.some((item) => item.key === vendor) ? vendor : "all";

  const rated = models.some((model) => model.rate !== undefined);
  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const matches = models.filter(
      (model) =>
        !needle ||
        [model.id, model.description, model.ownedBy].some((text) => text.toLowerCase().includes(needle)),
    );
    return vendors
      .filter((item) => picked === "all" || item.key === picked)
      .map((item) => ({ ...item, models: matches.filter((model) => getModelVendorKey(model.id) === item.key) }))
      .filter((item) => item.models.length > 0);
  }, [models, picked, search, vendors]);

  return (
    <section data-testid="apikey-lookup-models-scroll-area">
      <header className="dk-head">
        <h3 className="dk-title">{t("portal_desk.nav.models")}</h3>
        <p className="dk-dim text-sm">{t(!rated ? "portal_desk.models.hint" : forAccount ? "portal_desk.models.hint_account" : "portal_desk.models.hint_rated")}</p>
        <div className="dk-head-end">
          <label className="dk-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("model_plaza.search")}
              aria-label={t("model_plaza.search")}
            />
          </label>
          <RefreshButton busy={loading} onClick={() => void refresh()} />
        </div>
      </header>

      {vendors.length > 1 ? (
        <div role="group" aria-label={t("model_plaza.vendor")} className="dk-makers">
          <button type="button" data-all="" aria-pressed={picked === "all"} onClick={() => setVendor("all")}>
            {t("model_plaza.filter_all")}
            <small>{models.length}</small>
          </button>
          {vendors.map((item) => (
            <button
              key={item.key}
              type="button"
              className="dk-branded"
              style={vendorTint(item.key)}
              aria-pressed={picked === item.key}
              onClick={() => setVendor(item.key)}
            >
              <span className="dk-tile">
                <VendorMark id={item.key} size={16} />
              </span>
              {item.label}
              <small>{item.count}</small>
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      ) : null}

      {loading && models.length === 0 ? (
        <SectionLoader text={t("model_plaza.loading")} />
      ) : groups.length > 0 ? (
        <div role="table" aria-label={t("portal_desk.nav.models")} className="dk-menu" data-rated={rated ? "" : undefined} data-changes={models.some((model) => model.rateNext) ? "" : undefined} data-testid="apikey-lookup-model-grid">
          {groups.map((group) => (
            <div role="rowgroup" key={group.key} className="dk-card dk-branded dk-menu-group" style={vendorTint(group.key)}>
              <div role="row" className="dk-menu-row dk-menu-head">
                <span role="columnheader" className="dk-menu-vendor">
                  <span className="dk-tile">
                    <VendorMark id={group.key} size={20} />
                  </span>
                  {group.label}
                </span>
                {rated ? <span role="columnheader">{t("portal_desk.models.rate")}</span> : null}
                <span role="columnheader">{t("model_plaza.input_price")}</span>
                <span role="columnheader">{t("model_plaza.output_price")}</span>
                <span role="columnheader">{t("model_plaza.cache_price")}</span>
              </div>
              {group.models.map((model) => (
                <ModelRow key={model.id} model={model} rated={rated} />
              ))}
            </div>
          ))}
        </div>
      ) : error ? null : (
        <EmptyState
          fill
          scene={models.length === 0 ? "folder" : "search"}
          title={t(models.length === 0 ? "model_plaza.no_models" : "model_plaza.no_match")}
          description={t(
            models.length === 0 ? "portal_desk.models.none_hint" : "portal_desk.models.no_match_hint",
          )}
        />
      )}
    </section>
  );
}
