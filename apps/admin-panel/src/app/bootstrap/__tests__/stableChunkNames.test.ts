import { describe, expect, it } from "vitest";
import {
  rewriteEntryHtml,
  stabilizeChunks,
  type ChunkInput,
} from "../../../../../../tooling/vite-plugins/stableChunkNames";

const chunk = (name: string, hash: string, code: string, key = `src/${name}.ts`): ChunkInput => ({
  fileName: `assets/${name}-${hash}.js`,
  name,
  key,
  code,
});

/** Page 引用 vendor，Entry 引用两者；`release` 模拟 Rollup 每次发版给出的不同哈希。 */
const build = (release: "A" | "B", vendorCode: string) => {
  const vendor = `vendor-ui-aaaaaaa${release}.js`;
  const page = `Page-ccccccc${release}.js`;
  return stabilizeChunks(
    [
      chunk("vendor-ui", `aaaaaaa${release}`, vendorCode),
      chunk("Page", `ccccccc${release}`, `import{b}from"./${vendor}";b()`),
      chunk(
        "Entry",
        `eeeeeee${release}`,
        `const d=[import.meta.resolve("assets/${page}"),import.meta.resolve("assets/Page-sssssss${release}.css")];` +
          `import"./${vendor}";const l=()=>import("./${page}")`,
      ),
    ],
    [`assets/Page-sssssss${release}.css`, "assets/index-zzzzzzzz.css"],
  );
};
const nameOf = (result: ReturnType<typeof build>, name: string) =>
  [...result.chunks.values()].find((item) => item.fileName.startsWith(`assets/${name}-`))?.fileName;

describe("stabilizeChunks", () => {
  it("renames only the chunk whose own code changed", () => {
    const before = build("A", "export const b=1");
    const after = build("B", "export const b=2");
    expect(nameOf(after, "vendor-ui")).not.toBe(nameOf(before, "vendor-ui"));
    expect(nameOf(after, "Page")).toBe(nameOf(before, "Page"));
    expect(nameOf(after, "Entry")).toBe(nameOf(before, "Entry"));
  });

  it("points imports, dynamic imports and preload lists at fixed names the map resolves", () => {
    const result = build("A", "export const b=1");
    const entry = result.chunks.get("assets/Entry-eeeeeeeA.js");
    expect(entry?.code).toBe(
      'const d=[import.meta.resolve("~p/Page"),import.meta.resolve("~p/Page.css")];' +
        'import"~p/vendor-ui";const l=()=>import("~p/Page")',
    );
    expect(result.imports).toEqual({
      "~p/Page": nameOf(result, "Page"),
      "~p/Page.css": "assets/Page-sssssssA.css",
      "~p/vendor-ui": nameOf(result, "vendor-ui"),
    });
  });

  it("tells chunks with the same name apart by their source path, not by order", () => {
    const first = chunk("index", "11111111", "export const a=1", "packages/ui/src/index.ts");
    const second = chunk("index", "22222222", "export const b=1", "features/logs/index.ts");
    const user = chunk(
      "Page",
      "33333333",
      'import"./index-11111111.js";import"./index-22222222.js"',
    );
    const one = stabilizeChunks([first, second, user]);
    const two = stabilizeChunks([user, second, first]);
    expect(Object.keys(one.imports)).toHaveLength(2);
    expect(two.imports).toEqual(one.imports);
  });

  it("gives styles with the same name their own fixed names", () => {
    const page = {
      fileName: "assets/Page-pppppppp.js",
      name: "Page",
      key: "pages/Page.tsx",
      code:
        'const d=[import.meta.resolve("assets/index-aaaaaaaa.css"),' +
        'import.meta.resolve("assets/index-bbbbbbbb.css")];',
    };
    const styles = ["assets/index-aaaaaaaa.css", "assets/index-bbbbbbbb.css"];
    const { chunks, imports } = stabilizeChunks([page], styles);
    expect(chunks.get(page.fileName)?.code).toBe(
      'const d=[import.meta.resolve("~p/index~aaaaaaaa.css"),' +
        'import.meta.resolve("~p/index~bbbbbbbb.css")];',
    );
    expect(imports).toEqual({
      "~p/index~aaaaaaaa.css": styles[0],
      "~p/index~bbbbbbbb.css": styles[1],
    });
    // 样式不在清单里：浏览器换算不了，宁可构建失败。
    expect(() => stabilizeChunks([page], [])).toThrow("映射表换算不了");
  });

  it("fails the build when a reference would be left pointing at an old file name", () => {
    expect(() =>
      stabilizeChunks([
        chunk("a", "11111111", "export const a=1"),
        chunk("b", "22222222", "import('./a-11111111.js?raw')"),
      ]),
    ).toThrow(/没换掉的引用/);
  });
});

describe("rewriteEntryHtml", () => {
  it("puts the map before the first module script and updates every file name", () => {
    const stable = build("A", "export const b=1");
    const html = rewriteEntryHtml(
      '<head>\n    <script>var l="/manage/assets/Page-cccccccA.js"</script>\n' +
        '    <script type="module" crossorigin src="/manage/assets/Entry-eeeeeeeA.js"></script>\n' +
        '    <link rel="modulepreload" crossorigin href="/manage/assets/vendor-ui-aaaaaaaA.js">\n</head>',
      stable,
      "/manage/",
    );
    expect(html).not.toMatch(/-(?:aaaaaaa|ccccccc|eeeeeee)A\.js/);
    expect(html.indexOf("importmap")).toBeLessThan(html.indexOf('type="module"'));
    const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)?.[1] ?? "{}");
    expect(map.imports["~p/vendor-ui"]).toBe(`/manage/${nameOf(stable, "vendor-ui")}`);
  });

  it("refuses a page without a module script", () => {
    expect(() => rewriteEntryHtml("<head></head>", build("A", ""), "/manage/")).toThrow();
  });
});
