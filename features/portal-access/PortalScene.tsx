import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { PortalAppearance } from "@code-proxy/api-client";
import { LogoMark, VendorIcon } from "@code-proxy/assets";
import type { KnownPortalFeature } from "./model";
import "./portal-scene.css";
import "./portal-scene-keys.css";
import "./portal-scene-look.css";

/** 画面里的一块：用户看得到、看不到，或者这个后端根本没有这一项。 */
export type SceneState = "on" | "off" | "none";

const VENDORS = [
  { id: "openai", name: "OpenAI", left: 58 },
  { id: "claude", name: "Claude", left: 82 },
  { id: "gemini", name: "Gemini", left: 63 },
] as const;

/** 24 小时的柱子、14 天的用量、三周的格子：只为了看着像，不是真数据。 */
const TICKS = [5, 6, 6, 7, 8, 9, 9, 10, 9, 8, 8, 7, 7, 6, 6, 5];
const DAYS = [3, 5, 8, 6, 9, 12, 7, 4, 6, 10, 13, 8, 5, 3];
const RETURNS = new Set([2, 6, 11]);
const REFILLS = new Set([4, 12, 18]);

const SPENT = [
  { name: "claude", share: 92, cost: "$1.42" },
  { name: "openai", share: 58, cost: "$0.71" },
  { name: "gemini", share: 26, cost: "$0.23" },
] as const;

const KEYS = [
  { name: "MacBook", spent: "$4.31", used: 42 },
  { name: "Server", spent: "$2.11", used: 64 },
  { name: "Codex", spent: "$0.86", used: 18 },
] as const;

const PAGE_OF: Partial<Record<KnownPortalFeature, ScenePage>> = {
  "today-usage": "usage",
  "requests-left": "usage",
  balance: "usage",
  "request-costs": "usage",
  "service-status": "usage",
  "account-pools": "usage",
  "reset-periods": "usage",
  "quota-resets": "usage",
  "manage-keys": "keys",
  "key-limits": "keys",
  "key-templates": "keys",
};

export type ScenePage = "usage" | "keys";

/** 这一项在画面的哪一页；只在菜单里多一页的，不用换页。 */
export const scenePageOf = (id: KnownPortalFeature): ScenePage | undefined => PAGE_OF[id];

/**
 * 「用户看到的门户」：一小幅画，开关拨到哪，画面里对应的那块就当场出现或变成虚线空位。
 *
 * 门户设置、额度模板和某个用户的「门户功能」共用同一幅，三处说的是同一件事。它只是画：按 em 排版，
 * 放大缩小都跟着容器走，窄到字看不清时，字自己变成灰条。读屏听到的是一句「能用什么、看不到什么」。
 */
