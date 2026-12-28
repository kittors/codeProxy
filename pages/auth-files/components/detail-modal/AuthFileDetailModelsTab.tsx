import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, RefreshCw, Search } from "@code-proxy/ui/icons";
import type { AuthFileItem } from "@code-proxy/api-client";
import {
  Button,
  EmptyState,
  Skeleton,
  TextInput,
  copyTextToClipboard,
} from "@code-proxy/ui";
import {
  matchesModelPattern,
  type AuthFileModelItem,
  type AuthFileModelOwnerGroup,
} from "@code-proxy/domain";
import { groupModelsByProvider, shouldShowModelDisplayName } from "./modalHelpers";

interface AuthFileDetailModelsTabProps {
  detailFile: AuthFileItem;
  visibleModelsList: AuthFileModelItem[];
  visibleModelsLoading: boolean;
  visibleModelsError: string | null;
  usesMappedModelOwner: boolean;
  mappedModelOwnerGroup: AuthFileModelOwnerGroup | null;
  excludedModels: string[];
  onRefreshModels: () => void;
}

/**
 * 账号详情「模型」Tab（纯正 Satin 重构）：
 * - 彻底铲除 15 条满宽死灰长条、15 个重复 provider 胶囊与大小写重复模型名；
 * - 按 provider 一次分组（分组标题显示 provider + 纯净等宽计数），组内 2–3 列通透紧凑网格；
 * - 「刷新模型」收归本 Tab 右上角局部操作，配精巧过滤框；支持一键点击复制模型 ID。
 */
