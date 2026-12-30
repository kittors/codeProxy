import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * 门户功能从头走一遍：在门户设置里对所有人开关，在额度模板里给一部分人单独设置，再到门户用户里
 * 看某个人能用哪些、由谁决定；后端支持时还能给他单独设置。后端是内存里的假数据，几处读写的是同一份。
 *
 * 设 PORTAL_SHOTS_DIR 时顺便截图（本地看效果用，CI 不设）；PORTAL_SHOTS_THEME=dark 拍深色。
 */

const SHOTS_DIR = process.env.PORTAL_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS_DIR) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
};

test.use({ colorScheme: process.env.PORTAL_SHOTS_THEME === "dark" ? "dark" : "light" });

const REQUIRES: Record<string, string> = {
  "account-pools": "service-status",
  "reset-periods": "account-pools",
};

class FakePortal {
  defaults: Record<string, boolean> = {
    "service-status": false,
    "account-pools": true,
    "reset-periods": false,
    "quota-resets": true,
    "manage-keys": true,
    "privacy-masking": true,
    billing: true,
  };
  exceptions: Record<string, Record<string, boolean>> = { trial: { "manage-keys": false } };
  profiles = [
    { id: "vip", name: "VIP 套餐" },
    { id: "trial", name: "试用" },
  ];
  /** 后端能不能给单个用户单独设置；旧后端只说得清由谁决定。 */
  subjects = false;
  own: Record<string, boolean> = {};
  words = true;
  notice = "";
  look = { keys_view: "cards", density: "comfortable", text_size: "standard", width: "standard" };
  writes: Array<{ path: string; body: Record<string, unknown> }> = [];

  inherited(profile: string, id: string): boolean {
    return this.exceptions[profile]?.[id] ?? this.defaults[id]!;
  }

  on(profile: string, id: string): boolean {
    return this.own[id] ?? this.inherited(profile, id);
  }

  layer(profile: string, id: string) {
    return id in (this.exceptions[profile] ?? {}) ? "profile" : "tenant";
  }

  blockedBy(profile: string, id: string): string | undefined {
    for (let parent = REQUIRES[id]; parent; parent = REQUIRES[parent]) {
      if (!this.on(profile, parent)) return parent;
    }
    return undefined;
  }

  switches() {
    return Object.entries(this.defaults).map(([id, on]) => ({
      id,
      default: on,
      requires: REQUIRES[id],
    }));
  }

  access() {
    return {
      features: this.switches().map((item) => ({
        ...item,
        ready: item.id !== "billing",
        missing: item.id === "billing" ? "switch" : undefined,
        exceptions: Object.fromEntries(
          Object.entries(this.exceptions).flatMap(([profile, own]) =>
            item.id in own ? [[profile, own[item.id]]] : [],
          ),
        ),
      })),
      profiles: this.profiles.map((profile) => ({ ...profile, accounts: 1 })),
      unbound_accounts: 0,
    };
  }

  user(profile: string) {
    return {
      profile_id: profile,
      profile_name: this.profiles.find((item) => item.id === profile)?.name ?? "",
      features: [
        ...Object.keys(this.defaults).map((id) => {
          const on = this.on(profile, id);
          const parent = on ? this.blockedBy(profile, id) : undefined;
          const decider = parent ?? id;
          return {
            id,
            allowed: on && !parent,
            source: decider in this.own ? "account" : this.layer(profile, decider),
            blocked_by: parent,
            missing: id === "billing" && on ? "switch" : undefined,
            ...(this.subjects && {
              requires: REQUIRES[id],
              own: this.own[id],
              inherited: this.inherited(profile, id),
              inherited_from: this.layer(profile, id),
            }),
          };
        }),
        { id: "sensitive-words", allowed: this.words, source: "tenant" },
      ],
    };
  }
}

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

