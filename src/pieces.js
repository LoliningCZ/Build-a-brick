// Boards, panels and bars that are cut to the outline of a door. Unlike the plates in boxes.js, the outline may have any shape.
import { clip } from './polygons.js';

const EPS = 1e-6;
const known = new WeakMap();

/** Divides a shape into slices between neighbouring corners. Each of them has two upright sides. */
function slicesOf(outline) {
  if (known.has(outline)) return known.get(outline);
  const xs = [...new Set(outline.map(([x]) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b);
  const slices = xs.slice(1).flatMap((x1, i) => {
    const x0 = xs[i];
    if (x1 - x0 < 1e-5) return [];
    const middle = (x0 + x1) / 2;
    const lines = outline.flatMap((p, k) => {
      const q = outline[(k + 1) % outline.length];
      if (p[0] > middle === q[0] > middle) return [];
      const at = (x) => p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
      return [[at(middle), at(x0), at(x1)]];
    }).sort((a, b) => a[0] - b[0]);
    return Array.from({ length: Math.floor(lines.length / 2) }, (_, k) => {
      const [low, high] = [lines[k * 2], lines[k * 2 + 1]];
      return [[x0, low[1]], [x1, low[2]], [x1, high[2]], [x0, high[1]]];
    });
  });
  known.set(outline, slices);
  return slices;
}

const without = (spans, taken) => taken.reduce((rest, [c, d]) => rest.flatMap(([a, b]) => (d <= a + EPS || c >= b - EPS ? [[a, b]] : [[a, c], [d, b]].filter(([p, q]) => q - p > EPS))), spans);

/**
 * Adds the part of an outline inside { x0, x1, y0, y1 }, where planes are more lines to cut along, as [nx, ny, d].
 * It reaches from one depth to another, and front may also be a function of x and y. Its back is left out unless behind is true.
 */
export function addPiece(boxes, outline, { x0 = -Infinity, x1 = Infinity, y0 = -Infinity, y1 = Infinity, planes = [] }, back, front, { behind = false, along = [0, 1], tint, offset = 0, normal } = {}) {
  const lines = [[-1, 0, -x0], [1, 0, x1], [0, -1, -y0], [0, 1, y1], ...planes].filter(([, , d]) => Number.isFinite(d));
  const parts = slicesOf(outline)
    .filter((s) => s[1][0] > x0 && s[0][0] < x1)
    .map((slice) => lines.reduce((shape, [nx, ny, d]) => (shape.length > 2 ? clip(shape, nx, ny, d) : shape), slice))
    .filter((shape) => shape.length > 2);
  const at = typeof front === 'function' ? front : () => front;
  const options = { tint, along, offset, sides: false, ...(normal && { normal }) };
  const grain = Math.abs(along[0]) > Math.abs(along[1]) ? 0 : 1;
  const wall = ([ax, ay], [bx, by], facing) => boxes.quad([[ax, ay, back], [bx, by, back], [bx, by, at(bx, by)], [ax, ay, at(ax, ay)]], facing, { grain, offset });
  // Two slices next to each other share an upright side, which nobody can see.
  const upright = new Map();
  for (const shape of parts) {
    boxes.addPlate(shape, at, back, 1, options);
    if (behind) boxes.addPlate(shape, () => -back, 0, -1, options);
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const long = Math.hypot(dx, dy);
      if (long < EPS) return;
      if (Math.abs(dx) > EPS) {
        wall(a, b, [dy / long, -dx / long, 0]);
        return;
      }
      const key = Math.round(a[0] * 1e5);
      if (!upright.has(key)) upright.set(key, { x: a[0], right: [], left: [] });
      upright.get(key)[dy > 0 ? 'right' : 'left'].push([Math.min(a[1], b[1]), Math.max(a[1], b[1])]);
    });
  }
  for (const { x, right, left } of upright.values()) {
    for (const [a, b] of without(right, left)) wall([x, a], [x, b], [1, 0, 0]);
    for (const [a, b] of without(left, right)) wall([x, a], [x, b], [-1, 0, 0]);
  }
}

/** Boxes that swap left and right, so the two leaves of a double door can share their code. */
export function mirrored(boxes, side) {
  if (side > 0) return boxes;
  const flip = ([x, y, ...rest]) => [-x, y, ...rest];
  return {
    ...boxes,
    quad: (corners, facing, options) => boxes.quad(corners.map(flip), Array.isArray(facing[0]) ? facing.map(flip) : flip(facing), options),
    addPlate: (shape, front, back, way, options = {}) => boxes.addPlate(shape.map(flip), (x, y) => front(-x, y), back, way, {
      ...options, along: flip(options.along ?? [0, 1]), ...(options.normal && { normal: flip(options.normal) }),
    }),
    addDome: (shape, ...rest) => boxes.addDome(shape.map(flip), ...rest),
    add: ([x0, y0, z0], [x1, y1, z1], options) => boxes.add([-x1, y0, z0], [-x0, y1, z1], options),
  };
}

/** From where to where a shape reaches at some height, or null when it is not that high. */
export function acrossAt(points, y) {
  const xs = points.flatMap(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    return y0 > y === y1 > y ? [] : [x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)];
  });
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

/** A flat-backed knob, such as the head of a nail. It can be longer in one direction. */
export function addKnob(boxes, x, y, z, radius, high = radius * 0.6, { tall = radius, turn = 0, sides = 10, tint } = {}) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const shape = Array.from({ length: sides }, (_, i) => {
    const angle = (i * Math.PI * 2) / sides;
    const [u, v] = [radius * Math.cos(angle), tall * Math.sin(angle)];
    return [x + u * c - v * s, y + u * s + v * c];
  });
  boxes.addDome(shape, [{ size: 1, z, lean: 2.5 }, { size: 0.82, z: z + high * 0.6, lean: 1 }, { size: 0.45, z: z + high * 0.92, lean: 0.35 }], 1, { tint });
}
