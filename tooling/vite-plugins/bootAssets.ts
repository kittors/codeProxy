import { readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { LOADER_RETRY_TEXT, LOADER_TEXT } from "../../packages/ui/src/feedback/loader/loaderText";

/**
 * 让首屏加载画面在样式表、脚本到达之前就画出来，并把首屏要用的语言包提前到和主脚本一起下载。
 *
 * 1. 加载画面。图案和样式只有 packages/ui/src/feedback/loader 里的一份，这里写进两个入口 HTML；
 *    样式留在页面里，应用里的 PageLoader、SectionLoader、BusyIcon 接着用。
 * 2. 样式表。Vite 把入口样式表写成 <head> 里的 <link rel="stylesheet">，浏览器在它下载并解析完
 *    之前不画任何东西——加载画面明明就在 HTML 里，慢链路上照样白屏好几秒（12-25 实测 3 秒多，
 *    Cloudflare 未命中时一分钟都没下完）。这里改成不阻塞渲染的写法：先按 media="print" 加载，
 *    到了再切成 all。标签留在原位，后加载的分包样式仍排在它后面，层叠顺序不变。
 *    应用要等它生效才挂载，见 apps/admin-panel/src/app/bootstrap/stylesReady.ts。
 * 3. 语言。加载画面的文字、语言包的提前下载都要在主脚本执行之前知道当前语言，首屏脚本按同样的
 *    规则认一遍。规则和 packages/i18n 的 getInitialLanguage 一致，由 bootAssets.test.ts 对照。
 * 4. 重试。入口脚本和它引用的分包只要有一个没下完整，浏览器就整个放弃，页面永远停在加载画面
 *    （12-25 实测：慢链路上 vendor-satin 下到一半断开）。这时应用代码一行都没跑，只能由首屏脚本
 *    来重新加载；已经下好的文件走缓存，重试只补缺的那几个。
 */

export const APP_STYLESHEET_ATTR = "data-app-stylesheet";
/** 样式表下载失败时打上。脚本可能还没执行，等它来监听就错过了 error 事件，应用会一直卡在加载画面。 */
export const APP_STYLESHEET_FAILED_ATTR = "data-failed";

/** 记着重试了几次。只在这个标签页里有效，应用启动后由 markEntryStarted 清掉。 */
export const ENTRY_RETRY_KEY = "code-proxy-entry-retry";
/** 每次重试前等多久；用完就换成手动重试，文件真的不在时不会一直刷新。 */
export const ENTRY_RETRY_DELAYS_MS = [300, 1500, 4000];
/** 隔了这么久的失败不算同一轮。慢链路上一次加载就要一两分钟，所以给得宽。 */
const ENTRY_RETRY_WINDOW_MS = 5 * 60_000;

const LOADER_DIR = path.resolve(__dirname, "../../packages/ui/src/feedback/loader");
const LOADER_SLOT = '<div id="app-loader" class="rl-page" role="status"></div>';
const STYLESHEET_TAG = /<link rel="stylesheet"([^>]*?) href="([^"]+)"([^>]*)>/g;

const readLoaderCss = () => readFileSync(path.join(LOADER_DIR, "loader.css"), "utf8");

/** 把加载画面填进入口 HTML；占位对不上就直接报错，免得首屏悄悄变回空白。 */
export function inlineLoader(html: string, css = readLoaderCss()): string {
  if (!html.includes(LOADER_SLOT) || !html.includes("</head>")) {
    throw new Error(`入口 HTML 里找不到加载画面的占位：${LOADER_SLOT}`);
  }
  const scene = readFileSync(path.join(LOADER_DIR, "scene.svg"), "utf8").replace(/>\s+</g, "><");
  const loader = `<div class="rl-stage"><span class="rl">${scene.trim()}</span><span class="rl-text">${LOADER_TEXT["zh-CN"]}</span></div>`;
  return html
    .replace(LOADER_SLOT, () => LOADER_SLOT.replace("></div>", `>${loader}</div>`))
    .replace("</head>", () => `<style>${css}</style></head>`);
}

