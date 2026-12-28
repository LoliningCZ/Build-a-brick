// The outlines of windows and doors. Every shape is the same on both sides, so only its right half is worked out:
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
  shouldered: [...arc(0.5, 0.13, 0.13, -Math.PI / 2, -Math.PI, 8), [0.37, 0.27]],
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
  if (shape === 'leaning') return [[width / 2, 0], [width * 0.375, height]];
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

const isInside = ([x, y], points) => {
  let inside = false;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if (y0 > y !== y1 > y && x < x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)) inside = !inside;
  });
  return inside;
};
const awayFrom = ([x, y], points) => Math.min(...points.map(([x0, y0], i) => {
  const [dx, dy] = [points[(i + 1) % points.length][0] - x0, points[(i + 1) % points.length][1] - y0];
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}));

/**
 * The same outline with as many corners, wider by some distance on all sides, or narrower when it is below 0.
 * Where a part is too small for that distance, its corners come together in the nearest place that is right.
 */
export function widen(points, by) {
  const count = points.length;
  const outwards = (a, b) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  };
  /** The next corner in a direction that is not in the same place. */
  const next = (i, step) => {
    for (let k = 1; k < count; k++) {
      const q = points[(i + step * k + count * 2) % count];
      if (Math.hypot(q[0] - points[i][0], q[1] - points[i][1]) > 1e-6) return q;
    }
    return points[i];
  };
  const moved = points.map((p, i) => {
    const [n, m] = [outwards(next(i, -1), p), outwards(p, next(i, 1))];
    const [x, y] = [n[0] + m[0], n[1] + m[1]];
    const long = Math.hypot(x, y) || 1;
    // A sharp tip does not reach out endlessly.
    const tip = (n[0] * m[1] - n[1] * m[0]) * by > 0;
    const far = by / Math.max(tip ? 0.42 : 0.05, long / 2);
    return [p[0] + (x / long) * far, p[1] + (y / long) * far];
  });
  const fits = (p, slack) => isInside(p, points) === by < 0 && awayFrom(p, points) > Math.abs(by) * slack - 1e-5;
  const right = moved.map((p) => fits(p, 0.995));
  if (!right.includes(true)) return moved;
  const reach = moved.map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  // A corner that lies behind the ones next to it belongs to the wrong side.
  for (let again = true; again;) {
    again = false;
    const good = moved.flatMap((_, i) => (right[i] ? [i] : []));
    for (let k = 0; k < good.length && good.length > 3; k++) {
      const [a, b] = [good[k], good[(k + 1) % good.length]];
      if ((moved[b][0] - moved[a][0]) * (points[b][0] - points[a][0]) + (moved[b][1] - moved[a][1]) * (points[b][1] - points[a][1]) > -1e-7) continue;
      right[reach[a] > reach[b] ? a : b] = false;
      again = true;
      break;
    }
  }
  // The corners between two good ones come together where the lines from those two meet.
  const meeting = (a, b) => {
    const [p, q] = [moved[a], moved[b]];
    const [n, m] = [outwards(points[a], next(a, 1)), outwards(next(b, -1), points[b])];
    const cross = n[0] * m[1] - n[1] * m[0];
    if (Math.abs(cross) < 1e-6) return null;
    const t = ((q[0] - p[0]) * m[0] + (q[1] - p[1]) * m[1]) / cross;
    const place = [p[0] - n[1] * t, p[1] + n[0] * t];
    return fits(place, 0.9) ? place : null;
  };
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  return moved.map((p, i) => {
    if (right[i]) return p;
    let [a, b] = [i, i];
    while (!right[a]) a = (a - 1 + count) % count;
    while (!right[b]) b = (b + 1) % count;
    return meeting(a, b) ?? (far(moved[a], points[i]) <= far(moved[b], points[i]) ? moved[a] : moved[b]);
  });
}

/** Whether a shape stands on a flat sill. */
export const hasSill = (shape) => shape !== 'round' && shape !== 'slit';

/** The same for the part of a shape on one side, or for any other that has no gaps from left to right: { y0, a0, b0, y1, a1, b1 }. */
export function rowsOf(points) {
  const ys = [...new Set(points.map((p) => Math.round(p[1] * 1e6) / 1e6))].sort((a, b) => a - b);
  return ys.slice(1).flatMap((y1, i) => {
    const y0 = ys[i];
    if (y1 - y0 < 1e-5) return [];
    const middle = (y0 + y1) / 2;
    const sides = points.flatMap((p, k) => {
      const q = points[(k + 1) % points.length];
      if (p[1] > middle === q[1] > middle) return [];
      const at = (y) => p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
      return [[at(middle), at(y0), at(y1)]];
    }).sort((a, b) => a[0] - b[0]);
    if (sides.length < 2) return [];
    const [left, right] = [sides[0], sides.at(-1)];
    return [{ y0, a0: left[1], b0: right[1], y1, a1: left[2], b1: right[2] }];
  });
}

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
