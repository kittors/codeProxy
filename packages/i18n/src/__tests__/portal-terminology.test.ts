import { describe, expect, test } from "vitest";
import en from "../locales/en.json";
import ru from "../locales/ru.json";
import zhCN from "../locales/zh-CN.json";

describe("portal terminology", () => {
  test("uses the exact English monitor, menu, page, and portal chart labels", () => {
    expect(en.monitor.apikey_distribution).toBe("Portal User Usage Share");
    expect(en.shell.nav_end_users).toBe("Portal Users");
    expect(en.shell.nav_api_key_permissions).toBe("Quota Templates");
    expect(en.shell.page_api_key_permissions).toBe("Quota Templates");
    expect(en.end_users.title).toBe("Portal Users");
    expect(en.api_key_permissions_page.title).toBe("Quota Templates");
    expect(en.portal_desk.keys_by.cost).toBe("Keys by cost");
  });

  test("uses the exact Simplified Chinese monitor, menu, page, and portal chart labels", () => {
    expect(zhCN.monitor.apikey_distribution).toBe("门户用户使用占比");
    expect(zhCN.shell.nav_end_users).toBe("门户用户");
    expect(zhCN.shell.nav_api_key_permissions).toBe("额度模板");
    expect(zhCN.shell.page_api_key_permissions).toBe("额度模板");
    expect(zhCN.end_users.title).toBe("门户用户");
    expect(zhCN.api_key_permissions_page.title).toBe("额度模板");
    expect(zhCN.portal_desk.keys_by.cost).toBe("哪把 Key 花得多");
  });

  // «Участники панели» are the people who run the panel, so the portal pages need
  // the full «аккаунты портала» to stay distinguishable in the sidebar.
  test("uses one Russian name for the portal user menu and pages", () => {
    expect(ru.shell.nav_end_users).toBe("Аккаунты портала");
    expect(ru.end_users.title).toBe("Аккаунты портала");
    expect(ru.shell.nav_api_key_permissions).toBe("Шаблоны квот");
    expect(ru.shell.page_api_key_permissions).toBe("Шаблоны квот");
    expect(ru.api_key_permissions_page.title).toBe("Шаблоны квот");
  });
});
