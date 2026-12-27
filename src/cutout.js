/** Cuts the openings out of a rectangle and returns the solid rectangles that remain. */
export function cutOut(rect, allOpenings) {
  const openings = allOpenings.filter((o) => o.y < rect.y1 && o.y + o.height > rect.y0 && o.x < rect.x1 && o.x + o.width > rect.x0);
  if (!openings.length) return [rect];
  const edges = new Set([rect.x0, rect.x1]);
  for (const o of openings) {
    for (const x of [o.x, o.x + o.width]) if (x > rect.x0 && x < rect.x1) edges.add(x);
  }
  const xs = [...edges].sort((a, b) => a - b);
  const pieces = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]];
    const middle = (x0 + x1) / 2;
    const holes = openings
      .filter((o) => middle > o.x && middle < o.x + o.width)
      .sort((a, b) => a.y - b.y);
    let y = rect.y0;
    for (const o of holes) {
      if (o.y > y) pieces.push({ x0, x1, y0: y, y1: Math.min(o.y, rect.y1) });
      y = Math.max(y, o.y + o.height);
    }
    if (y < rect.y1) pieces.push({ x0, x1, y0: y, y1: rect.y1 });
  }
  return pieces;
}
