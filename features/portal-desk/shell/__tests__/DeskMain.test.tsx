import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import { ToastProvider } from "@code-proxy/ui";
import { DeskMain } from "../DeskMain";

/** jsdom 没有 TouchEvent：造一个带坐标的普通事件，手势代码只读 touches。 */
function touch(target: Element, type: string, y?: number, x = 100) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", { value: y === undefined ? [] : [{ clientX: x, clientY: y }] });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function drag(target: Element, to: number, x?: number) {
  touch(target, "touchstart", 100);
  for (let step = 1; step <= 10; step += 1) touch(target, "touchmove", 100 + (to * step) / 10, x);
  touch(target, "touchend");
}

function renderMain(onRefresh?: () => Promise<boolean>) {
  const { container } = render(
    <ToastProvider>
      <div>
        <DeskMain onRefresh={onRefresh}>
          <p>content</p>
        </DeskMain>
      </div>
    </ToastProvider>,
  );
  return { content: screen.getByText("content"), bead: container.querySelector<HTMLElement>(".dk-pull")! };
}

describe("下拉刷新", () => {
  beforeEach(async () => {
    // 弹簧按「减少动态效果」直接到位，测试只看状态怎么走。
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) => ({ matches: query.includes("reduced-motion"), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
    );
    await i18n.changeLanguage("zh-CN");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });

  test("拉够深才刷新，读完收回去", async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const onRefresh = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const { content, bead } = renderMain(onRefresh);

    drag(content, 60);
    expect(onRefresh).not.toHaveBeenCalled();
    expect(bead.dataset.phase).toBe("idle");

    drag(content, 200);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(bead.dataset.phase).toBe("busy");
    // 正在读的时候再拉不重复请求。
    drag(content, 200);
    expect(onRefresh).toHaveBeenCalledTimes(1);

    finish(true);
    await waitFor(() => expect(bead.dataset.phase).toBe("done"), { timeout: 2000 });
    await waitFor(() => expect(bead.dataset.phase).toBe("idle"), { timeout: 2000 });
    expect(screen.getByRole("main").style.translate).toBe("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("没读成就说一声，下次还能再拉", async () => {
    const onRefresh = vi.fn(() => Promise.reject(new Error("offline")));
    const { content, bead } = renderMain(onRefresh);

    drag(content, 200);
    expect(await screen.findByText(i18n.t("portal_desk.pull_failed"), undefined, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(bead.dataset.phase).toBe("idle"));
    drag(content, 200);
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  test("页面没到顶、横着划、没给刷新时都不接管滚动", () => {
    const onRefresh = vi.fn(async () => true);
    const { content } = renderMain(onRefresh);
    drag(content, 200, 400);
    Object.defineProperty(window, "scrollY", { value: 240, configurable: true });
    touch(content, "touchstart", 100);
    expect(touch(content, "touchmove", 300).defaultPrevented).toBe(false);
    touch(content, "touchend");
    expect(onRefresh).not.toHaveBeenCalled();
  });

  test("没有可刷新的内容时不拦手势", () => {
    const { content } = renderMain();
    touch(content, "touchstart", 100);
    expect(touch(content, "touchmove", 300).defaultPrevented).toBe(false);
  });
});
