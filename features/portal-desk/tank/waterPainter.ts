/*
 * 把水画到画布上。画布一帧只有几条填充，不改 DOM、不触发样式和排版；水停下来就一笔都不画。
 * 颜色写在 tank.css 的变量里（必须是六位十六进制），随水位高低、深浅色切换时在这里渐变过去。
 */

type Rgb = [number, number, number];

const TOKENS = ["back", "a", "b", "c", "shine", "crest"] as const;
export type WaterPalette = Record<(typeof TOKENS)[number], Rgb>;

export interface Bead {
  x: number;
  y: number;
  r: number;
}

export function parseHex(value: string): Rgb {
  const hex = Number.parseInt(value.trim().slice(1), 16);
  return Number.isNaN(hex) ? [0, 0, 0] : [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

export function readPalette(node: Element): WaterPalette {
  const style = getComputedStyle(node);
  return Object.fromEntries(
    TOKENS.map((token) => [token, parseHex(style.getPropertyValue(`--water-${token}`))]),
  ) as WaterPalette;
}

/** 往目标颜色走一小步，返回还差多少；差得看不出来就直接到位。 */
export function easePalette(palette: WaterPalette, goal: WaterPalette, amount: number): number {
  let gap = 0;
  for (const token of TOKENS)
    for (let i = 0; i < 3; i += 1) {
      const left = goal[token][i] - palette[token][i];
      palette[token][i] = Math.abs(left) < 1 ? goal[token][i] : palette[token][i] + left * amount;
      gap = Math.max(gap, Math.abs(goal[token][i] - palette[token][i]));
    }
  return gap;
}

const ink = ([r, g, b]: Rgb, alpha = 1) => `rgb(${r | 0} ${g | 0} ${b | 0} / ${alpha})`;

/** 把一排高度连成平滑曲线：过相邻点的中点，从左壁到右壁。 */
export function traceSurface(
  pen: Pick<CanvasPath, "moveTo" | "lineTo" | "quadraticCurveTo">,
  heights: readonly number[],
  width: number,
) {
  const step = width / (heights.length - 1);
  pen.moveTo(0, heights[0]);
  for (let i = 1; i < heights.length - 1; i += 1)
    pen.quadraticCurveTo(i * step, heights[i], (i + 0.5) * step, (heights[i] + heights[i + 1]) / 2);
  pen.lineTo(width, heights[heights.length - 1]);
}

const body = (pen: CanvasRenderingContext2D, heights: readonly number[], width: number, height: number) => {
  pen.beginPath();
  traceSurface(pen, heights, width);
  pen.lineTo(width, height);
  pen.lineTo(0, height);
  pen.closePath();
};

const dots = (pen: CanvasRenderingContext2D, beads: readonly Bead[], fill: string) => {
  pen.fillStyle = fill;
  for (const { x, y, r } of beads) {
    if (r <= 0) continue;
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.fill();
  }
};

export function paintBackWave(
  pen: CanvasRenderingContext2D,
  heights: readonly number[],
  width: number,
  height: number,
  palette: WaterPalette,
) {
  pen.clearRect(0, 0, width, height);
  body(pen, heights, width, height);
  pen.fillStyle = ink(palette.back);
  pen.fill();
}

export function paintFrontWave(
  pen: CanvasRenderingContext2D,
  heights: readonly number[],
  width: number,
  height: number,
  palette: WaterPalette,
  bubbles: readonly Bead[],
  drops: readonly Bead[],
) {
  pen.clearRect(0, 0, width, height);
  const top = Math.min(...heights);
  const depth = Math.max(1, height - top);
  const deep = pen.createLinearGradient(0, top, 0, height);
  deep.addColorStop(0, ink(palette.a, 0.9));
  deep.addColorStop(0.45, ink(palette.b, 0.96));
  deep.addColorStop(1, ink(palette.c));
  body(pen, heights, width, height);
  pen.fillStyle = deep;
  pen.fill();

  // 从右上方照进水里的一束光，椭圆跟着水的宽和深走。
  pen.save();
  pen.clip();
  pen.translate(width * 0.8, top);
  pen.scale(width * 0.75, depth * 0.75);
  const beam = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
  beam.addColorStop(0, ink(palette.shine, 0.55));
  beam.addColorStop(1, ink(palette.shine, 0));
  pen.fillStyle = beam;
  pen.fillRect(-1, 0, 2, 1);
  pen.restore();

  dots(pen, bubbles, "rgb(255 255 255 / 0.18)");

  pen.beginPath();
  traceSurface(pen, heights, width);
  pen.lineWidth = 2;
  pen.strokeStyle = ink(palette.crest);
  pen.stroke();

  dots(pen, drops, ink(palette.a));
}
