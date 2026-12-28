import type { FieldPalette } from "./dotEngine";

type Rgb = readonly [number, number, number];

const FALLBACK: FieldPalette = {
  dot: [71, 85, 105],
  hues: [
    [56, 189, 248],
    [59, 130, 246],
    [99, 102, 241],
  ],
  dark: false,
};

/** 颜色写在 media-stage.css 里（「56 189 248」这种写法），画布从那里读，换主题只改一处。 */
export function readFieldPalette(element: HTMLElement): FieldPalette {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: Rgb): Rgb => {
    const parts = style.getPropertyValue(name).trim().split(/\s+/).map(Number);
    return parts.length === 3 && parts.every(Number.isFinite)
      ? [parts[0], parts[1], parts[2]]
      : fallback;
  };
  return {
    dot: read("--ms-dot", FALLBACK.dot),
    hues: [
      read("--ms-hue-a", FALLBACK.hues[0]),
      read("--ms-hue-b", FALLBACK.hues[1]),
      read("--ms-hue-c", FALLBACK.hues[2]),
    ],
    dark: document.documentElement.classList.contains("dark"),
  };
}
