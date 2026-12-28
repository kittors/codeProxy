import type { FieldSample } from "./dotEngine";
import { PITCH, type Rect } from "./geometry";

/**
 * 把成品缩到一格一个颜色。
 *
 * 图片是 data URL，总能读；视频多半在别的站点上，画上去以后画布就不许再读像素（浏览器的
 * 跨域保护），这时返回 null，点只散开、不上色。
 */
export function sampleSource(
  source: HTMLImageElement | HTMLVideoElement,
  rect: Rect,
): FieldSample | null {
  const cols = Math.max(1, Math.round(rect.w / PITCH));
  const rows = Math.max(1, Math.round(rect.h / PITCH));
  try {
    const canvas = document.createElement("canvas");
    canvas.width = cols;
    canvas.height = rows;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    if (!pen) return null;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(source, 0, 0, cols, rows);
    return { cols, rows, rgb: pen.getImageData(0, 0, cols, rows).data };
  } catch {
    return null;
  }
}
