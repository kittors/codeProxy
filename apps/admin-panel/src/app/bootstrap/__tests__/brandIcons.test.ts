import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const APP_ROOT = path.resolve(__dirname, "..", "..", "..", "..");

/**
 * 图标必须放在 assets/ 下：发版压缩包只装 manage.html 和 assets/，nginx 也只把 /manage/assets/ 当
 * 静态文件，其余 /manage/ 路径找不到文件就回入口页——图标会静默变成一份 HTML。
 */
describe("brand icons in the entry pages", () => {
  test.each(["index.html", "manage.html"])("%s loads every icon from assets/", (entry) => {
    const html = readFileSync(path.join(APP_ROOT, entry), "utf8");
    const urls = [
      ...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g),
      ...html.matchAll(/<meta property="og:image" content="([^"]+)"/g),
    ].map((match) => match[1]!);

    expect(urls.length).toBeGreaterThanOrEqual(4);
    for (const url of urls) {
      const { pathname } = new URL(url, "http://panel.test");
      expect(pathname).toMatch(/^\/manage\/assets\//);
      expect(existsSync(path.join(APP_ROOT, "public", pathname.replace("/manage/", "")))).toBe(true);
    }
  });
});
