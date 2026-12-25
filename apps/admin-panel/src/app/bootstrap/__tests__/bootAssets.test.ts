import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PageLoader } from "@code-proxy/ui";
import { LOADER_TEXT } from "@code-proxy/ui/feedback/loader/loaderText";
import {
  bootLanguageScript,
  inlineLoader,
  unblockStylesheets,
} from "../../../../../../tooling/vite-plugins/bootAssets";
import { appStylesReady } from "../stylesReady";

const LOCALES = { "zh-CN": "/manage/assets/zh.js", en: "/manage/assets/en.js", ru: "/manage/assets/ru.js" };

describe("首屏加载画面", () => {
  test.each(["index.html", "manage.html"])("%s 填进去的图案和应用里的整页加载组件一样", (entry) => {
    const html = inlineLoader(readFileSync(resolve(__dirname, "../../../..", entry), "utf8"));
    const doc = new DOMParser().parseFromString(html, "text/html");
    const loader = doc.getElementById("app-loader");
    render(createElement(PageLoader));
    const inApp = document.querySelector(".rl-page");

    const shapes = (el: Element | null | undefined) =>
      Array.from(el?.querySelectorAll("svg *") ?? [], (node) => node.outerHTML.replace(/>\s+</g, "><"));
    expect(shapes(loader).length).toBeGreaterThan(20);
    expect(shapes(loader)).toEqual(shapes(inApp));
    expect(loader?.className).toBe(inApp?.className);
    expect(loader?.getAttribute("role")).toBe("status");
    expect(loader?.querySelector(".rl-text")?.textContent).toBe(LOADER_TEXT["zh-CN"]);
    // 样式要在 <head> 里：放在 body 或外链都会晚于首次绘制。
    expect(doc.head.innerHTML).toContain("@keyframes rl-track");
  });

  test("占位被改掉时直接报错，不能悄悄变回空白首屏", () => {
    expect(() => inlineLoader('<head></head><div id="app-loader"></div>')).toThrow("占位");
  });
});

describe("首屏样式表不阻塞渲染", () => {
  test("入口样式表改成先按 print 加载，标签留在原位，另加一条高优先级预加载", () => {
    const html = unblockStylesheets(
      '<head><link rel="icon" href="/manage/f.svg"><link rel="stylesheet" crossorigin href="/manage/assets/index-a.css"></head>',
    );
    const head = new DOMParser().parseFromString(html, "text/html").head;
    const preload = head.querySelector('link[rel="preload"]');
    const sheet = head.querySelector('link[rel="stylesheet"]');
    expect(preload?.getAttribute("as")).toBe("style");
    // 两条的跨域模式不一致时浏览器会下两遍。
    expect(preload?.hasAttribute("crossorigin")).toBe(true);
    expect(sheet?.hasAttribute("crossorigin")).toBe(true);
    expect(preload?.getAttribute("href")).toBe("/manage/assets/index-a.css");
    expect(sheet?.getAttribute("href")).toBe("/manage/assets/index-a.css");
    expect(sheet?.getAttribute("media")).toBe("print");
    expect(sheet?.getAttribute("onload")).toBe("this.media='all'");
    expect(sheet?.getAttribute("onerror")).toBe("this.setAttribute('data-failed','')");
    expect(head.querySelector('link[rel="icon"]')).not.toBeNull();
  });
});

describe("appStylesReady", () => {
  afterEach(() => document.querySelectorAll("link[data-app-stylesheet]").forEach((el) => el.remove()));

  const addSheet = (media: string) => {
    const link = document.createElement("link");
    link.setAttribute("data-app-stylesheet", "");
    link.media = media;
    document.head.append(link);
    return link;
  };
  const settled = async (promise: Promise<void>) => {
    let done = false;
    void promise.then(() => (done = true));
    await Promise.resolve();
    await Promise.resolve();
    return done;
  };

  test("没有这个标签（开发服务器）或已经生效时直接放行", async () => {
    expect(await settled(appStylesReady())).toBe(true);
    addSheet("all");
    expect(await settled(appStylesReady())).toBe(true);
  });

  test("脚本执行之前就已经下载失败的，不再等", async () => {
    addSheet("print").setAttribute("data-failed", "");
    expect(await settled(appStylesReady())).toBe(true);
  });

  test.each(["load", "error"])("样式还在路上时一直等，%s 之后放行", async (event) => {
    const link = addSheet("print");
    const ready = appStylesReady();
    expect(await settled(ready)).toBe(false);
    link.dispatchEvent(new Event(event));
    expect(await settled(ready)).toBe(true);
  });
});

describe("首屏文字、语言包预加载和应用选的是同一种语言", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    // i18next 是 node_modules 里的单例，测试环境早就用英文初始化过；换成只记下 lng 的替身。
    vi.doMock("i18next", () => ({
      default: {
        language: "",
        use() {
          return this;
        },
        init(options: { lng: string }) {
          this.language = options.lng;
        },
        changeLanguage: () => undefined,
        addResourceBundle: () => undefined,
      },
    }));
  });
  afterEach(() => {
    localStorage.clear();
    vi.doUnmock("i18next");
    vi.restoreAllMocks();
    document.querySelectorAll('link[rel="modulepreload"], #app-loader').forEach((el) => el.remove());
  });

  test.each([
    [null, "zh-CN"],
    [null, "zh-TW"],
    [null, "en-US"],
    [null, "de-DE"],
    ['"ru"', "zh-CN"],
    ['{"state":{"language":"en"}}', "zh-CN"],
    ['{"language":"ru"}', "en-US"],
    ['"xx"', "en-US"],
    ["not json", "zh-CN"],
  ])("存储 %s、浏览器 %s", async (stored, browser) => {
    if (stored !== null) localStorage.setItem("cli-proxy-language", stored);
    vi.spyOn(navigator, "language", "get").mockReturnValue(browser);
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div id="app-loader"><span class="rl-text"></span></div>',
    );
    new Function(bootLanguageScript(LOCALES))();
    const { default: i18n } = await import("@code-proxy/i18n");
    const href = document.querySelector('link[rel="modulepreload"]')?.getAttribute("href");
    const language = i18n.language as keyof typeof LOCALES;
    expect(href).toBe(LOCALES[language]);
    expect(document.querySelector("#app-loader .rl-text")?.textContent).toBe(LOADER_TEXT[language]);
  });
});
