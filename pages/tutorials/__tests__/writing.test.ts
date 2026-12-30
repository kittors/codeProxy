import { describe, expect, test } from "vitest";
import { orderOf, selectionFor } from "../library";
import { asBlock, captionOf, imagesIn, insertText, wrapped } from "../writing";

describe("writing", () => {
  test("a block gets the empty lines it needs and no more", () => {
    expect(asBlock("", 0, 0, "X")).toBe("X");
    expect(asBlock("a", 1, 1, "X")).toBe("\n\nX");
    expect(asBlock("a\n\nb", 3, 3, "X")).toBe("X\n\n");
    expect(asBlock("a\n\nb", 1, 1, "X")).toBe("\n\nX");
    expect(asBlock("a\nb", 2, 2, "X")).toBe("\nX\n\n");
  });

  test("text goes in at the cursor and the part to change is selected", () => {
    const field = document.createElement("textarea");
    document.body.append(field);
    field.value = "one two";
    field.setSelectionRange(4, 7);
    insertText(field, "## Title", "Title");
    expect(field.value).toBe("one ## Title");
    expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe("Title");
    field.remove();
  });

  test("marks go around the selected words, or around a word to replace", () => {
    expect([wrapped("this", "**", "bold"), wrapped("", "**", "bold")]).toEqual(["**this**", "**bold**"]);
  });

  test("a caption comes from the file name unless a screenshot tool made it up", () => {
    expect(captionOf("Codex settings.png", "Caption")).toBe("Codex settings");
    expect(captionOf("a[1](2).png", "Caption")).toBe("a 1  2");
    for (const name of ["Screenshot 2026-12-30.png", "截屏2026-12-30.png", "image.png", ".png"]) {
      expect(captionOf(name, "Caption")).toBe("Caption");
    }
  });

  test("only pictures are taken from what was dropped", () => {
    const picture = new File([""], "a.png", { type: "image/png" });
    expect(imagesIn([picture, new File([""], "a.txt", { type: "text/plain" })])).toEqual([picture]);
    expect(imagesIn(null)).toEqual([]);
  });
});

describe("which tutorials a page shows", () => {
  const entries = [{ id: "builtin:magpie" }, { id: "builtin:codex" }, { id: "own" }];

  test("the list follows the portal, then the key lookup, then the rest", () => {
    expect(orderOf(entries, { account: ["own"], key: ["builtin:codex", "gone"] })).toEqual([
      "own",
      "builtin:codex",
      "builtin:magpie",
    ]);
  });

  test("a choice is saved in the order of the list and keeps built-in ones this panel does not know", () => {
    const order = ["builtin:codex", "own", "builtin:magpie"];
    expect(selectionFor(order, new Set(["own", "builtin:codex"]), ["own", "gone", "builtin:later"])).toEqual([
      "builtin:codex",
      "own",
      "builtin:later",
    ]);
  });
});
