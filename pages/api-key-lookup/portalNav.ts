import type { TFunction } from "i18next";
import { BookOpen, FileText, Gauge, Key, Layers, ShieldAlert, ShieldCheck, Wallet } from "@code-proxy/ui/icons";
import { TicketIcon, type DeskNavItem } from "@features/portal-desk";
import { portalTabAvailable, type PortalGrants } from "./portalGrants";
import type { ApiKeyLookupTab } from "./tabs";

/**
 * 顶栏（手机上是底栏）里有哪几页。session 说的是谁在看：登录的用户、会话还在恢复（先按登录后的样子画，
 * 权限读到了再补上）、还是只拿着一把 Key。
 */
export function portalNav(
  t: TFunction,
  session: "account" | "pending" | "key",
  grants: PortalGrants,
): DeskNavItem<ApiKeyLookupTab>[] {
  const nav: DeskNavItem<ApiKeyLookupTab>[] = [
    { id: "usage", label: t("portal_desk.nav.usage"), icon: Gauge },
    { id: "logs", label: t("portal_desk.nav.requests"), short: t("portal_desk.nav.requests_short"), icon: FileText },
    { id: "keys", label: t("portal_desk.nav.keys"), short: t("portal_desk.nav.keys_short"), icon: Key },
    { id: "models", label: t("portal_desk.nav.models"), short: t("portal_desk.nav.models_short"), icon: Layers },
    { id: "guide", label: t("portal_desk.nav.guide"), short: t("portal_desk.nav.guide_short"), icon: BookOpen },
    { id: "invites", label: t("portal_desk.nav.invites"), short: t("portal_desk.nav.invites_short"), icon: TicketIcon },
    { id: "billing", label: t("portal_desk.nav.billing_full"), short: t("portal_desk.nav.billing"), icon: Wallet },
    { id: "words", label: t("apikey_lookup.words_tab"), short: t("portal_desk.nav.words_short"), icon: ShieldAlert },
    { id: "privacy", label: t("apikey_lookup.privacy_tab"), short: t("portal_desk.nav.privacy_short"), icon: ShieldCheck },
  ];
  return nav.filter(({ id }) =>
    id === "keys" ? session !== "key" : portalTabAvailable(id, session === "account", grants),
  );
}
