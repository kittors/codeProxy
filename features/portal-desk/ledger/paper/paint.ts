import { EYE, SAMPLE, type PaperMotion, type Pose } from "./motion";

/** 画布比纸往外多出来的地方：纸摆起来、末尾翘起来都会探出去一点。 */
export const BLEED = 36;

export interface PaperInk {
  /** 纸的底色、受光最亮的颜色、背光的颜色。 */
  paper: string;
  light: string;
  shade: string;
  ink: string;
}

export interface PaperPrint {
  width: number;
  /** 条码在纸上的位置，和每根黑条的 [起点, 宽度]；画在纸上，才能跟着卷边一起弯。 */
  barcode: {
    x: number;
    y: number;
    w: number;
    h: number;
    bars: [number, number][];
    span: number;
  } | null;
}

/** 立体的一点落在画面上的哪里。 */
export function project(pose: Pose, side: number): [number, number] {
  const x = pose.x + Math.cos(pose.yaw) * side;
  const z = pose.z - Math.sin(pose.yaw) * side;
  const near = EYE / (EYE - z);
  return [x * near, pose.y * near];
}

/**
 * 纸面：纤维、细小的凹凸、两侧微微卷起的暗边。只画一次，之后每一帧都是把它一条条贴到弯着的纸上。
 */
export function paperTexture(
  width: number,
  height: number,
  dpr: number,
  ink: PaperInk,
  random: () => number,
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  pen.fillStyle = ink.paper;
  pen.fillRect(0, 0, canvas.width, canvas.height);

  const grain = document.createElement("canvas");
  grain.width = 192;
  grain.height = 192;
  const fine = grain.getContext("2d");
  if (fine) {
    const dust = fine.createImageData(192, 192);
    for (let i = 0; i < dust.data.length; i += 4) {
      const level = random();
      dust.data[i] = dust.data[i + 1] = dust.data[i + 2] = level > 0.5 ? 255 : 30;
      dust.data[i + 3] = Math.abs(level - 0.5) * 26;
    }
    fine.putImageData(dust, 0, 0);
    pen.fillStyle = pen.createPattern(grain, "repeat") ?? ink.paper;
    pen.fillRect(0, 0, canvas.width, canvas.height);
  }

  pen.scale(dpr, dpr);
  // 手摸过的纸不会是一整块平的：几处很淡的起伏。
  for (let i = 0; i < 9; i += 1) {
    const cx = random() * width;
    const cy = random() * height;
    const reach = 60 + random() * 110;
    const glow = pen.createRadialGradient(0, 0, 0, 0, 0, reach);
    const tone = i % 2 ? ink.light : ink.shade;
    glow.addColorStop(0, fade(tone, i % 2 ? 0.6 : 0.055));
    glow.addColorStop(1, fade(tone, 0));
    pen.save();
    pen.translate(cx, cy);
    pen.rotate((random() - 0.5) * 0.9);
    pen.scale(1.7, 0.42);
    pen.fillStyle = glow;
    pen.fillRect(-reach, -reach, reach * 2, reach * 2);
    pen.restore();
  }
  // 纸浆里的细纤维，深的浅的都有，短而弯。
  pen.lineCap = "round";
  const fibres = Math.round((width * height) / 520);
  for (let i = 0; i < fibres; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const turn = random() * Math.PI * 2;
    const long = 2 + random() * 6;
    pen.strokeStyle = fade(random() > 0.45 ? ink.shade : ink.light, 0.05 + random() * 0.13);
    pen.lineWidth = 0.3 + random() * 0.4;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo(
      x + Math.cos(turn) * long * 0.5 + (random() - 0.5) * 3,
      y + Math.sin(turn) * long * 0.5 + (random() - 0.5) * 3,
      x + Math.cos(turn) * long,
      y + Math.sin(turn) * long,
    );
    pen.stroke();
  }
  const sides = pen.createLinearGradient(0, 0, width, 0);
  sides.addColorStop(0, fade(ink.shade, 0.2));
  sides.addColorStop(0.02, fade(ink.shade, 0.09));
  sides.addColorStop(0.09, fade(ink.shade, 0));
  sides.addColorStop(0.3, fade(ink.light, 0.35));
  sides.addColorStop(0.55, fade(ink.light, 0));
  sides.addColorStop(0.9, fade(ink.shade, 0));
  sides.addColorStop(0.98, fade(ink.shade, 0.11));
  sides.addColorStop(1, fade(ink.shade, 0.26));
  pen.fillStyle = sides;
  pen.fillRect(0, 0, width, height);
  return canvas;
}