export function unblockStylesheets(html: string): string {
  return html.replace(STYLESHEET_TAG, (_tag, before: string, href: string, after: string) => {
    const attrs = `${before}${after}`.replace(/\s*\/$/, "");
    return [
      `<link rel="preload" as="style"${attrs} href="${href}" fetchpriority="high">`,
      `<link rel="stylesheet"${attrs} href="${href}" media="print" ${APP_STYLESHEET_ATTR} onload="this.media='all'" onerror="this.setAttribute('${APP_STYLESHEET_FAILED_ATTR}','')">`,
    ].join("\n    ");
  });
}

const inlineJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** 首屏脚本：应用启动前，入口脚本或语言包下载失败就重新加载。 */
export function entryRetryScript(): string {
  return `(function(){
var delays=${inlineJson(ENTRY_RETRY_DELAYS_MS)},key=${inlineJson(ENTRY_RETRY_KEY)},text=${inlineJson(LOADER_RETRY_TEXT)},failed=false;
function fail(){
if(failed||document.querySelector("#root[data-started]"))return;
failed=true;
var n=0;
try{var s=JSON.parse(sessionStorage.getItem(key)||"null");if(s&&Date.now()-s.t<${ENTRY_RETRY_WINDOW_MS})n=s.n;sessionStorage.setItem(key,JSON.stringify({n:n+1,t:Date.now()}))}catch(e){n=delays.length}
if(n<delays.length){setTimeout(function(){location.reload()},delays[n]);return}
try{sessionStorage.removeItem(key)}catch(e){}
var old=document.querySelector("#app-loader .rl-text");
if(!old)return;
var b=document.createElement("button");
b.type="button";b.className="rl-text rl-retry";b.textContent=text[old.lang]||text.en;b.onclick=function(){location.reload()};
old.replaceWith(b);
}
var lost=/module script|dynamically imported/i;
addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"?t.type==="module":lost.test(e.message||""))fail()},true);
addEventListener("unhandledrejection",function(e){if(lost.test(String(e.reason)))fail()});
})()`;
}

/** 首屏脚本：认出当前语言，换上对应的文字，提前下载语言包。`locales`：语言代码 → 语言包脚本地址。 */
export function bootLanguageScript(locales: Record<string, string>): string {
  return `(function(){try{var t=${inlineJson(LOADER_TEXT)},m=${inlineJson(locales)},l;try{var s=JSON.parse(localStorage.getItem("cli-proxy-language")||"null");l=s&&((s.state&&s.state.language)||s.language||s)}catch(e){}if(typeof l!=="string"||!Object.prototype.hasOwnProperty.call(t,l))l=/^zh/i.test(navigator.language||"zh-CN")?"zh-CN":"en";var n=document.querySelector("#app-loader .rl-text");if(n){n.textContent=t[l];n.lang=l}if(m[l]){var k=document.createElement("link");k.rel="modulepreload";k.crossOrigin="";k.href=m[l];document.head.appendChild(k)}}catch(e){}})()`;
}

export function bootAssetsPlugin(): Plugin[] {
  let base = "/";
  return [
    {
      name: "code-proxy-boot-loader",
      transformIndexHtml: {
        order: "pre",
        // Vite 不压缩 HTML 里的 <style>，这份又是首屏必经的，先压好再写进去。
        async handler(html) {
          // 用到时再加载：vite 的运行时在 jsdom 测试环境里加载不了。
          const { transformWithEsbuild } = await import("vite");
          const css = await transformWithEsbuild(readLoaderCss(), "loader.css", { minify: true });
          return inlineLoader(html, css.code.trim());
        },
      },
    },
    {
      name: "code-proxy-boot-assets",
      configResolved(config) {
        base = config.base;
      },
      transformIndexHtml: {
        order: "post",
        handler(html, ctx) {
          const locales: Record<string, string> = {};
          for (const file of Object.values(ctx.bundle ?? {})) {
            if (file.type !== "chunk") continue;
            const locale = /\/locales\/([\w-]+)\.json$/.exec(file.facadeModuleId ?? "")?.[1];
            if (locale) locales[locale] = `${base}${file.fileName}`;
          }
          return {
            // 开发服务器的样式由脚本注入，没有要解除阻塞的样式表。
            html: ctx.bundle ? unblockStylesheets(html) : html,
            tags: [
              { tag: "script", children: entryRetryScript(), injectTo: "head" as const },
              { tag: "script", children: bootLanguageScript(locales), injectTo: "body" as const },
            ],
          };
        },
      },
    },
  ];
}
