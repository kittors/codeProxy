export interface TreemapTile {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 占比方块图的排版（squarified treemap）：面积等于占比，每一条都尽量排得接近正方形，名字才写得下。
 * weights 必须从大到小；返回的顺序和传进来的一致。
 */
export function treemap(weights: readonly number[], width: number, height: number): TreemapTile[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || width <= 0 || height <= 0) return [];
  const areas = weights.map((weight) => (weight / total) * width * height);
  const tiles: TreemapTile[] = [];
  const free = { x: 0, y: 0, width, height };

  /** 这几块排成一条时，最不方正的那一块长宽比是多少。 */
  const worst = (row: readonly number[], side: number): number => {
    const sum = row.reduce((a, b) => a + b, 0);
    const thick = sum / side;
    return Math.max(...row.map((area) => Math.max(area / thick / thick, (thick * thick) / area)));
  };
  const place = (row: readonly number[]) => {
    const sum = row.reduce((a, b) => a + b, 0);
    const across = free.width >= free.height;
    const thick = sum / (across ? free.height : free.width);
    let offset = 0;
    for (const area of row) {
      const long = area / thick;
      tiles.push(
        across
          ? { x: free.x, y: free.y + offset, width: thick, height: long }
          : { x: free.x + offset, y: free.y, width: long, height: thick },
      );
      offset += long;
    }
    if (across) {
      free.x += thick;
      free.width = Math.max(0, free.width - thick);
    } else {
      free.y += thick;
      free.height = Math.max(0, free.height - thick);
    }
  };

  let row: number[] = [];
  for (const area of areas) {
    if (area <= 0) break;
    const side = Math.min(free.width, free.height);
    if (row.length > 0 && worst([...row, area], side) > worst(row, side)) {
      place(row);
      row = [];
    }
    row.push(area);
  }
  if (row.length > 0) place(row);
  return tiles;
}
