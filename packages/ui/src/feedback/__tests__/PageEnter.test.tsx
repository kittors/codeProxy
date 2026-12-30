import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PageEnter } from "../PageEnter";

/** jsdom 不排版也不播动画：量出来都有高度，记下给谁播了。 */
describe("PageEnter", () => {
  const animated: string[] = [];
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;

  beforeEach(() => {
    animated.length = 0;
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 40 });
    HTMLElement.prototype.animate = vi.fn(function (this: HTMLElement) {
      animated.push(this.id);
      return { cancel: () => {} } as Animation;
    });
  });
  afterEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", height);
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
  });

  test("brings in what is there to see, not what waits out of sight", () => {
    render(
      <PageEnter>
        <header id="header" data-page-header="" />
        <div id="filters" />
        <div id="bulk-bar" style={{ opacity: 0 }} />
        <div id="gone" style={{ visibility: "hidden" }} />
        <div id="list" />
      </PageEnter>,
    );
    expect(animated).toEqual(["header", "filters", "list"]);
  });
});
