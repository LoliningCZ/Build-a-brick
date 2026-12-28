// Frames of any shape, shared by doors and windows: a band between two outlines, and ways to divide an outline.
import * as THREE from 'three';

/** Stone frames look like they are put together from blocks of about this length. */
export const BLOCK = 0.3;

/** A band between two outlines with the same number of corners, from one depth to another. tintAt(along) gives its colour. */
export function addBand(boxes, outer, inner, back, front, tintAt) {
  const count = outer.length;
  let along = 0;
  let twisted = false;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const [a, b, c, d] = [outer[i], outer[j], inner[j], inner[i]];
    let [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    // Where the outer corners come together, there is still a triangle to fill.
    if (Math.hypot(dx, dy) < 1e-6) [dx, dy] = [c[0] - d[0], c[1] - d[1]];
    const long = Math.hypot(dx, dy);
    if (long < 1e-6) continue;
    boxes.setTint(tintAt(along + long / 2));
    const options = { grain: Math.abs(dx) > Math.abs(dy) ? 0 : 1, offset: 0.3 + (i % 5) * 0.17 };
    const [out, away] = [[dy / long, -dx / long, 0], [-dy / long, dx / long, 0]];
    const at = ([x, y], z) => [x, y, z];
    const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    twisted ||= turn(a, b, c) !== 1 || turn(a, c, d) !== 1 || turn(a, b, d) !== 1;
    boxes.quad([at(a, front), at(b, front), at(c, front), at(d, front)], [0, 0, 1], options);
    boxes.quad([at(a, back), at(b, back), at(c, back), at(d, back)], [0, 0, -1], options);
    boxes.quad([at(a, back), at(b, back), at(b, front), at(a, front)], out, options);
    boxes.quad([at(d, back), at(c, back), at(c, front), at(d, front)], away, options);
    along += long;
  }
  if (!twisted) return;
  // In a tight corner the pieces cannot fill everything, so there the whole face is filled right behind them.
  const [around, hole] = [outer, inner].map((points) => points.map((p) => new THREE.Vector2(...p)));
  boxes.setTint(tintAt(0));
  for (const corners of THREE.ShapeUtils.triangulateShape(around, [hole])) {
    for (const [z, way] of [[front - 0.0008, 1], [back + 0.0008, -1]]) {
      const [p, q, r] = corners.map((k) => [...[...outer, ...inner][k], z]);
      boxes.quad([p, q, r, r], [0, 0, way], { offset: 0.4 });
    }
  }
}

/** Long straight parts of an outline in shorter pieces, so stone frames can change colour from block to block. */
export const inBlocks = (points) => points.flatMap((a, i) => {
  const b = points[(i + 1) % points.length];
  const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / BLOCK));
  return Array.from({ length: count }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count]);
});

/** The half of an outline on one side, closed along the middle. */
export function halfOutline(points, side, gap) {
  const half = points.filter(([x]) => x > gap);
  const [low, high] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
  const shape = [[gap, low], ...half, [gap, high]];
  return side > 0 ? shape : shape.map(([x, y]) => [-x, y]).reverse();
}

/** The part of an outline between two heights. */
export function level(points, [low, high]) {
  const cut = (shape, far) => shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const [p, q] = [far(a), far(b)];
    return [...(p >= 0 ? [a] : []), ...(p * q < 0 ? [[a[0] + ((b[0] - a[0]) * p) / (p - q), a[1] + ((b[1] - a[1]) * p) / (p - q)]] : [])];
  });
  return cut(cut(points, (p) => (low === -Infinity ? 1 : p[1] - low)), (p) => (high === Infinity ? 1 : high - p[1]));
}