export function PortalScene({
  stateOf,
  page = "usage",
  lit,
  notice,
  noticeDraft = false,
  forKey = false,
  look,
}: {
  stateOf: (id: KnownPortalFeature) => SceneState;
  page?: ScenePage;
  /** 正在看的那一项，在画面里描一圈。 */
  lit?: KnownPortalFeature | null;
  /** 顶部的公告；不传就不画公告这一条，空字符串是「现在没有公告」。 */
  notice?: string;
  /** 公告还没发布。 */
  noticeDraft?: boolean;
  /** 画的是拿一把 Key 打开的查询页：没有「我的 Key」那一页。 */
  forKey?: boolean;
  /** 管理员定的外观；不传就按默认的样子画，也不留出屏幕两边的空。 */
  look?: PortalAppearance;
}) {
  const { t } = useTranslation();
  const water = useId();
  const name = (id: KnownPortalFeature) => t(`portal_features.name.${id}`);

  const slot = (
    id: KnownPortalFeature,
    className: string,
    children: ReactNode,
    ghost: ReactNode = name(id),
  ) => {
    const state = stateOf(id);
    if (state === "none") return null;
    return (
      <div
        className={`ps-slot ${className}`}
        data-scene={id}
        data-on={state === "on" || undefined}
        data-lit={lit === id || undefined}
      >
        <div className="ps-real">{children}</div>
        <div className="ps-ghost">
          <span className="ps-w">{ghost}</span>
        </div>
      </div>
    );
  };

  const tab = (label: string, active = false, extra = false) => (
    <span className="ps-tab" data-active={active || undefined} data-extra={extra || undefined}>
      <span className="ps-w">{label}</span>
    </span>
  );
  const pageTab = (id: KnownPortalFeature, label: string) =>
    slot(id, "ps-page", <span className="ps-w">{label}</span>, label);

  const figure = (id: "today-usage" | "requests-left" | "balance", value: ReactNode) =>
    slot(
      id,
      "ps-figure",
      <>
        <small className="ps-w">{t(`portal_desk.figures.${id}`)}</small>
        <b>{value}</b>
      </>,
      "",
    );
  const offered = (...ids: KnownPortalFeature[]) => ids.some((id) => stateOf(id) !== "none");
  // 旧后端没有「还有多少钱」这一项，水箱里的数一直在。
  const left = <b>$13.80</b>;

  const known = (
    [
      "today-usage",
      "requests-left",
      "balance",
      "request-costs",
      "service-status",
      "account-pools",
      "reset-periods",
      "quota-resets",
      "manage-keys",
      "key-limits",
      "key-templates",
      "models",
      "setup-guide",
      "billing",
      "sensitive-words",
      "privacy-masking",
    ] as const
  ).filter((id) => stateOf(id) !== "none");
  const names = (state: SceneState) =>
    known
      .filter((id) => stateOf(id) === state)
      .map(name)
      .join(t("portal_features.separator"));

  const spendBar = (used: number) => (
    <span className="ps-limit">
      <span className="ps-quota">
        <i style={{ width: `${used}%` }} />
      </span>
      {slot("key-limits", "ps-set", <span className="ps-w">{t("portal_features.scene_set_limit")}</span>, "")}
    </span>
  );
  const keyTools = slot(
    "manage-keys",
    "ps-tools",
    <>
      <i />
      <i />
      <i />
    </>,
    "",
  );

  return (
    <div
      className="ps"
      data-look={look ? "" : undefined}
      data-density={look?.density}
      data-text={look?.text_size}
      data-width={look?.width}
      role="img"
      aria-label={t("portal_features.scene_label", {
        on: names("on") || t("portal_features.nothing"),
        off: names("off") || t("portal_features.nothing"),
      })}
    >
      <div className="ps-in" aria-hidden="true">
        <div className="ps-top">
          <LogoMark className="ps-logo" />
          <div className="ps-nav">
            {tab(t("portal_desk.nav.usage"), page === "usage")}
            {tab(t("portal_desk.nav.requests_short"), false, true)}
            {forKey ? null : tab(t("portal_desk.nav.keys_short"), page === "keys")}
            {stateOf("models") === "none"
              ? tab(t("portal_desk.nav.models_short"), false, true)
              : pageTab("models", t("portal_desk.nav.models_short"))}
            {pageTab("setup-guide", t("portal_desk.nav.guide_short"))}
            {pageTab("billing", t("portal_desk.nav.billing"))}
            {pageTab("sensitive-words", t("portal_desk.nav.words_short"))}
            {pageTab("privacy-masking", t("portal_desk.nav.privacy_short"))}
          </div>
          <i className="ps-me" />
        </div>

        {notice === undefined ? null : (
          <div className="ps-slot ps-letter" data-on={notice !== "" || undefined}>
            <div className="ps-real" data-draft={noticeDraft || undefined}>
              <svg viewBox="0 0 24 20" className="ps-envelope">
                <rect x="1.5" y="1.5" width="21" height="17" rx="4" />
                <path d="m3 5 9 6.5L21 5" />
              </svg>
              <span className="ps-w">{notice}</span>
            </div>
            <div className="ps-ghost">
              <span className="ps-w">{t("portal_settings.notice.title")}</span>
            </div>
          </div>
        )}

        <div className="ps-pages">
          <div className="ps-usage" data-show={page === "usage" || undefined}>
            <div className="ps-hero">
              <div className="ps-tank">
                {offered("balance") ? slot("balance", "ps-left", left, "") : left}
                <svg viewBox="0 0 280 170" preserveAspectRatio="none" className="ps-water">
                  <defs>
                    <linearGradient id={water} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" className="ps-water-top" />
                      <stop offset="1" className="ps-water-end" />
                    </linearGradient>
                  </defs>
                  <path className="ps-wave" d="M0 84c50-16 92 10 140 2s92-20 140-6v90H0Z" />
                  <path fill={`url(#${water})`} d="M0 92c48-12 96 14 146 4s90-18 134-4v78H0Z" />
                </svg>
                <span className="ps-lines">
                  <i />
                  <i />
                </span>
                <svg viewBox="108 30 104 80" className="ps-bot">
                  <path
                    className="ps-bot-body"
                    d="M144.5 58.8c10.5-.9 21-.9 31.5.1 7.2.6 11.3 4.7 11.8 11.9.5 7.9.5 15.8 0 23.7-.5 7.2-4.6 11.3-11.8 11.9-10.6.8-21.3.8-31.9 0-7.2-.6-11.3-4.7-11.8-11.9-.5-7.9-.5-15.8 0-23.7.5-7.3 4.9-11.5 12.2-12Z"
                  />
                  <path d="M160 58c-.3-3.8-.2-7.4.2-11M146.5 82c1.6-5 7-5 8.6 0M165 82c1.6-5 7-5 8.6 0M156.5 89c2 2.4 5 2.4 7 0M132 88c-5.5 5.5-10 4.5-13-2.5M188 88c5.5 5.5 10 4.5 13-2.5" />
                  <circle cx="160.2" cy="42.5" r="3" />
                </svg>
              </div>
              {slot(
                "service-status",
                "ps-service",
                <>
                  <p>
                    <i className="ps-lamp" />
                    <strong className="ps-w">{name("service-status")}</strong>
                  </p>
                  <ul>
                    {VENDORS.map((vendor) => (
                      <li key={vendor.id}>
                        <span className="ps-mark">
                          <VendorIcon modelId={vendor.id} size={16} />
                        </span>
                        <span className="ps-vendor ps-w">{vendor.name}</span>
                        {slot(
                          "account-pools",
                          "ps-pool",
                          <>
                            <i style={{ width: `${vendor.left}%` }} />
                            <span>{vendor.left}%</span>
                          </>,
                          "",
                        )}
                        <span className="ps-ticks">
                          {TICKS.map((height, index) => (
                            <i key={index} style={{ height: `${height / 10}em` }} />
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>,
              )}
            </div>
            {offered("today-usage", "requests-left", "balance") ? (
              <div className="ps-figures">
                {figure("today-usage", "$2.36")}
                {figure("requests-left", "864")}
                {figure("balance", "$13.80")}
              </div>
            ) : null}
            {slot(
              "quota-resets",
              "ps-resets",
              <>
                <i className="ps-well" />
                <strong className="ps-w">{name("quota-resets")}</strong>
                <span className="ps-cells">
                  {Array.from({ length: 21 }, (_, day) => (
                    <i key={day} data-hit={REFILLS.has(day) || undefined} />
                  ))}
                </span>
              </>,
            )}
            {slot(
              "reset-periods",
              "ps-periods",
              <>
                <strong className="ps-w">{name("reset-periods")}</strong>
                <span className="ps-days">
                  {DAYS.map((used, day) => (
                    <span key={day} data-back={RETURNS.has(day) || undefined}>
                      <i style={{ height: `${used * 0.3}em` }} />
                      <i style={{ height: `${used * 0.1}em` }} />
                    </span>
                  ))}
                </span>
              </>,
            )}
            {offered("request-costs") ? (
              <div className="ps-spend">
                <strong className="ps-w">{t("portal_desk.spend_title")}</strong>
                <span className="ps-bars">
                  {SPENT.map((item) => (
                    <i key={item.name} style={{ width: `${item.share}%` }} />
                  ))}
                </span>
                {slot(
                  "request-costs",
                  "ps-costs",
                  SPENT.map((item) => <span key={item.name}>{item.cost}</span>),
                  "",
                )}
              </div>
            ) : null}
          </div>

          <div className="ps-keys" data-show={page === "keys" || undefined}>
            <header>
              <strong className="ps-w">{t("portal_desk.nav.keys")}</strong>
              {slot(
                "manage-keys",
                "ps-new",
                <span className="ps-w">{t("portal_features.scene_new_key")}</span>,
                t("portal_features.scene_new_key"),
              )}
            </header>
            {look?.keys_view === "table" ? (
              <div className="ps-table" data-scene-view="table">
                {KEYS.map((key, index) => (
                  <div key={key.name} className="ps-row" data-hue={index}>
                    <i />
                    <span>
                      <b className="ps-w">{key.name}</b>
                      <small className="ps-w">sk-9fK2••••a81f</small>
                    </span>
                    <em>{key.spent}</em>
                    {spendBar(key.used)}
                    {keyTools}
                  </div>
                ))}
              </div>
            ) : (
              <div className="ps-tags" data-scene-view="cards">
                {KEYS.map((key, index) => (
                  <div key={key.name} className="ps-key" data-hue={index}>
                    <i />
                    <span>
                      <b className="ps-w">{key.name}</b>
                      <small className="ps-w">sk-9fK2••••a81f</small>
                      <em>{key.spent}</em>
                      {spendBar(key.used)}
                    </span>
                    {keyTools}
                  </div>
                ))}
                {slot(
                  "manage-keys",
                  "ps-more",
                  <>
                    <i>+</i>
                    <span className="ps-w">{t("portal_features.scene_new_key")}</span>
                  </>,
                  "",
                )}
              </div>
            )}
            {slot(
              "key-templates",
              "ps-tpls",
              <>
                <strong className="ps-w">{name("key-templates")}</strong>
                {([0, 1] as const).map((index) => (
                  <span key={index} data-hue={index}>
                    <i />
                    <i />
                    <em>${[10, 30][index]}</em>
                  </span>
                ))}
              </>,
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
