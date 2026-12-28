/** 空画布上点阵排出来的图标：生图是一幅画，生视频是播放。 */
export type StageGlyph = "image" | "video";

/** 每格画几个像素再取平均：线条斜着走也不会一格有一格没有。 */
const DETAIL = 6;
/** 图标占几格。 */
const COLS = 17;
const ROWS = 13;

type Pen = Pick<
  CanvasRenderingContext2D,
  "beginPath" | "moveTo" | "lineTo" | "arc" | "roundRect" | "stroke" | "fill" | "closePath"
>;

const DRAW: Record<StageGlyph, (pen: Pen) => void> = {
  image: (pen) => {
    pen.beginPath();
    pen.roundRect(0.5, 0.5, 16, 12, 2.6);
    pen.stroke();
    pen.beginPath();
    pen.arc(5.1, 4.4, 1.25, 0, Math.PI * 2);
    pen.fill();
    pen.beginPath();
    pen.moveTo(2.4, 10.6);
    pen.lineTo(6.2, 7.4);
    pen.lineTo(8.6, 9.2);
    pen.lineTo(11.8, 5.6);
    pen.lineTo(14.8, 9);
    pen.stroke();
  },
  video: (pen) => {
    pen.beginPath();
    pen.roundRect(0.5, 0.5, 16, 12, 2.6);
    pen.stroke();
    pen.beginPath();
    pen.moveTo(6.9, 3.9);
    pen.lineTo(11.6, 6.5);
    pen.lineTo(6.9, 9.1);
    pen.closePath();
    pen.fill();
    pen.stroke();
  },
};

/** 每个点在图标里有多重（0–1）。画布太小、或者环境画不了时全是 0，只剩一张静点阵。 */
export function glyphLevels(
  kind: StageGlyph,
  cols: number,
  rows: number,
  center: { col: number; row: number },
): Float32Array {
  const levels = new Float32Array(cols * rows);
  const left = Math.round(center.col - (COLS - 1) / 2);
  const top = Math.round(center.row - (ROWS - 1) / 2);
  if (left < 0 || top < 0 || left + COLS > cols || top + ROWS > rows) return levels;
  const canvas = document.createElement("canvas");
  canvas.width = COLS * DETAIL;
  canvas.height = ROWS * DETAIL;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen || typeof pen.roundRect !== "function") return levels;
  pen.scale(DETAIL, DETAIL);
  pen.lineWidth = 1.05;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  DRAW[kind](pen);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      let sum = 0;
      for (let y = 0; y < DETAIL; y += 1) {
        for (let x = 0; x < DETAIL; x += 1) {
          sum += data[((row * DETAIL + y) * canvas.width + col * DETAIL + x) * 4 + 3];
        }
      }
      levels[(top + row) * cols + left + col] = Math.min(1, (sum / (DETAIL * DETAIL * 255)) * 1.15);
    }
  }
  return levels;
}