async function mockBackend(page: Page, portal: FakePortal) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "code-proxy-admin-auth",
      JSON.stringify({
        apiBase: "http://127.0.0.1:8317",
        managementKey: "test-management-key",
        rememberPassword: true,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }),
    );
    localStorage.setItem("cli-proxy-language", JSON.stringify("zh-CN"));
  });
  await page.route("**/v0/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/v0\/management/, "");
    const write = request.method() !== "GET";
    const body = (request.postData() ? JSON.parse(request.postData()!) : {}) as Record<
      string,
      unknown
    >;
    if (write) portal.writes.push({ path, body });

    if (path === "/config") {
      return json(route, {
        capabilities: {
          "service-status": true,
          "portal-access": true,
          "portal-features": true,
          "quota-resets": true,
          "portal-subjects": portal.subjects,
          "portal-appearance": true,
        },
      });
    }
    if (path === "/portal-appearance") {
      if (write) Object.assign(portal.look, body);
      return json(route, portal.look);
    }
    if (path === "/portal-access") {
      if (write) Object.assign(portal.defaults, body.default);
      return json(route, portal.access());
    }
    if (path === "/service-status") {
      if (write) portal.notice = String(body.notice);
      return json(route, {
        notice: portal.notice,
        notice_at: portal.notice ? "2026-12-29T03:00:00Z" : undefined,
        notice_max_length: 500,
        notice_edits: true,
      });
    }
    if (path === "/content-moderation/word-policies/portal") {
      if (write) portal.words = body.default_allowed === true;
      return json(route, {
        default_allowed: portal.words,
        users: [{ id: "u-1", override: false }],
      });
    }
    if (path === "/quota-resets") {
      return json(route, {
        provider: "codex",
        accounts: 12,
        reading: true,
        waves: [{ started_at: "2026-12-27T02:10:00Z", accounts: 9, total: 12 }],
        news: { checked_at: "2026-12-29T02:50:00Z" },
      });
    }
    if (path === "/api-key-permission-profiles") {
      if (write) {
        for (const item of body.items as Array<Record<string, unknown>>) {
          const own = item["portal-features"] as Record<string, boolean> | undefined;
          if (own) portal.exceptions[item.id as string] = own;
        }
        return json(route, { applied_count: 1 });
      }
      return json(route, {
        items: portal.profiles.map((profile) => ({
          ...profile,
          "portal-features": portal.exceptions[profile.id] ?? {},
        })),
        "portal-features": portal.switches(),
        capabilities: { "access-policy": true, "portal-features": true },
      });
    }
    if (path === "/end-users") {
      return json(route, {
        items: [
          {
            id: "u-1",
            username: "alice",
            display_name: "Alice 工作室",
            status: "active",
            api_key_count: 2,
            created_at: "2026-05-01T00:00:00Z",
            updated_at: "2026-05-01T00:00:00Z",
            version: 1,
            "permission-profile-id": "vip",
          },
        ],
        capabilities: {
          "access-policy": true,
          "portal-features": true,
          "portal-subjects": portal.subjects,
        },
      });
    }
    if (path === "/end-users/u-1/portal-access") {
      for (const [id, on] of Object.entries(
        (body.features ?? {}) as Record<string, boolean | null>,
      )) {
        if (on === null) delete portal.own[id];
        else portal.own[id] = on;
      }
      return json(route, portal.user("vip"));
    }
    if (path === "/update/check") return json(route, { has_update: false });
    return json(route, { items: [], files: [], data: [], total: 0 });
  });
}

