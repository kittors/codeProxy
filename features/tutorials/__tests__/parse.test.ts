import { describe, expect, test } from "vitest";
import { BUILTIN_TUTORIALS, builtinImage, loadBuiltinTutorial } from "../builtin";
import { fillTutorial, magpieImportLink, maskKey, type TutorialValues } from "../model/fill";
import { languageOf, type Language } from "../model/language";
import { parseTutorial, type TutorialBlock } from "../model/parse";

const LANGUAGES: Language[] = ["zh-CN", "en", "ru"];

const flat = (blocks: readonly TutorialBlock[]): TutorialBlock[] =>
  blocks.flatMap((block) => (block.type === "tabs" ? [block, ...block.tabs.flatMap((tab) => flat(tab.blocks))] : [block]));

/** 只看搭法，不看写了什么：几步、每步几块、各是哪种、命令和链接是不是同一条。 */
const shape = (blocks: readonly TutorialBlock[]): unknown[] =>
  blocks.map((block) => {
    if (block.type === "tabs") return block.tabs.map((tab) => shape(tab.blocks));
    if (block.type === "image") return block.src;
    if (block.type === "links") return block.items.map((item) => item.href);
    if (block.type === "code") return [block.lang, block.code.split("\n").length];
    return block.type;
  });

describe("parseTutorial", () => {
  test("splits the text into steps at second-level headings and keeps what comes before them", () => {
    const steps = parseTutorial("Hello\n\n## One\ntext\n\n### Smaller\nmore\n\n## Two\n\n");
    expect(steps.map((step) => step.title)).toEqual(["", "One", "Two"]);
    expect(steps[1].blocks).toEqual([{ type: "text", text: "text\n\n### Smaller\nmore" }]);
  });

  test("a heading or a group inside a code block is code", () => {
    const [step] = parseTutorial("## One\n```bash Setup\n## not a step\n::: tabs\n```\nafter");
    expect(step.blocks).toEqual([
      { type: "code", lang: "bash", title: "Setup", code: "## not a step\n::: tabs" },
      { type: "text", text: "after" },
    ]);
  });

  test("a group of links can sit inside a tab", () => {
    const [step] = parseTutorial(
      "## One\n::: tabs\n== macOS\n::: links\n- [Get it](https://a.test/x.dmg) DMG\n:::\nthen\n== Windows\nother\n:::\nend",
    );
    expect(step.blocks).toEqual([
      {
        type: "tabs",
        tabs: [
          {
            label: "macOS",
            blocks: [
              { type: "links", items: [{ label: "Get it", href: "https://a.test/x.dmg", note: "DMG" }] },
              { type: "text", text: "then" },
            ],
          },
          { label: "Windows", blocks: [{ type: "text", text: "other" }] },
        ],
      },
      { type: "text", text: "end" },
    ]);
  });

  test("something left open runs to the end instead of losing what follows", () => {
    expect(parseTutorial("## One\n```\ncode")[0].blocks).toEqual([{ type: "code", lang: "", title: "", code: "code" }]);
    expect(parseTutorial("## One\n::: tabs\n== A\ntext")[0].blocks).toMatchObject([{ type: "tabs", tabs: [{ label: "A" }] }]);
  });

  test("a picture on its own line and the import button are blocks of their own", () => {
    expect(parseTutorial("a\n![Cap](image:1)\nb ![in](x) c\n{{import:magpie}}")[0].blocks).toEqual([
      { type: "text", text: "a" },
      { type: "image", src: "image:1", alt: "Cap" },
      { type: "text", text: "b ![in](x) c" },
      { type: "import", app: "magpie" },
    ]);
  });
});

describe("the tutorials that come with the panel", () => {
  test.each(BUILTIN_TUTORIALS)("%s says the same thing in every language", async (id) => {
    const texts = await Promise.all(LANGUAGES.map((language) => loadBuiltinTutorial(id, language)));
    const [first, ...others] = texts.map(({ body }) => parseTutorial(body).map((step) => shape(step.blocks)));
    for (const other of others) expect(other).toEqual(first);
    expect(new Set(texts.map((text) => text.title)).size).toBe(LANGUAGES.length);
    for (const text of texts) expect(text.summary.length).toBeGreaterThan(20);
  });

  test.each(BUILTIN_TUTORIALS)("%s has every picture it shows and leaves no markup behind", async (id) => {
    for (const language of LANGUAGES) {
      const { body } = await loadBuiltinTutorial(id, language);
      const blocks = parseTutorial(body).flatMap((step) => flat(step.blocks));
      const pictures = blocks.flatMap((block) => (block.type === "image" ? [block.src] : []));
      expect(pictures.length).toBeGreaterThan(1);
      for (const src of pictures) expect(builtinImage(src, language), `${language} ${src}`).toBeTruthy();
      for (const block of blocks) if (block.type === "text") expect(block.text).not.toMatch(/^(:::|== )/m);
    }
  });
});

describe("what is filled in for the reader", () => {
  const values: TutorialValues = {
    baseUrl: "https://relay.example.com/v1",
    siteUrl: "https://relay.example.com",
    siteName: "relay.example.com",
    key: "sk-abcdefghijklmnop1234",
    model: "gpt-6-astra",
  };

  test("the screen shows the two ends of the key, a copy carries all of it", () => {
    const text = 'base = "{{base_url}}" key = "{{ key }}" model = "{{model}}" {{unknown}}';
    expect(fillTutorial(text, values)).toBe(
      'base = "https://relay.example.com/v1" key = "sk-abcdefghijklmnop1234" model = "gpt-6-astra" {{unknown}}',
    );
    expect(fillTutorial("{{key}}", values, true)).toBe("sk-abcd…1234");
    expect(maskKey("your key")).toBe("your key");
  });

  test("the magpie link carries every address and an escaped key", () => {
    const link = magpieImportLink({ ...values, key: "sk-a&b=c" });
    const query = new URLSearchParams(link.slice(link.indexOf("?")));
    expect(link.startsWith("magpie://import?")).toBe(true);
    expect(Object.fromEntries(query)).toEqual({
      name: "relay.example.com",
      chat: "https://relay.example.com/v1",
      responses: "https://relay.example.com/v1",
      anthropic: "https://relay.example.com",
      key: "sk-a&b=c",
    });
  });

  test("other languages read English", () => {
    expect([languageOf("zh-TW"), languageOf("ru-RU"), languageOf("de"), languageOf(undefined)]).toEqual([
      "zh-CN",
      "ru",
      "en",
      "en",
    ]);
  });
});
