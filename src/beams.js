// Timber beams laid over any wall in a pattern. Each pattern is a small drawing of lines, and the
// settings panel draws its icon from the same lines.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { FINISHES, fade } from './finishes.js';
import { clipToRectangle, cutShape } from './polygons.js';
import { createRandom } from './random.js';
import { ledge } from './surface.js';

const THIN = 0.1;
const WIDE = 0.14;

/** Evenly spaced places from 0 to the full length, about step apart. */
function places(length, step) {
  const count = Math.max(1, Math.round(length / step));
  return Array.from({ length: count + 1 }, (_, i) => (i * length) / count);
}

/** Calls draw(left, right, number) for every bay between neighbouring posts. */
const bays = (posts, draw) => posts.slice(1).flatMap((right, i) => draw(posts[i], right, i));

const line = (x0, y0, x1, y1, width = THIN) => ({ points: [[x0, y0], [x1, y1]], width });
const post = (x, y0, y1, width = WIDE) => ({ ...line(x, y0, x, y1, width), level: 2 });
const rail = (y, x0, x1, width = THIN) => ({ ...line(x0, y, x1, y, width), level: 1 });

/** A bent beam. bend moves its middle sideways, as a share of its length. */
function curve(x0, y0, x1, y1, bend, width = THIN) {
  const points = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const side = 4 * t * (1 - t) * bend;
    points.push([x0 + (x1 - x0) * t - (y1 - y0) * side, y0 + (y1 - y0) * t + (x1 - x0) * side]);
  }
  return { points, width };
}

// w and h are the width and height to fill, in metres.
const PATTERNS = {
  weaver: (w, h) => {
    const posts = places(w, 0.62);
    const rails = [h * 0.36, h * 0.69];
    return [
      ...posts.map((x) => post(x, 0, h, 0.12)),
      ...rails.map((y) => rail(y, 0, w)),
      ...bays(posts, (a, b, i) => (i % 4 === 0 && posts[i + 2] ? [line(a, 0, posts[i + 2], h, 0.12)] : i % 4 === 2 && posts[i + 2] ? [line(a, h, posts[i + 2], 0, 0.12)] : [])),
    ];
  },
  studs: (w, h) => [...places(w, 0.4).map((x) => post(x, 0, h, 0.12)), rail(h * 0.5, 0, w)],
  square: (w, h) => [...places(w, 0.92).map((x) => post(x, 0, h)), rail(h / 3, 0, w), rail((h * 2) / 3, 0, w)],
  braced: (w, h) => {
    const posts = places(w, 1.15);
    return [
      ...posts.map((x) => post(x, 0, h)),
      rail(h * 0.55, 0, w),
      ...bays(posts, (a, b, i) => (i % 2 ? [line(a, h * 0.55, b, 0)] : [line(a, 0, b, h * 0.55), post((a + b) / 2, h * 0.55, h, THIN)])),
    ];
  },
  crosses: (w, h) => {
    const posts = places(w, 1.15);
    return [
      ...posts.map((x) => post(x, 0, h)),
      rail(h * 0.42, 0, w),
      ...bays(posts, (a, b) => [line(a, 0, b, h * 0.42), line(a, h * 0.42, b, 0), post((a + b) / 2, h * 0.42, h, THIN)]),
    ];
  },
  arched: (w, h) => {
    const posts = places(w, 1.6);
    return [
      ...posts.map((x) => post(x, 0, h)),
      rail(h * 0.4, 0, w),
      ...bays(posts, (a, b) => {
        const m = (a + b) / 2;
        return [post(m, 0, h, THIN), curve(a, h * 0.4, m, h, 0.16), curve(b, h * 0.4, m, h, -0.16), curve(a, h * 0.4, m, 0, -0.16), curve(b, h * 0.4, m, 0, 0.16)];
      }),
    ];
  },
  chevron: (w, h) => {
    const posts = places(w, 1);
    const steps = places(h + 0.9, 0.42);
    return [
      ...posts.map((x) => post(x, 0, h)),
      ...bays(posts, (a, b, i) => steps.map((y) => (i % 2 ? line(a, y, b, y - 0.9) : line(a, y - 0.9, b, y)))),
    ];
  },
  diamonds: (w, h) => {
    const posts = places(w, 1.05);
    return [
      ...posts.map((x) => post(x, 0, h)),
      rail(h / 2, 0, w),
      ...bays(posts, (a, b) => [0, h / 2].flatMap((y) => {
        const [mx, my, top] = [(a + b) / 2, y + h / 4, y + h / 2];
        return [line(a, my, mx, y), line(mx, y, b, my), line(b, my, mx, top), line(mx, top, a, my)];
      })),
    ];
  },
  lattice: (w, h) => places(w + h, 0.62).flatMap((x) => [line(x - h, 0, x, h, 0.08), { ...line(x - h, h, x, 0, 0.08), level: 1 }]),
  fan: (w, h) => {
    const posts = places(w, 1.6);
    return [
      ...posts.map((x) => post(x, 0, h)),
      rail(h * 0.52, 0, w),
      ...bays(posts, (a, b) => {
        const [m, half, y] = [(a + b) / 2, (b - a) / 2, h * 0.52];
        return [
          ...[0.2, 0.38, 0.62, 0.8].map((t) => {
            // Each ray runs until it meets the post or the rail.
            const [dx, dy] = [-Math.cos(Math.PI * t), Math.sin(Math.PI * t)];
            const reach = Math.min(half / Math.abs(dx), y / dy);
            return line(m, 0, m + dx * reach, dy * reach, 0.08);
          }),
          post(m, 0, y, 0.08), line(a, y, m, h), line(b, y, m, h),
        ];
      }),
    ];
  },
  curved: (w, h) => {
    const posts = places(w, 0.95);
    const rows = places(h, 0.95);
    return [
      ...posts.map((x) => post(x, 0, h, 0.12)),
      ...rows.slice(1, -1).map((y) => rail(y, 0, w, 0.12)),
      ...bays(posts, (a, b) => bays(rows, (c, d) => {
        const [mx, my] = [(a + b) / 2, (c + d) / 2];
        return [curve(a, my, mx, c, 0.2, 0.08), curve(mx, c, b, my, 0.2, 0.08), curve(b, my, mx, d, 0.2, 0.08), curve(mx, d, a, my, 0.2, 0.08)];
      })),
    ];
  },
};