test("one switch for everybody, an exception in a template, and why one user does not see it", async ({
  page,
}) => {
  if (SHOTS_DIR) await page.setViewportSize({ width: 1470, height: 1180 });
  const portal = new FakePortal();
  await mockBackend(page, portal);
  await page.goto("/#/access/portal-settings");

  const toggle = (name: string) => page.getByRole("switch", { name, exact: true });
  // 旁边那幅画：看得到的是实物，看不到的是虚线空位。
  const inScene = (id: string) => page.locator(`[data-scene="${id}"]`).first();
  // 归在它下面的几项收起来了，不再灰着摆一排。
  const folded = (id: string) => page.locator(`[inert] [data-portal-feature="${id}"]`);
  await expect(toggle("自己管理 Key")).toBeChecked();
  await expect(folded("account-pools")).toHaveCount(1);
  await expect(page.getByText(/打开后，还能选择公开：账号池还剩多少/)).toBeVisible();
  await expect(inScene("service-status")).not.toHaveAttribute("data-on");
  await shot(page, "settings");

  await toggle("服务状态").click();
  await expect(folded("account-pools")).toHaveCount(0);
  await expect(toggle("账号池还剩多少")).toBeChecked();
  await expect(inScene("service-status")).toHaveAttribute("data-on");
  await expect(inScene("account-pools")).toHaveAttribute("data-on");
  await expect(page.getByText("已生效，用户刷新页面就能看到")).toBeVisible();
  expect(portal.writes).toEqual([
    { path: "/portal-access", body: { default: { "service-status": true } } },
  ]);

  // 公告边写边出现在画面里，发布前是虚线边。
  const letter = page.locator(".ps-letter .ps-real");
  await page.getByRole("tab", { name: "公告" }).click();
  await page.getByRole("textbox", { name: "公告" }).fill("今晚 23:00 维护 10 分钟");
  await expect(letter).toHaveText("今晚 23:00 维护 10 分钟");
  await expect(letter).toHaveAttribute("data-draft");
  await page.getByRole("button", { name: "发布" }).click();
  await expect(page.getByText(/^正在显示/)).toBeVisible();
  await expect(letter).not.toHaveAttribute("data-draft");
  await shot(page, "settings-on");
  await page.getByRole("tab", { name: "功能" }).click();
  // 看哪一项，画面就翻到它所在的那一页，并描一圈。
  await page.locator('[data-portal-feature="manage-keys"]').hover();
  await expect(page.locator(".ps-keys")).toHaveAttribute("data-show");
  await expect(inScene("manage-keys")).toHaveAttribute("data-lit");
  await shot(page, "settings-keys");
  await page.getByRole("tab", { name: "公告" }).click();
  await page.getByRole("button", { name: "撤下" }).click();
  await expect(page.getByText("现在没有公告")).toBeVisible();

  await page.goto("/#/access/api-key-permissions");
  await page.getByRole("button", { name: "编辑「VIP 套餐」" }).click();
  await page.getByRole("tab", { name: /门户功能/ }).click();
  await expect(page.getByRole("radio", { name: /跟随门户设置/ })).toBeChecked();
  await expect(toggle("服务状态")).toHaveCount(0);
  await expect(inScene("service-status")).toHaveAttribute("data-on");
  await shot(page, "template-follow");
  await page.getByRole("radio", { name: /这个模板单独设置/ }).click();
  await toggle("服务状态").click();
  await expect(folded("account-pools")).toHaveCount(1);
  await expect(inScene("service-status")).not.toHaveAttribute("data-on");
  await shot(page, "template-own");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText(/门户功能 1 项单独设置/).first()).toBeVisible();
  // 没编辑的模板原样留着。
  expect(portal.exceptions).toEqual({
    trial: { "manage-keys": false },
    vip: { "service-status": false },
  });
  await shot(page, "templates");

  await page.goto("/#/access/end-users");
  await page.getByRole("button", { name: "更多操作" }).click();
  await page.getByRole("menuitem", { name: "门户设置" }).click();
  const dialog = page.getByRole("dialog", { name: /Alice 工作室.*的门户设置/ });
  const row = (id: string) => dialog.locator(`[data-portal-feature="${id}"]`);
  await expect(row("service-status")).toContainText("由额度模板「VIP 套餐」设置");
  await expect(row("account-pools")).toContainText("「服务状态」关着，所以看不到");
  await expect(row("manage-keys")).toContainText("能用");
  await expect(inScene("service-status")).not.toHaveAttribute("data-on");
  await shot(page, "user");
});

