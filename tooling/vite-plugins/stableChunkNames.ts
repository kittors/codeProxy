import { createHash } from "node:crypto";
import path from "node:path";
import type { Plugin } from "vite";

/**
 * 发版时没改过的脚本保持原来的文件名，浏览器和 Cloudflare 里的缓存接着用。
 *
 * Rollup 把「引用谁」写成带哈希的文件名：import "./vendor-react-BwAXEdte.js"。任何一个公共分包变了，
 * 引用它的文件内容就跟着变、跟着换名，一路传到几乎所有文件——12-25 一次发版，163 个脚本里 148 个换了
 * 名字，用户只能整套重下（仪表盘约 950 KB，慢链路上要二十多秒）。
 *
 * 这里把分包之间的引用改成固定的名字（import "~p/vendor-react"），真实文件名只写在入口 HTML 的
 * 导入映射表（import map）里，由浏览器换算。这样一个文件的内容只取决于它自己的代码，再按改写后的
 * 内容重新算哈希。入口 HTML 本来就不缓存，每次发版自然拿到新表；旧页面拿着旧表，行为和以前一样。
 *
 * 动态 import 的预加载清单（__vite__mapDeps）里也有文件名，但它要的是真实地址，走
 * import.meta.resolve() 按同一张表换算。
 *
 * 浏览器要求：导入映射表与 import.meta.resolve 需要 Chrome 105 / Safari 16.4 / Firefox 108，
 * 低于样式（Tailwind v4）本来的要求。
 */