/** The lines of a pattern, with the sill, top rail and corner posts that hold it together. */
export function beamLines(pattern, w, h) {
  return [
    ...PATTERNS[pattern](w, h),
    { ...line(0, WIDE / 2, w, WIDE / 2, WIDE), level: 3 },
    { ...line(0, h - 0.05, w, h - 0.05, THIN), level: 3 },
    { ...line(WIDE / 2, 0, WIDE / 2, h, WIDE + 0.04), level: 4 },
    { ...line(w - WIDE / 2, 0, w - WIDE / 2, h, WIDE + 0.04), level: 4 },
  ];
}

export function buildBeams(wall, materials, onShape) {
  const { length, thickness, finish } = wall;
  const wood = FINISHES.wood.types.find((t) => t.id === finish.beamWood);
  const top = ledge(wall).y;
  const random = createRandom(27);
  const boxes = createBoxes();
  // Beams stop at the outside of door and window frames.
  const frames = wall.openings.map(({ x, y, width, height }) => ({ x: x - 0.05, y: y - 0.06, width: width + 0.1, height: height + 0.13 }));

  beamLines(finish.beams, length, top).forEach(({ points, width, level = 0 }, number) => {
    const tint = fade(wood.tints[Math.floor(random() * wood.tints.length)], finish, random());
    const offset = random() * 10;
    // Crossing beams lie at slightly different depths, so one always passes in front of the other.
    const out = thickness / 2 + 0.045 + level * 0.003 + (number % 9) * 0.0003;
    points.slice(1).forEach((b, i) => {
      const a = points[i];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const [sx, sy] = [(-along[1] * width) / 2, (along[0] * width) / 2];
      // Pieces of a bent beam overlap a little, which closes the outside of the bend.
      const [ex, ey] = points.length > 2 ? [along[0] * width * 0.06, along[1] * width * 0.06] : [0, 0];
      const shape = clipToRectangle([
        [a[0] - ex + sx, a[1] - ey + sy], [a[0] - ex - sx, a[1] - ey - sy],
        [b[0] + ex - sx, b[1] + ey - sy], [b[0] + ex + sx, b[1] + ey + sy],
      ], -0.02, 0, length + 0.02, top);
      if (shape.length < 3) return;
      onShape?.(shape);
      for (const part of cutShape(shape, frames)) {
        const moved = part.map(([x, y]) => [x - length / 2, y]);
        for (const side of [1, -1]) boxes.addPlate(moved, () => out, thickness * 0.3, side, { tint, along, offset });
      }
    });
  });
  return new THREE.Mesh(boxes.build(), materials.forWall({ material: 'wood', type: wood.id, shape: 'vertical', special: finish.special }));
}
