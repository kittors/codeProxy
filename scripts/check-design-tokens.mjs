import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { exit } from "node:process";

const root = resolve(import.meta.dirname, "..");
const SCANNED_DIRS = ["apps", "pages", "features", "packages"];
const ALLOWED_FONT_SIZES = new Set([10, 12, 14, 16, 18, 20, 24, 30, 36, 48, 60]);
const ALLOWED_RADII = new Set([0, 2, 4, 6, 8, 12, 16, 24, 32, 9999]);

/**
 * 加载动画只有 packages/ui/src/feedback/loader 一套：整页 PageLoader、区块 SectionLoader、
 * 行内与按钮 BusyIcon。能转的只有「刷新 / 重试」按钮自己的图标，表示这个按钮正在生效。
 */
const SPINNABLE_ICONS = new Set(["RefreshCw", "RefreshCcw", "RotateCw", "RotateCcw"]);

const violations = [];

function report(filePath, content, index, message) {
  const line = content.slice(0, index).split("\n").length;
  violations.push(`${relative(root, filePath)}:${line} ${message}`);
}

function checkFile(filePath) {
  const content = readFileSync(filePath, "utf8");

  for (const match of content.matchAll(/text-\[(\d*\.?\d+)(px|rem)\]/g)) {
    report(
      filePath,
      content,
      match.index,
      `使用了任意字号 ${match[0]}，请改用 text-2xs 至 text-6xl`,
    );
  }

  for (const match of content.matchAll(/rounded(?:-[trblxy]{1,2})?-\[(\d*\.?\d+)(px|rem)\]/g)) {
    report(
      filePath,
      content,
      match.index,
      `使用了任意圆角 ${match[0]}，请改用 rounded-xs 至 rounded-4xl/full`,
    );
  }

  for (const match of content.matchAll(/fontSize\s*:\s*["']?(\d*\.?\d+)(?:px)?["']?/g)) {
    const value = Number(match[1]);
    if (!ALLOWED_FONT_SIZES.has(value)) {
      report(filePath, content, match.index, `fontSize ${value}px 不在全局字号规范内`);
    }
  }

  for (const match of content.matchAll(/borderRadius\s*:\s*(\d*\.?\d+)/g)) {
    const value = Number(match[1]);
    if (!ALLOWED_RADII.has(value)) {
      report(filePath, content, match.index, `borderRadius ${value}px 不在全局圆角规范内`);
    }
  }
}

function checkLoaders(filePath) {
  if (filePath.includes("__tests__")) return;
  const content = readFileSync(filePath, "utf8");
  const hint = "请改用 @code-proxy/ui 的 BusyIcon / SectionLoader / PageLoader";

  for (const match of content.matchAll(/<(\w+)\b([^<>]*?)\banimate-spin\b/g)) {
    const isRefreshIcon =
      SPINNABLE_ICONS.has(match[1]) ||
      (match[1] === "Icon" && match[2].includes('name="refresh-cw"'));
    if (!isRefreshIcon) report(filePath, content, match.index, `<${match[1]}> 自己转圈，${hint}`);
  }
  for (const match of content.matchAll(/<(Loader|Loader2|LoaderCircle|Spinner)\b/g)) {
    report(filePath, content, match.index, `使用了 <${match[1]}>，${hint}`);
  }
}

/**
 * 页面里不用系统图标：emoji 和 ✓ ✕ ★ ▶ 这类字形由系统字体来画，每台机器都不一样。
 * 图标一律用 @code-proxy/ui/icons。⌘ 这类按键名不算图标；注释和测试不查。
 */
const SYSTEM_GLYPHS = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\u25A0-\u25FF\uFE0F]/u;

function checkSystemGlyphs(filePath) {
  if (filePath.includes("__tests__")) return;
  const content = readFileSync(filePath, "utf8");
  let start = 0;
  for (const line of content.split("\n")) {
    const glyph = /^\s*(\/\/|\/?\*|\{\/\*)/.test(line) ? null : SYSTEM_GLYPHS.exec(line);
    if (glyph) {
      report(filePath, content, start, `用了系统图标 ${glyph[0]}，请改用 @code-proxy/ui/icons 的图标`);
    }
    start += line.length + 1;
  }
}

function walk(dirPath) {
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) {
      continue;
    }
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      checkFile(fullPath);
      checkLoaders(fullPath);
      checkSystemGlyphs(fullPath);
    } else if (/\.(css|json)$/.test(entry.name)) {
      checkSystemGlyphs(fullPath);
    }
  }
}

for (const dir of SCANNED_DIRS) {
  const path = join(root, dir);
  if (existsSync(path)) walk(path);
}

if (violations.length > 0) {
  console.error(`\n❌ Found ${violations.length} design token violation(s):\n`);
  for (const violation of violations) console.error(`  ${violation}`);
  console.error();
  exit(1);
}

console.log("\n✅ Typography, radius, loading indicators and icons are consistent.\n");