const SPECIFIER_PREFIX = "~p/";
/** 引号里的 "./x-hash.js"（分包互相引用）或 "assets/x-hash.js"（预加载清单）。 */
const REFERENCE = /(["'`])(?:\.\/|assets\/)([\w.~-]+\.(?:js|css))\1/g;
const FIRST_MODULE_TAG = /[ \t]*<(?:script[^>]*\btype="module"|link[^>]*\brel="modulepreload")/;

export interface ChunkInput {
  /** 产物文件名，如 assets/DashboardPage-Csu9Gv2u.js。 */
  fileName: string;
  /** 分包名，如 DashboardPage；不同分包可能重名（好几个 index）。 */
  name: string;
  /** 重名时用来区分的稳定标识：分包里某个源文件相对仓库的路径，不随内容或机器变化。 */
  key: string;
  code: string;
}

export interface StableChunks {
  /** 原文件名 → 新文件名与改写后的代码。 */
  chunks: Map<string, { fileName: string; code: string }>;
  /** 导入映射表的 imports：固定名字 → 相对 base 的文件名。 */
  imports: Record<string, string>;
}

const shortHash = (text: string, length: number): string =>
  createHash("sha256").update(text).digest("hex").slice(0, length);

/** `styles` 是分包样式的文件名：它们也出现在预加载清单里，改了样式同样不该让引用它的脚本换名。 */
export function stabilizeChunks(
  chunks: readonly ChunkInput[],
  styles: readonly string[] = [],
): StableChunks {
  const nameCount = new Map<string, number>();
  for (const { name } of chunks) nameCount.set(name, (nameCount.get(name) ?? 0) + 1);

  const specifiers = new Map<string, string>();
  const claim = (fileName: string, specifier: string) => {
    if ([...specifiers.values()].includes(specifier)) {
      throw new Error(`分包的固定名字重复：${specifier}（${fileName}）`);
    }
    specifiers.set(path.posix.basename(fileName), specifier);
  };
  for (const { fileName, name, key } of chunks) {
    const unique = nameCount.get(name) === 1 ? name : `${name}~${shortHash(key, 6)}`;
    claim(fileName, `${SPECIFIER_PREFIX}${unique}`);
  }
  const styleStem = (fileName: string) =>
    path.posix.basename(fileName).replace(/-[\w-]{8}\.css$/, ".css");
  for (const fileName of styles) {
    // 重名的样式没有别的标识可用，把它自己的哈希带进名字：只是少一点缓存收益。不能留着真实文件名，
    // import.meta.resolve() 不认表里没有的 "assets/…"，会当场抛错，引用它的页面整个打不开。
    const stem = styleStem(fileName);
    const shared = styles.filter((other) => styleStem(other) === stem).length > 1;
    const hash = path.posix.basename(fileName, ".css").slice(-8);
    claim(fileName, `${SPECIFIER_PREFIX}${shared ? stem.replace(/\.css$/, `~${hash}.css`) : stem}`);
  }

  const used = new Set<string>();
  const result: StableChunks = { chunks: new Map(), imports: {} };
  for (const { fileName, name, code } of chunks) {
    const nextCode = code.replace(REFERENCE, (match, quote: string, file: string) => {
      const specifier = specifiers.get(file);
      if (!specifier) return match;
      used.add(file);
      return `${quote}${specifier}${quote}`;
    });
    // 漏改一处就会去请求一个已经不存在的文件名，页面直接打不开：宁可让构建失败。
    for (const file of specifiers.keys()) {
      if (nextCode.includes(file)) throw new Error(`${fileName} 里还有没换掉的引用：${file}`);
    }
    if (/import\.meta\.resolve\(["'`]assets\//.test(nextCode)) {
      throw new Error(`${fileName} 的预加载清单里有映射表换算不了的文件名`);
    }
    const nextName = `${path.posix.dirname(fileName)}/${name}-${shortHash(nextCode, 10)}.js`;
    result.chunks.set(fileName, { fileName: nextName, code: nextCode });
  }

  const finalNames = [...result.chunks.values()].map((chunk) => chunk.fileName);
  if (new Set(finalNames).size !== finalNames.length) throw new Error("改名后有两个分包同名");

  for (const fileName of [...chunks.map((chunk) => chunk.fileName), ...styles].sort()) {
    const file = path.posix.basename(fileName);
    const specifier = specifiers.get(file);
    if (specifier && used.has(file)) {
      result.imports[specifier] = result.chunks.get(fileName)?.fileName ?? fileName;
    }
  }
  return result;
}

/** 入口 HTML：换上新文件名，并把映射表放到第一个模块脚本之前——晚于它，浏览器就不认这张表。 */
export function rewriteEntryHtml(
  html: string,
  { chunks, imports }: StableChunks,
  base: string,
): string {
  let next = html;
  for (const [from, { fileName }] of chunks) next = next.replaceAll(from, fileName);
  const map = Object.fromEntries(
    Object.entries(imports).map(([specifier, fileName]) => [specifier, `${base}${fileName}`]),
  );
  const json = JSON.stringify({ imports: map }).replace(/</g, "\\u003c");
  const at = FIRST_MODULE_TAG.exec(next)?.index;
  if (at === undefined) throw new Error("入口 HTML 里找不到模块脚本，没有地方放导入映射表");
  return `${next.slice(0, at)}    <script type="importmap">${json}</script>\n${next.slice(at)}`;
}

export function stableChunkNamesPlugin(repoRoot: string): Plugin {
  let base = "/";
  const relativeId = (id: string) =>
    path.relative(repoRoot, id.replace(/^\0/, "").replace(/\?.*$/, "")).split(path.sep).join("/");
  return {
    name: "code-proxy-stable-chunk-names",
    apply: "build",
    enforce: "post",
    config: () => ({
      build: {
        rollupOptions: {
          output: {
            // 默认会把分包的导出名缩成按顺序分配的单字母，别处多一个导出就整体错位：React 分包一行没改
            // 也会换名，引用它的页面跟着换。保留原名，体积多约 1%，换名的文件少近一半。
            minifyInternalExports: false,
          },
        },
      },
      experimental: {
        // 只管预加载清单里的脚本和样式；图片、字体、HTML 里的地址照默认规则来。
        renderBuiltUrl(filename, { hostType, type }) {
          if (hostType !== "js" || type !== "asset" || !/\.(?:js|css)$/.test(filename))
            return undefined;
          return { runtime: `import.meta.resolve(${JSON.stringify(filename)})` };
        },
      },
    }),
    configResolved(config) {
      base = config.base;
      if (config.build.sourcemap)
        throw new Error("改写分包引用后源码映射会对不上，请先关掉 sourcemap");
    },
    generateBundle: {
      // 排在 Vite 写入预加载清单、生成入口 HTML 之后。
      order: "post",
      handler(_options, bundle) {
        const files = Object.values(bundle);
        const outputChunks = files.filter((file) => file.type === "chunk");
        const stable = stabilizeChunks(
          outputChunks.map((chunk) => ({
            fileName: chunk.fileName,
            name: chunk.name,
            key: relativeId(chunk.facadeModuleId ?? [...chunk.moduleIds].sort()[0] ?? chunk.name),
            code: chunk.code,
          })),
          files.filter((file) => file.fileName.endsWith(".css")).map((file) => file.fileName),
        );
        for (const file of files) {
          if (file.type === "asset" && file.fileName.endsWith(".html")) {
            file.source = rewriteEntryHtml(String(file.source), stable, base);
          }
        }
        const renamed = (fileName: string) => stable.chunks.get(fileName)?.fileName ?? fileName;
        for (const chunk of outputChunks) {
          const next = stable.chunks.get(chunk.fileName);
          if (!next) continue;
          delete bundle[chunk.fileName];
          chunk.fileName = next.fileName;
          chunk.code = next.code;
          chunk.imports = chunk.imports.map(renamed);
          chunk.dynamicImports = chunk.dynamicImports.map(renamed);
          bundle[next.fileName] = chunk;
        }
      },
    },
  };
}
