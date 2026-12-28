// The outlines of windows. Every shape is the same on both sides, so only its right half is worked out:
// as [x, y] places from the bottom to the top, where x is the distance from the middle.

const ROUND = 14;
const range = (from, to, count = ROUND) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
const arc = (cx, cy, r, from, to, count) => range(from, to, count).map((t) => [cx + r * Math.cos(t), cy + r * Math.sin(t)]);
const curve = (p, q, r, s) => range(0, 1).map((t) => [0, 1].map((k) => (1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * q[k] + 3 * (1 - t) * t * t * r[k] + t ** 3 * s[k]));
/** An arch made of two parts of a circle that is wider than the window. radius is measured in widths. */
const pointed = (radius) => arc(0.5 - radius, 0, radius, 0, Math.acos((radius - 0.5) / radius));

function trefoil() {
  const [side, top] = [{ x: 0.26, y: 0, r: 0.24 }, { x: 0, y: 0.3, r: 0.265 }];
  const far = Math.hypot(side.x - top.x, side.y - top.y);
  const near = (far ** 2 + side.r ** 2 - top.r ** 2) / (2 * far);
  const off = Math.sqrt(side.r ** 2 - near ** 2);
  const [dx, dy] = [(top.x - side.x) / far, (top.y - side.y) / far];
  const [x, y] = [side.x + dx * near + dy * off, side.y + dy * near - dx * off];
  return [
    ...arc(side.x, side.y, side.r, 0, Math.atan2(y - side.y, x - side.x), 8),
    ...arc(top.x, top.y, top.r, Math.atan2(y - top.y, x - top.x), Math.PI / 2, 10).slice(1),
  ];
}

/** The heads of the arches, for a window that is 1 wide. They start where the straight sides end, at y = 0. */
const HEADS = {
  'round-arch': arc(0, 0, 0.5, 0, Math.PI / 2),
  'low-arch': (() => {
    const [rise, half] = [0.17, 0.5];
    const r = (half ** 2 + rise ** 2) / (2 * rise);
    return arc(0, rise - r, r, Math.asin((r - rise) / r), Math.PI / 2);
  })(),
  pointed: pointed(1),
  lancet: pointed(1.6),
  tudor: curve([0.5, 0], [0.5, 0.2], [0.3, 0.25], [0, 0.34]),
  ogee: curve([0.5, 0], [0.5, 0.52], [0.19, 0.5], [0, 0.95]),
  trefoil: trefoil(),
  horseshoe: [...arc(0, 0.5 * Math.sin(0.738), 0.5, -0.738, 0, 6), ...arc(0, 0.5 * Math.sin(0.738), 0.5, 0, Math.PI / 2).slice(1)],
  triangle: [[0.5, 0], [0, 0.55]],
};
/** An arch in a low window gets flatter, so some of its sides stays straight. */
const MOST_HEAD = 0.86;

function halfOf(shape, width, height) {
  if (shape === 'round') return arc(0, 0.5, 0.5, -Math.PI / 2, Math.PI / 2, 28).map(([x, y]) => [Math.max(0, x) * width, y * height]);
  if (shape === 'slit') {
    const stem = Math.min(0.06, width * 0.14);
    const eye = Math.min(width * 0.28, height * 0.12);
    const arm = height * 0.6;
    return [
      ...arc(0, eye, eye, -Math.PI / 2, Math.acos(stem / eye), 12).map(([x, y]) => [Math.max(0, x), y]),
      [stem, arm - stem], [width / 2, arm - stem], [width / 2, arm + stem], [stem, arm + stem], [stem, height],
    ];
  }
  const head = HEADS[shape];
  if (!head) return [[width / 2, 0], [width / 2, height]];
  const tall = head.at(-1)[1] * width;
  const rise = Math.min(tall, height * MOST_HEAD);
  return [[head[0][0] * width, 0], ...head.map(([x, y]) => [Math.max(0, x) * width, height - rise + (y * width * rise) / tall])];
}

/** The whole outline, counterclockwise from the lower right, around x = 0 and with its lowest point at y = 0. */
export function outlineOf(shape, width, height) {
  const half = halfOf(shape, width, height);
  const other = half.filter(([x]) => x > 1e-6).map(([x, y]) => [-x, y]).reverse();
  return [...half, ...other];
}

/** The same outline, wider by some distance on all sides, or narrower when it is below 0. */
export function widen(points, by) {
  const outward = (a, b) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  };
  return points.map((p, i) => {
    const [n, m] = [outward(points.at(i - 1), p), outward(p, points[(i + 1) % points.length])];
    const [x, y] = [n[0] + m[0], n[1] + m[1]];
    const long = Math.hypot(x, y) || 1;
    // A sharp tip does not reach out endlessly.
    const far = by / Math.max(0.42, long / 2);
    return [p[0] + (x / long) * far, p[1] + (y / long) * far];
  });
}

/** Whether a shape stands on a flat sill. */
export const hasSill = (shape) => shape !== 'round' && shape !== 'slit';

/** The steps of an outline that is the same on both sides, from the bottom up: { from, to } with their y and x, to cut a hole. */
export function stepsOf(points) {
  const half = points.filter(([x]) => x >= -1e-9);
  const steps = [];
  for (let i = 1; i < half.length; i++) {
    const [from, to] = [half[i - 1], half[i]];
    if (to[1] - from[1] > 1e-6) steps.push({ y0: from[1], x0: Math.max(0, from[0]), y1: to[1], x1: Math.max(0, to[0]) });
  }
  return steps;
}
