/** 点阵的格距（CSS 像素）。 */
export const PITCH = 10;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** 「16:9」「1024x1536」「2160 × 3840」都认；认不出来（自动、空）返回 null，画幅铺满画布。 */
export function parseRatio(value: string | null | undefined): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x×]\s*(\d+(?:\.\d+)?)\s*$/i.exec(value ?? "");
  if (!match) return null;
  const ratio = Number(match[1]) / Number(match[2]);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

/** 按比例放进框里、居中：和结果图的 object-contain 同一个算法，成品正好落在预告的画幅里。 */
export function fitRatio(box: Rect, ratio: number | null): Rect {
  if (ratio === null || box.w <= 0 || box.h <= 0) return box;
  const wide = box.w / box.h > ratio;
  const w = wide ? box.h * ratio : box.w;
  const h = wide ? box.h : box.w / ratio;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export const insetRect = (width: number, height: number, inset: Insets): Rect => ({
  x: inset.left,
  y: inset.top,
  w: Math.max(0, width - inset.left - inset.right),
  h: Math.max(0, height - inset.top - inset.bottom),
});

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export const smoothstep = (value: number): number => {
  const v = clamp01(value);
  return v * v * (3 - 2 * v);
};

/** 按时间趋近目标：帧率高低都走一样快。 */
export const ease = (from: number, to: number, dt: number, tau: number): number =>
  Math.abs(to - from) < 0.0005 ? to : to + (from - to) * Math.exp(-dt / tau);
