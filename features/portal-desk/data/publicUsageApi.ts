import {
  ApiError,
  MANAGEMENT_API_PREFIX,
  detectApiBaseFromLocation,
  portalClient,
  publicApiClient,
  type PublicTutorial,
} from "@code-proxy/api-client";
import {
  emptyModelPricing,
  normalizeModelModalities,
  normalizeModelPricing,
  type ModelPricing,
} from "@features/model-availability";
import { rememberPortalLook } from "../shell/portalLook";
import type { ChartDataResponse, PublicLogsResponse, PublicUsageSummaryResponse } from "./types";

type LogContentBodyPart = "input" | "output";

type PublicLogContentResponse =
  | { id: number; model: string; part: LogContentBodyPart; content: string }
  | { input_content: string; output_content: string; model: string };

export type PublicModelItem = {
  id: string;
  description: string;
  ownedBy: string;
  /** 价格已经乘好倍率。 */
  pricing: ModelPricing;
  /** 按几倍算；没定价的、旧后端没说的不带。 */
  rate?: number;
  /** 倍率分时段的：什么时候（毫秒时间戳）变成多少。 */
  rateNext?: { rate: number; at: number };
  inputModalities: string[];
  outputModalities: string[];
  supportsVision: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const extractModelItems = (payload: unknown): unknown[] => {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.models)) return payload.models;
  return [];
};

export const normalizePublicModelItem = (item: unknown): PublicModelItem | null => {
  if (!isRecord(item)) return null;
  const id = String(item.id ?? item.model_id ?? item.name ?? "").trim();
  if (!id) return null;
  const inputModalities = normalizeModelModalities(item.input_modalities ?? item.inputModalities);
  const outputModalities = normalizeModelModalities(
    item.output_modalities ?? item.outputModalities,
  );
  const rate = isRecord(item.pricing) ? item.pricing.billing_rate : undefined;
  const next = isRecord(item.pricing) ? item.pricing.billing_rate_next : undefined;
  const nextAt = isRecord(next) ? Date.parse(String(next.at)) : Number.NaN;
  const explicitVision = item.supports_vision ?? item.supportsVision;
  const supportsVision =
    typeof explicitVision === "boolean"
      ? explicitVision
      : inputModalities.some((m) => m.toLowerCase() === "image");

  return {
    id,
    description: String(item.description ?? "").trim(),
    ownedBy: String(item.owned_by ?? item.ownedBy ?? "").trim(),
    pricing: isRecord(item.pricing) ? normalizeModelPricing(item) : emptyModelPricing(),
    ...(typeof rate === "number" && rate >= 0 ? { rate } : {}),
    ...(isRecord(next) && typeof next.rate === "number" && Number.isFinite(nextAt)
      ? { rateNext: { rate: next.rate, at: nextAt } }
      : {}),
    inputModalities,
    outputModalities,
    supportsVision,
  };
};