/** 撕口的齿：每个齿高低、宽窄都差一点点。 */
export function tornEdge(width: number, random: () => number): [number, number][] {
  const teeth = Math.round(width / 9);
  const points: [number, number][] = [];
  for (let i = 0; i < teeth; i += 1) {
    const from = -width / 2 + (width * i) / teeth;
    const step = width / teeth;
    points.push([from + (i === 0 ? 0 : (random() - 0.5) * 0.9), random() * 0.9]);
    points.push([from + step / 2 + (random() - 0.5) * 1.2, 4 + random() * 1.5]);
  }
  points.push([width / 2, random() * 0.9]);
  return points;
}

/** 把这一刻的纸画出来。画布左上角是纸口左端再往左 BLEED。 */
export function paintPaper(
  pen: CanvasRenderingContext2D,
  dpr: number,
  motion: PaperMotion,
  print: PaperPrint,
  texture: HTMLCanvasElement,
  edge: [number, number][],
  ink: PaperInk,
): void {
  const { width } = print;
  const half = width / 2;
  const originX = BLEED + half;
  const hidden = motion.length - motion.fed;
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  pen.clearRect(0, 0, pen.canvas.width / dpr, pen.canvas.height / dpr);
  if (motion.fed <= 0) return;

  const rows: { at: number; pose: Pose; left: [number, number]; right: [number, number] }[] = [];
  for (let out = 0; ; out = Math.min(out + SAMPLE, motion.fed)) {
    const pose = motion.pose(hidden + out);
    rows.push({ at: hidden + out, pose, left: project(pose, -half), right: project(pose, half) });
    if (out >= motion.fed) break;
  }
  const tip = rows[rows.length - 1].pose;

  pen.translate(originX, 0);
  pen.beginPath();
  pen.moveTo(rows[0].left[0], rows[0].left[1]);
  for (const row of rows) pen.lineTo(row.left[0], row.left[1]);
  for (const [side, drop] of edge) {
    const [x, y] = project(
      { ...tip, y: tip.y + Math.cos(tip.tilt) * drop, z: tip.z + Math.sin(tip.tilt) * drop },
      side,
    );
    pen.lineTo(x, y);
  }
  for (let i = rows.length - 1; i >= 0; i -= 1) pen.lineTo(rows[i].right[0], rows[i].right[1]);
  pen.closePath();
  pen.fillStyle = ink.paper;
  pen.fill();

  pen.save();
  pen.clip();
  // 纸面一条条贴上去：每条都按这一段的倾斜和扭转拉歪，条与条之间压一点，不留缝。
  for (let i = 0; i < rows.length - 1; i += 1) {
    const row = rows[i];
    const next = rows[i + 1];
    const tall = next.at - row.at;
    if (tall <= 0) continue;
    pen.setTransform(
      (dpr * (row.right[0] - row.left[0])) / width,
      (dpr * (row.right[1] - row.left[1])) / width,
      (dpr * (next.left[0] - row.left[0])) / tall,
      (dpr * (next.left[1] - row.left[1])) / tall,
      dpr * (originX + row.left[0]),
      dpr * row.left[1],
    );
    pen.drawImage(
      texture,
      0,
      row.at * dpr,
      texture.width,
      (tall + 0.5) * dpr,
      0,
      0,
      width,
      tall + 0.5,
    );
  }
  pen.setTransform(dpr, 0, 0, dpr, dpr * originX, 0);

  // 灯在上前方：往上翘的地方亮，往里收的地方暗。拱得急的地方再补一道暗。
  const bottom = Math.max(1, tip.y + 12);
  const bright = pen.createLinearGradient(0, 0, 0, bottom);
  const dark = pen.createLinearGradient(0, 0, 0, bottom);
  let before = 0;
  for (let i = 0; i < rows.length; i += 2) {
    const { pose, left, right } = rows[i];
    const stop = Math.max(before, Math.min(1, (left[1] + right[1]) / 2 / bottom));
    before = stop;
    const lit = Math.cos(pose.tilt) + Math.sin(pose.tilt) * 0.62 - 1;
    const turn = (rows[Math.min(i + 2, rows.length - 1)].pose.tilt - pose.tilt) * 3.4;
    bright.addColorStop(stop, fade(ink.light, clamp(lit * 3.4)));
    dark.addColorStop(stop, fade(ink.shade, clamp(-lit * 1.5) + clamp(turn) * 0.42));
  }
  pen.fillStyle = dark;
  pen.fillRect(-half - BLEED, 0, width + BLEED * 2, bottom + 8);
  pen.fillStyle = bright;
  pen.fillRect(-half - BLEED, 0, width + BLEED * 2, bottom + 8);
  // 扭过去的那一侧背光。
  const yaw = tip.yaw;
  if (Math.abs(yaw) > 0.001) {
    const across = pen.createLinearGradient(-half, 0, half, 0);
    across.addColorStop(yaw > 0 ? 1 : 0, fade(ink.shade, clamp(Math.abs(yaw) * 1.6)));
    across.addColorStop(yaw > 0 ? 0 : 1, fade(ink.light, clamp(Math.abs(yaw) * 2.4)));
    pen.fillStyle = across;
    pen.fillRect(-half - BLEED, 0, width + BLEED * 2, bottom + 8);
  }

  if (print.barcode) paintBarcode(pen, motion, print.barcode, half, ink.ink);
  pen.restore();

  // 纸有厚度：左边迎光一道亮线，右边和下边一道暗线。
  pen.lineWidth = 0.6;
  pen.strokeStyle = fade(ink.shade, 0.34);
  pen.beginPath();
  rows.forEach((row, i) => (i === 0 ? pen.moveTo(...row.right) : pen.lineTo(...row.right)));
  pen.stroke();
  pen.strokeStyle = fade(ink.shade, 0.2);
  pen.beginPath();
  rows.forEach((row, i) => (i === 0 ? pen.moveTo(...row.left) : pen.lineTo(...row.left)));
  pen.stroke();
  // 撕开的断面露出里层的白，毛毛的。
  pen.strokeStyle = fade(ink.light, 0.95);
  pen.lineWidth = 1;
  pen.beginPath();
  edge.forEach(([side, drop], i) => {
    const [x, y] = project(
      { ...tip, y: tip.y + Math.cos(tip.tilt) * drop - 0.5, z: tip.z + Math.sin(tip.tilt) * drop },
      side,
    );
    if (i === 0) pen.moveTo(x, y);
    else pen.lineTo(x, y);
  });
  pen.stroke();
}

function paintBarcode(
  pen: CanvasRenderingContext2D,
  motion: PaperMotion,
  code: NonNullable<PaperPrint["barcode"]>,
  half: number,
  color: string,
): void {
  if (code.y + code.h < motion.length - motion.fed) return;
  const poses: Pose[] = [];
  for (let at = code.y; at <= code.y + code.h + 0.01; at += SAMPLE) poses.push(motion.pose(at));
  const unit = code.w / code.span;
  pen.fillStyle = color;
  pen.beginPath();
  for (const [start, size] of code.bars) {
    const from = code.x + start * unit - half;
    const to = from + size * unit;
    poses.forEach((pose, i) => {
      const [x, y] = project(pose, from);
      if (i === 0) pen.moveTo(x, y);
      else pen.lineTo(x, y);
    });
    for (let i = poses.length - 1; i >= 0; i -= 1) pen.lineTo(...project(poses[i], to));
    pen.closePath();
  }
  pen.fill();
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** "r g b" 加上透明度。 */
export const fade = (rgb: string, alpha: number): string => `rgb(${rgb} / ${alpha.toFixed(3)})`;
