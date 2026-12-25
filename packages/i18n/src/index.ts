import i18n from "i18next";
import { initReactI18next } from "react-i18next";

export const STORAGE_KEY_LANGUAGE = "cli-proxy-language";
export const LANGUAGE_ORDER = ["zh-CN", "en", "ru"] as const;
export type Language = (typeof LANGUAGE_ORDER)[number];
type TranslationResource = Record<string, unknown>;

const localeLoaders: Record<Language, () => Promise<TranslationResource>> = {
  "zh-CN": () => import("./locales/zh-CN.json").then((mod) => mod.default),
  en: () => import("./locales/en.json").then((mod) => mod.default),
  ru: () => import("./locales/ru.json").then((mod) => mod.default),
};

const loadedLanguages = new Set<string>();
const pendingLoads = new Map<string, Promise<void>>();

const resolveLanguage = (language: string): Language =>
  LANGUAGE_ORDER.includes(language as Language) ? (language as Language) : "zh-CN";

const getInitialLanguage = (): string => {
  if (typeof window === "undefined") return "zh-CN";
  try {
    const stored = localStorage.getItem(STORAGE_KEY_LANGUAGE);
    if (stored) {
      const parsed = JSON.parse(stored);
      const candidate = parsed?.state?.language ?? parsed?.language ?? parsed;
      if (typeof candidate === "string" && LANGUAGE_ORDER.includes(candidate as Language)) {
        return candidate;
      }
    }
  } catch {}
  if (typeof navigator !== "undefined") {
    const raw = navigator.language || "zh-CN";
    if (raw.toLowerCase().startsWith("zh")) return "zh-CN";
    return "en";
  }
  return "zh-CN";
};

export const ensureLanguageResources = async (language: string): Promise<void> => {
  const resolved = resolveLanguage(language);
  if (loadedLanguages.has(resolved)) return;

  const pending = pendingLoads.get(resolved);
  if (pending) return pending;

  const load = localeLoaders[resolved]()
    .then((resource) => {
      i18n.addResourceBundle(resolved, "translation", resource, true, true);
      loadedLanguages.add(resolved);
    })
    .finally(() => {
      pendingLoads.delete(resolved);
    });
  pendingLoads.set(resolved, load);
  return load;
};

const loadInitialResource = async (language: Language) => {
  const resource = await localeLoaders[language]();
  return [language, { translation: resource }] as const;
};

const initialLanguage = resolveLanguage(getInitialLanguage());
// Block startup on the active language only; fallback bundles stream in below.
const initialEntries = [await loadInitialResource(initialLanguage)];

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: Object.fromEntries(initialEntries),
    lng: initialLanguage,
    // en before zh-CN so partially translated locales (ru) degrade to English.
    fallbackLng: ["en", "zh-CN"],
    interpolation: { escapeValue: false },
    defaultNS: "translation",
    fallbackNS: "translation",
    react: {
      useSuspense: false,
      // Re-render when a lazily loaded fallback bundle lands.
      bindI18n: "languageChanged added",
    },
  });
}

loadedLanguages.add(initialLanguage);
/**
 * 在后台补上回退语言包。由调用方在首屏出来之后再触发：它有 140 KB，以前一启动就下，
 * 慢链路上会和首屏要用的页面代码、登录态接口抢带宽。
 */
export const loadFallbackLanguages = (): Promise<void> =>
  Promise.all(
    (["en", "zh-CN"] as Language[])
      .filter((language) => language !== initialLanguage)
      .map((language) => ensureLanguageResources(language).catch(() => undefined)),
  ).then(() => undefined);

const originalChangeLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = (async (
  language?: string,
  callback?: Parameters<typeof i18n.changeLanguage>[1],
) => {
  if (typeof language === "string") {
    await ensureLanguageResources(language);
  }
  return originalChangeLanguage(language, callback);
}) as typeof i18n.changeLanguage;

export default i18n;