const postPublicUsage = <T>(params: {
  path: string;
  body: Record<string, unknown>;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<T> => {
  if (params.portalAccount) {
    return portalClient.post<T>(`${MANAGEMENT_API_PREFIX}/public${params.path}`, params.body, {
      signal: params.signal,
    });
  }
  return publicApiClient.post<T>(params.path, params.body, { signal: params.signal });
};

const extractModels = (payload: unknown): PublicModelItem[] => {
  const byId = new Map<string, PublicModelItem>();
  for (const item of extractModelItems(payload)) {
    const model = normalizePublicModelItem(item);
    if (!model) continue;
    byId.set(model.id.toLowerCase(), model);
  }
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
};

export async function fetchPublicLogs(params: {
  apiKey: string;
  page?: number;
  size?: number;
  days?: number;
  apiKeyIds?: string[];
  models?: string[];
  channels?: string[];
  statuses?: string[];
  apiKeyIdsEmpty?: boolean;
  modelsEmpty?: boolean;
  channelsEmpty?: boolean;
  statusesEmpty?: boolean;
  /** Agent 筛选；"__unknown__" 选没有客户端名的请求。旧后端不认，没有 client_names 筛选项时别传。 */
  clientNames?: string[];
  clientNamesEmpty?: boolean;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<PublicLogsResponse> {
  return postPublicUsage<PublicLogsResponse>({
    path: "/usage/logs",
    portalAccount: params.portalAccount,
    body: {
      ...(params.portalAccount ? {} : { api_key: params.apiKey }),
      page: params.page,
      size: params.size,
      days: params.days,
      api_key_ids: params.apiKeyIds,
      models: params.models,
      channels: params.channels,
      statuses: params.statuses,
      api_key_ids_empty: params.apiKeyIdsEmpty,
      models_empty: params.modelsEmpty,
      channels_empty: params.channelsEmpty,
      statuses_empty: params.statusesEmpty,
      client_names: params.clientNames,
      client_names_empty: params.clientNamesEmpty,
    },
    signal: params.signal,
  });
}

export async function fetchPublicChartData(params: {
  apiKey: string;
  days?: number;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<ChartDataResponse> {
  return postPublicUsage<ChartDataResponse>({
    path: "/usage/chart-data",
    portalAccount: params.portalAccount,
    body: {
      ...(params.portalAccount ? {} : { api_key: params.apiKey }),
      days: params.days,
    },
    signal: params.signal,
  });
}

export async function fetchPublicUsageSummary(params: {
  apiKey: string;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<PublicUsageSummaryResponse> {
  const summary = await postPublicUsage<PublicUsageSummaryResponse>({
    path: "/usage/summary",
    portalAccount: params.portalAccount,
    body: params.portalAccount ? {} : { api_key: params.apiKey },
    signal: params.signal,
  });
  rememberPortalLook(summary?.appearance);
  return summary;
}

export async function fetchPublicLogContent(params: {
  id: number;
  apiKey: string;
  part: LogContentBodyPart;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<PublicLogContentResponse> {
  if (!Number.isInteger(params.id) || params.id <= 0) {
    throw new Error("Invalid log id");
  }

  return postPublicUsage<PublicLogContentResponse>({
    path: `/usage/logs/${params.id}/content`,
    portalAccount: params.portalAccount,
    body: {
      ...(params.portalAccount ? {} : { api_key: params.apiKey }),
      part: params.part,
      format: "json",
    },
    signal: params.signal,
  });
}

export interface PortalRouteAttempt {
  n: number;
  provider: string;
  account: number;
  change: string;
  at: string;
  durationMs: number;
  outcome: string;
  status: number;
  reason: string;
}

export interface PortalRouteTrace {
  attempts: PortalRouteAttempt[];
  stopped: string;
  omitted: number;
}

const toPositiveInt = (value: unknown): number => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
};

const toNonNegativeMs = (value: unknown): number => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
};

const toTrimmedString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/** 只提取白名单字段，绝不保留账号名、渠道名、分组名或错误原文。 */
export function normalizePortalRouteTrace(raw: unknown): PortalRouteTrace | null {
  if (!isRecord(raw) || !Array.isArray(raw.attempts)) return null;
  const attempts: PortalRouteAttempt[] = [];
  raw.attempts.forEach((item, index) => {
    if (!isRecord(item)) return;
    const n = toPositiveInt(item.n) || index + 1;
    attempts.push({
      n,
      provider: toTrimmedString(item.provider),
      account: toPositiveInt(item.account),
      change: toTrimmedString(item.change) || (index === 0 ? "first" : "unknown"),
      at: toTrimmedString(item.at),
      durationMs: toNonNegativeMs(item.duration_ms),
      outcome: toTrimmedString(item.outcome) || "unknown",
      status: toPositiveInt(item.status),
      reason: toTrimmedString(item.reason),
    });
  });
  if (attempts.length === 0) return null;
  return {
    attempts,
    stopped: toTrimmedString(raw.stopped) || "unknown",
    omitted: toPositiveInt(raw.omitted),
  };
}

export async function fetchPortalLogRoute(params: {
  id: number;
  signal?: AbortSignal;
}): Promise<PortalRouteTrace | null> {
  if (!Number.isInteger(params.id) || params.id <= 0) return null;
  try {
    const raw = await portalClient.get<unknown>(
      `${MANAGEMENT_API_PREFIX}/public/usage/logs/${params.id}/content?part=route`,
      { signal: params.signal },
    );
    return normalizePortalRouteTrace(raw);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) return null;
    return null;
  }
}

/** 管理员给这个页面选的教程；enabled 是「使用教程」有没有对这个人开着。 */
export const fetchPublicTutorials = (params: {
  apiKey: string;
  portalAccount?: boolean;
  signal?: AbortSignal;
}): Promise<{ enabled: boolean; items: PublicTutorial[] }> =>
  postPublicUsage({
    path: "/tutorials",
    portalAccount: params.portalAccount,
    body: params.portalAccount ? {} : { api_key: params.apiKey },
    signal: params.signal,
  });

/** 教程里的图。<img> 带不了登录信息，编号本身就是凭证。 */
export const publicTutorialImageUrl = (id: string): string =>
  `${detectApiBaseFromLocation()}${MANAGEMENT_API_PREFIX}/public/tutorial-images/${encodeURIComponent(id)}`;

/**
 * 一把 Key 能用的模型和价格。价格按这把 Key 的倍率算；portalAccount 是登录了的主人在看，按他账号的
 * 倍率算（后端声明 owned-key-rates 才能带）。
 */
export async function fetchAvailableModels(
  apiKey: string,
  { portalAccount = false }: { portalAccount?: boolean } = {},
): Promise<PublicModelItem[]> {
  const base = detectApiBaseFromLocation();
  const token = portalAccount ? await portalClient.freshAccessToken() : "";
  const resp = await fetch(`${base}/v1/models`, {
    headers: { Authorization: `Bearer ${apiKey.trim()}`, ...(token ? { "X-Portal-Token": token } : {}) },
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(text || `Request failed (${resp.status})`);
  }
  return extractModels(await resp.json());
}