export function AuthFileDetailModelsTab({
  detailFile,
  visibleModelsList,
  visibleModelsLoading,
  visibleModelsError,
  usesMappedModelOwner,
  mappedModelOwnerGroup,
  excludedModels,
  onRefreshModels,
}: AuthFileDetailModelsTabProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setQuery("");
    setCopiedId(null);
  }, [detailFile.name]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const handleCopyModel = useCallback(async (modelId: string) => {
    const ok = await copyTextToClipboard(modelId);
    if (!ok) return;
    setCopiedId(modelId);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
  }, []);

  const filteredModels = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return visibleModelsList;
    return visibleModelsList.filter((model) => {
      const idMatch = model.id.toLowerCase().includes(keyword);
      const nameMatch = (model.display_name ?? "").toLowerCase().includes(keyword);
      const ownerMatch = (model.owned_by ?? "").toLowerCase().includes(keyword);
      return idMatch || nameMatch || ownerMatch;
    });
  }, [query, visibleModelsList]);

  const groups = useMemo(
    () => groupModelsByProvider(filteredModels, t("auth_files.detail_models_group_other")),
    [filteredModels, t],
  );

  const isFiltered = query.trim().length > 0;
  const countDisplay = isFiltered
    ? `${filteredModels.length} / ${visibleModelsList.length}`
    : String(visibleModelsList.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {visibleModelsList.length > 0 ? (
            <div className="relative w-full max-w-[16rem]">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sn-label3"
              />
              <TextInput
                size="sm"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder={t("auth_files.detail_models_search_placeholder")}
                aria-label={t("auth_files.detail_models_search_placeholder")}
                className="!pl-8"
              />
            </div>
          ) : null}
          {!visibleModelsLoading &&
          visibleModelsError !== "unsupported" &&
          visibleModelsList.length > 0 &&
          (isFiltered || groups.length > 1) ? (
            <span
              className="shrink-0 text-xs tabular-nums text-sn-label3"
              data-testid="auth-file-models-count"
            >
              {countDisplay}
            </span>
          ) : null}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={onRefreshModels}
          disabled={visibleModelsLoading}
        >
          <RefreshCw size={14} className={visibleModelsLoading ? "animate-spin" : ""} />
          {t("auth_files.detail_models_refresh")}
        </Button>
      </div>

      {usesMappedModelOwner ? (
        <p className="border-b border-sn-line pb-2 text-xs text-sn-label2">
          {mappedModelOwnerGroup
            ? t("auth_files.model_owner_group_source_desc", {
                owner: mappedModelOwnerGroup.label,
                count: mappedModelOwnerGroup.models.length,
              })
            : t("auth_files.model_owner_group_unavailable")}
        </p>
      ) : null}

      {visibleModelsLoading && visibleModelsList.length === 0 ? (
        <div
          className="space-y-3"
          data-testid="auth-file-models-loading"
          aria-busy="true"
          aria-hidden="true"
        >
          <div className="flex items-center justify-between border-b border-sn-line pb-2">
            <Skeleton className="block h-3.5 w-16" rounded="sm" />
            <Skeleton className="block h-3.5 w-6" rounded="sm" />
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, index) => (
              <Skeleton key={index} className="block h-9 w-full" rounded="md" />
            ))}
          </div>
        </div>
      ) : visibleModelsError === "unsupported" ? (
        <EmptyState
          fill
          title={t("auth_files.api_not_supported")}
          description={t("auth_files.no_models_api")}
        />
      ) : visibleModelsList.length === 0 ? (
        <EmptyState
          fill
          title={t("common.no_model_data")}
          description={
            usesMappedModelOwner
              ? t("auth_files.no_owner_group_models")
              : t("auth_files_page.models_hint")
          }
        />
      ) : filteredModels.length === 0 ? (
        <EmptyState fill title={t("auth_files.detail_models_no_match")} />
      ) : (
        <div className="space-y-5" data-testid="auth-file-models-list">
          {groups.map((group) => (
            <section
              key={group.provider}
              className="min-w-0"
              data-testid={`auth-file-models-group-${group.provider}`}
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-sn-line pb-1.5">
                <h4 className="text-xs font-semibold text-sn-label2">{group.provider}</h4>
                <span
                  className="text-xs tabular-nums text-sn-label3"
                  data-testid={
                    !isFiltered && groups.length === 1 ? "auth-file-models-count" : undefined
                  }
                >
                  {group.models.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                {group.models.map((model) => {
                  const showAlias = shouldShowModelDisplayName(model.id, model.display_name);
                  const isExcluded = excludedModels.some((pattern) =>
                    matchesModelPattern(model.id, pattern),
                  );
                  const isCopied = copiedId === model.id;

                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => void handleCopyModel(model.id)}
                      title={
                        isCopied
                          ? t("common.copied", { defaultValue: "已复制" })
                          : `${t("auth_files.detail_copy_model")}: ${model.id}`
                      }
                      aria-label={
                        isCopied
                          ? t("common.copied", { defaultValue: "已复制" })
                          : `${model.id} · ${t("auth_files.detail_copy_model")}`
                      }
                      data-model-id={model.id}
                      className="sn-textbtn group flex min-w-0 w-full items-center justify-between gap-2 rounded-lg border border-transparent px-2 py-2 text-left transition-colors hover:border-sn-line hover:bg-sn-hover active:scale-[0.99]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-xs font-medium text-sn-label">
                          {model.id}
                        </span>
                        {showAlias && model.display_name ? (
                          <span className="mt-0.5 block truncate text-2xs text-sn-label3">
                            {model.display_name}
                          </span>
                        ) : null}
                      </span>

                      <span className="flex shrink-0 items-center gap-1.5">
                        {isExcluded ? (
                          <span className="inline-flex items-center gap-1 text-2xs font-medium text-sn-warning">
                            <span
                              aria-hidden="true"
                              className="size-1.5 rounded-full bg-sn-warning"
                            />
                            {t("auth_files.oauth_excluded")}
                          </span>
                        ) : null}
                        <span
                          aria-hidden="true"
                          className={[
                            "inline-flex size-5 items-center justify-center rounded text-sn-label3 transition-opacity",
                            isCopied
                              ? "text-sn-success opacity-100"
                              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                          ].join(" ")}
                        >
                          {isCopied ? <Check size={14} /> : <Copy size={14} />}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
