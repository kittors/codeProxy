import { apiClient } from "../client/client";
import { isRecord } from "./helpers";

/** 门户长什么样（后端 internal/portalappearance）。 */
export interface PortalAppearance {
  keys_view: "cards" | "table";
  density: "comfortable" | "compact";
  text_size: "small" | "standard" | "large" | "larger";
  width: "standard" | "wide" | "full";
}

/** Key 查询页的外观：没有「我的 Key」那一页，其余和门户一样。 */
export type PortalKeyLook = Omit<PortalAppearance, "keys_view">;

/** 管理端的整份：门户自己的，和 Key 查询页那一套。旧后端两边共用，不带 key。 */
export interface PortalAppearanceSettings extends PortalAppearance {
  key?: PortalKeyLook;
}

/** 每一项能选什么，按界面上从左到右的顺序。 */
export const PORTAL_APPEARANCE_CHOICES: {
  readonly [Question in keyof PortalAppearance]: readonly PortalAppearance[Question][];
} = {
  keys_view: ["cards", "table"],
  density: ["comfortable", "compact"],
  text_size: ["small", "standard", "large", "larger"],
  width: ["standard", "wide", "full"],
};

export const DEFAULT_PORTAL_APPEARANCE: PortalAppearance = {
  keys_view: "cards",
  density: "comfortable",
  text_size: "standard",
  width: "standard",
};

const pick = <Question extends keyof PortalAppearance>(
  record: Record<string, unknown>,
  question: Question,
): PortalAppearance[Question] => {
  const choices = PORTAL_APPEARANCE_CHOICES[question];
  return (
    choices.find((choice) => choice === record[question]) ?? DEFAULT_PORTAL_APPEARANCE[question]
  );
};

/** 后端给的外观；没给（旧后端、这次没读到）是 null。认不出的选项按默认，后端可能比面板新。 */
export const readPortalAppearance = (value: unknown): PortalAppearance | null =>
  isRecord(value)
    ? {
        keys_view: pick(value, "keys_view"),
        density: pick(value, "density"),
        text_size: pick(value, "text_size"),
        width: pick(value, "width"),
      }
    : null;

const readSettings = (value: unknown): PortalAppearanceSettings => {
  const own = readPortalAppearance(value) ?? DEFAULT_PORTAL_APPEARANCE;
  const key = isRecord(value) ? readPortalAppearance(value.key) : null;
  if (!key) return own;
  const { density, text_size, width } = key;
  return { ...own, key: { density, text_size, width } };
};

/** 只写改了的那一项。 */
export type PortalAppearanceChange = Partial<PortalAppearance> & { key?: Partial<PortalKeyLook> };

export const portalAppearanceApi = {
  get: async () => readSettings(await apiClient.get<unknown>("/portal-appearance")),
  /** 返回存好以后的整份。 */
  update: async (change: PortalAppearanceChange) =>
    readSettings(await apiClient.put<unknown>("/portal-appearance", change)),
};