test("how the portal looks is one tab, and each choice shows in the picture at once", async ({
  page,
}) => {
  if (SHOTS_DIR) await page.setViewportSize({ width: 1470, height: 900 });
  const portal = new FakePortal();
  await mockBackend(page, portal);
  await page.goto("/#/access/portal-settings");
  await page.getByRole("tab", { name: "外观" }).click();
  await expect(page).toHaveURL(/tab=look/);
  const scene = page.locator(".ps");
  const pick = (name: string) => page.getByRole("radio", { name, exact: true });
  await expect(pick("卡片")).toBeChecked();
  await expect(scene.locator('[data-scene-view="cards"]')).toBeVisible();
  await shot(page, "look-cards");
  await pick("表格").click();
  await expect(scene.locator('[data-scene-view="table"]')).toBeVisible();
  await expect(page.getByText(/一两分钟内自己变过来/)).toBeVisible();
  await shot(page, "look-table");
  await pick("紧凑").click();
  await pick("大").click();
  await pick("加宽").click();
  await expect
    .poll(() => portal.look)
    .toEqual({ keys_view: "table", density: "compact", text_size: "large", width: "wide" });
  await shot(page, "look-all");
  // 刷新以后还在这个标签，选的都在。
  await page.reload();
  await expect(pick("表格")).toBeChecked();
  await page.getByRole("tab", { name: "地址" }).click();
  await expect(page.getByRole("button", { name: "复制「用户门户」的地址" })).toBeVisible();
  await shot(page, "addresses");
});

test("one user gets settings of their own, and can go back to following", async ({ page }) => {
  const portal = new FakePortal();
  portal.subjects = true;
  portal.exceptions.vip = { "service-status": true };
  await mockBackend(page, portal);
  await page.goto("/#/access/end-users");
  await page.getByRole("button", { name: "更多操作" }).click();
  await page.getByRole("menuitem", { name: "门户设置" }).click();
  const dialog = page.getByRole("dialog", { name: /Alice 工作室.*的门户设置/ });
  const toggle = (name: string) => dialog.getByRole("switch", { name, exact: true });
  const save = dialog.getByRole("button", { name: "保存" });

  await expect(toggle("自己管理 Key")).toBeChecked();
  await expect(toggle("服务状态")).toBeChecked();
  await expect(save).toBeDisabled();
  await toggle("自己管理 Key").click();
  await save.click();
  await expect(page.getByText("门户设置已保存，刷新页面就能看到")).toBeVisible();
  expect(portal.writes).toEqual([
    { path: "/end-users/u-1/portal-access", body: { features: { "manage-keys": false } } },
  ]);
  // 只动这个用户，所有人的和模板的都没变。
  expect(portal.defaults["manage-keys"]).toBe(true);
  expect(portal.exceptions.vip).toEqual({ "service-status": true });

  await page.getByRole("button", { name: "更多操作" }).click();
  await page.getByRole("menuitem", { name: "门户设置" }).click();
  await expect(toggle("自己管理 Key")).not.toBeChecked();
  // 拨回和上一层一样，就是不再单独设置。
  await toggle("自己管理 Key").click();
  await save.click();
  await expect
    .poll(() => portal.writes.at(-1)?.body)
    .toEqual({ features: { "manage-keys": null } });
  expect(portal.own).toEqual({});
});

test("the page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBackend(page, new FakePortal());
  await page.goto("/#/access/portal-settings");
  await expect(page.getByRole("switch", { name: "服务状态", exact: true })).toBeVisible();
  for (const [tab, name] of [
    ["功能", "phone"],
    ["外观", "phone-look"],
    ["公告", "phone-notice"],
    ["地址", "phone-address"],
  ] as const) {
    await page.getByRole("tab", { name: tab }).click();
    const overflow = await page.evaluate(() => {
      const wide = [...document.querySelectorAll("main *")].filter(
        (node) => node.getBoundingClientRect().right > 390.5,
      );
      return wide.map((node) => node.className).slice(0, 3);
    });
    expect(overflow).toEqual([]);
    await shot(page, name);
  }
});
