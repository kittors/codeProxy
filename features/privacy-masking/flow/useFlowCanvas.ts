import { useEffect, useRef, type RefObject } from "react";
import { FlowEngine, type FlowFocus, type FlowPalette, type FlowScene, type Rgb } from "./engine";

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

/** 画布只认颜色值：变量里可能是 color-mix，先让浏览器算出来，再画一个点读回来。 */
function readColor(host: HTMLElement, value: string): Rgb {
  const probe = document.createElement("span");
  probe.style.color = value;
  host.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [120, 130, 150];
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

const readPalette = (host: HTMLElement): FlowPalette => ({
  glass: readColor(host, "var(--pm-a)"),
  ink: readColor(host, "var(--sn-label)"),
  surface: readColor(host, "var(--pm-card)"),
  dark: document.documentElement.classList.contains("dark"),
  font: `500 11.5px ${getComputedStyle(host).fontFamily}`,
});

/** 把画布接到页面上：量尺寸、跟主题、离开屏幕就停、减少动态时只画不动的一帧。 */
export function useFlowCanvas(
  canvas: RefObject<HTMLCanvasElement | null>,
  scene: FlowScene,
  focus: FlowFocus,
) {
  const engine = useRef<FlowEngine | null>(null);

  useEffect(() => {
    const element = canvas.current;
    const host = element?.parentElement;
    if (!element || !host) return;
    const flow = new FlowEngine(element);
    engine.current = flow;
    const still = reducedMotion();
    const paint = () => {
      if (still) flow.still();
    };
    const measure = () => {
      flow.resize(host.clientWidth, host.clientHeight);
      paint();
    };
    const dress = () => {
      flow.setPalette(readPalette(host));
      paint();
    };
    dress();
    measure();
    const size = new ResizeObserver(measure);
    size.observe(host);
    const theme = new MutationObserver(dress);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    const seen = still
      ? null
      : new IntersectionObserver(([entry]) => (entry.isIntersecting ? flow.start() : flow.stop()));
    seen?.observe(host);
    return () => {
      size.disconnect();
      theme.disconnect();
      seen?.disconnect();
      flow.stop();
      engine.current = null;
    };
  }, [canvas]);

  // 场景和焦点按内容比较：父组件每次刷新都给新对象，内容没变就不打断路上的标签。
  const sceneKey = JSON.stringify(scene);
  useEffect(() => {
    engine.current?.setScene(scene);
    if (reducedMotion()) engine.current?.still();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneKey]);
  const { input, output, category } = focus;
  useEffect(() => {
    engine.current?.setFocus({ input, output, category });
    if (reducedMotion()) engine.current?.still();
  }, [input, output, category]);
}
