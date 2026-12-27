// Flat shapes with straight sides, as lists of [x, y] corners. All of them bulge outwards everywhere.

/** Keeps the part of a shape where nx * x + ny * y <= d. */
export function clip(shape, nx, ny, d) {
  const kept = [];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const da = nx * a[0] + ny * a[1] - d;
    const db = nx * b[0] + ny * b[1] - d;
    if (da <= 0) kept.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return kept;
}

export const rectangle = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function clipToRectangle(shape, x0, y0, x1, y1) {
  return clip(clip(clip(clip(shape, -1, 0, -x0), 1, 0, x1), 0, -1, -y0), 0, 1, y1);
}

export function area(shape) {
  let sum = 0;
  shape.forEach(([x, y], i) => {
    const [u, v] = shape[(i + 1) % shape.length];
    sum += x * v - u * y;
  });
  return Math.abs(sum) / 2;
}

/** Cuts the openings out of a shape and returns the parts that remain. Slivers are left out. */
export function cutShape(shape, openings, sliver = 0.0004) {
  let parts = [shape];
  for (const { x, y, width, height } of openings) {
    parts = parts.flatMap((part) => {
      const xs = part.map((p) => p[0]);
      const ys = part.map((p) => p[1]);
      if (Math.max(...xs) <= x || Math.min(...xs) >= x + width || Math.max(...ys) <= y || Math.min(...ys) >= y + height) return [part];
      const middle = clip(clip(part, -1, 0, -x), 1, 0, x + width);
      return [clip(part, 1, 0, x), clip(part, -1, 0, -x - width), clip(middle, 0, 1, y), clip(middle, 0, -1, -y - height)];
    });
  }
  return parts.filter((part) => part.length > 2 && area(part) > sliver);
}

/** Cuts off the corners, again and again, until a shape looks rounded. */
export function soften(shape, times, amount = 0.25) {
  let result = shape;
  for (let i = 0; i < times; i++) {
    result = result.flatMap((a, j) => {
      const b = result[(j + 1) % result.length];
      return [
        [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount],
        [b[0] + (a[0] - b[0]) * amount, b[1] + (a[1] - b[1]) * amount],
      ];
    });
  }
  return result;
}

/**
 * Fills a rectangle with irregular cells that fit together like stones in a wall.
 * width and height are the usual cell size, skip is the share of cells that merge into larger ones,
 * and gap is the space between them.
 */
export function irregularCells([x0, y0, x1, y1], { width, height, skip, gap, wander = 0.8 }, random) {
  const columns = Math.ceil((x1 - x0) / width);
  const rows = Math.ceil((y1 - y0) / height);
  const seeds = new Map();
  for (let r = -2; r < rows + 2; r++) {
    for (let c = -2; c < columns + 2; c++) {
      const x = x0 + (c + 0.5 + (r % 2 ? 0.25 : -0.25) + (random() - 0.5) * wander) * width;
      const y = y0 + (r + 0.5 + (random() - 0.5) * wander) * height;
      if (random() >= skip) seeds.set(`${c},${r}`, [x, y]);
    }
  }
  const squash = (width / height) ** 2;
  const cells = [];
  for (const [key, [ax, ay]] of seeds) {
    const [c, r] = key.split(',').map(Number);
    let cell = rectangle(ax - width * 2, ay - height * 2, ax + width * 2, ay + height * 2);
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const other = (i || j) && seeds.get(`${c + i},${r + j}`);
        if (!other) continue;
        // The line halfway between two seeds, moved back by half the gap.
        const nx = (other[0] - ax) / squash;
        const ny = other[1] - ay;
        const d = (nx * (other[0] + ax) + ny * (other[1] + ay)) / 2 - (gap / 2) * Math.hypot(nx, ny);
        cell = clip(cell, nx, ny, d);
      }
    }
    cell = clipToRectangle(cell, x0, y0, x1, y1);
    if (cell.length > 2 && area(cell) > 0.0008) cells.push(cell);
  }
  return cells;
}
