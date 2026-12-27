import { useRef } from "react";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useThumb } from "../useThumb";

function Bar({ items, current }: { items: string[]; current: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useThumb(ref, "[data-on]", `${current}|${items.join()}`);
  return (
    <div ref={ref} data-testid="bar">
      {items.map((item) => (
        <button key={item} type="button" data-on={item === current ? "" : undefined}>
          {item}
        </button>
      ))}
    </div>
  );
}

describe("useThumb", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("measures again when a tab appears, although the bar keeps its width and the current tab stays", () => {
    // 栏宽固定 400，格子平分：多一格，每格就窄一截。
    const share = (node: HTMLElement) => 400 / (node.parentElement?.children.length ?? 1);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return share(this);
      },
    );
    const { getByTestId, rerender } = render(<Bar items={["home", "logs"]} current="home" />);
    expect(getByTestId("bar").style.getPropertyValue("--w")).toBe("200px");
    rerender(<Bar items={["home", "logs", "keys", "words"]} current="home" />);
    expect(getByTestId("bar").style.getPropertyValue("--w")).toBe("100px");
  });
});
