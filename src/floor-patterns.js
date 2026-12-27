// The patterns of floors. Each one fills a rectangle [x0, y0, x1, y1] with pieces, which bulge outwards everywhere.
// A piece always has the same place and the same look on the land, however large the room around it is.
import { clip, clipToRectangle, rectangle, soften } from './polygons.js';

const FULL = Math.PI * 2;
const DOWN = [0, 1];

/** A random number from 0 to 1 that belongs to three whole numbers. */
export function chance(i, j = 0, k = 0) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1442695041) + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const box = (x, y, w, h) => rectangle(x, y, x + w, y + h);
const turned = (shape, angle) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return shape.map(([x, y]) => [x * c - y * s, x * s + y * c]);
};
const moved = (shape, dx, dy) => shape.map(([x, y]) => [x + dx, y + dy]);
const oval = (x, y, rx, ry, count) => Array.from({ length: count }, (_, i) => [x + Math.cos((i / count) * FULL) * rx, y + Math.sin((i / count) * FULL) * ry]);
const mod = (a, b) => ((a % b) + b) % b;

/** Calls use(i, j) for every square of a grid that touches the area. */
function overGrid([x0, y0, x1, y1], width, height, use, more = 0) {
  for (let j = Math.floor(y0 / height) - more; j * height < y1 + more * height; j++) {
    for (let i = Math.floor(x0 / width) - more; i * width < x1 + more * width; i++) use(i, j);
  }
}

/** Uneven strips next to each other, as (number, from, to). sway is how much their size differs, up to 1. */
function strips(from, to, size, sway, seed, use) {
  const line = (k) => (k + (chance(k, seed, 77) - 0.5) * sway) * size;
  for (let k = Math.floor(from / size) - 1; line(k) < to; k++) if (line(k + 1) > from) use(k, line(k), line(k + 1));
}

/** Cells that fit together like natural stones, each with room for a joint around it. */
function naturalCells([x0, y0, x1, y1], { size, skip, gap, wander }, use) {
  const seeds = new Map();
  const seedOf = (c, r) => {
    const key = c * 100003 + r;
    if (!seeds.has(key)) {
      seeds.set(key, chance(c, r, 3) < skip ? null : [(c + 0.5 + (r & 1 ? 0.25 : -0.25) + (chance(c, r, 1) - 0.5) * wander) * size, (r + 0.5 + (chance(c, r, 2) - 0.5) * wander) * size]);
    }
    return seeds.get(key);
  };
  overGrid([x0, y0, x1, y1], size, size, (c, r) => {
    const seed = seedOf(c, r);
    if (!seed) return;
    let cell = rectangle(seed[0] - size * 2, seed[1] - size * 2, seed[0] + size * 2, seed[1] + size * 2);
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const other = i || j ? seedOf(c + i, r + j) : null;
        if (!other) continue;
        const [nx, ny] = [other[0] - seed[0], other[1] - seed[1]];
        cell = clip(cell, nx, ny, (nx * (other[0] + seed[0]) + ny * (other[1] + seed[1])) / 2 - (gap / 2) * Math.hypot(nx, ny));
      }
    }
    if (cell.length > 2) use(cell, c, r);
  }, 1);
}

// What a pattern hands out for every piece. at is what its colour and its little differences come from.
//   shape, at, grain   the corners, up to three whole numbers, and the direction of the wood
//   part               which colour of the palette: 0 is the main one
//   gap, bevel, dome   the joint around it, a worn edge, or the height of a rounded stone
//   lift, shade, tint  a little higher or darker than the rest, or a colour of its own
//   thin               too small to need sides; whole: kept or left out, but never cut
const herringbone = (area, add, { width, long, split = 1, look }) => {
  overGrid(area, width, width, (i, j) => {
    const step = mod(i - j, 2 * long);
    if (step !== 0 && step !== 2 * long - 1) return;
    for (let k = 0; k < split; k++) {
      const thin = width / split;
      if (step === 0) add({ ...look, shape: box(i * width, j * width + k * thin, long * width, thin), at: [i, j, k] });
      else add({ ...look, shape: box(i * width + k * thin, j * width, thin, long * width), at: [i, j, k + 8], grain: DOWN });
    }
  }, long);
};
const basket = (area, add, { size, count, look }) => overGrid(area, size, size, (i, j) => {
  for (let k = 0; k < count; k++) {
    if ((i + j) & 1) add({ ...look, shape: box(i * size, j * size + (k * size) / count, size, size / count), at: [i, j, k] });
    else add({ ...look, shape: box(i * size + (k * size) / count, j * size, size / count, size), at: [i, j, k], grain: DOWN });
  }
});
const bond = (area, add, { long, wide, look }) => overGrid(area, long, wide, (i, j) => {
  add({ ...look, shape: box((i + (j & 1) / 2) * long, j * wide, long, wide), at: [i, j] });
}, 1);
const squares = (area, add, { size, two = false, look }) => overGrid(area, size, size, (i, j) => {
  add({ ...look, shape: box(i * size, j * size, size, size), at: [i, j], grain: (i + j) & 1 ? undefined : DOWN, part: two ? (i + j) & 1 : 0 });
});
const boards = ([x0, y0, x1, y1], add, { wide, sway }) => strips(y0, y1, wide, sway, 5, (row, low, high) => {
  const shift = chance(row, 9) * 2.3;
  strips(x0 - shift, x1 - shift, 2.3, 0.5, row * 31 + 11, (k, from, to) => add({ shape: rectangle(from + shift, low, to + shift, high), at: [row, k], gap: 0.006, uneven: 0.002 }));
});

const PARQUET = { gap: 0.004 };
const BRICK = { gap: 0.01, bevel: 0.006, uneven: 0.004 };
const SLAB = { gap: 0.012, bevel: 0.006, uneven: 0.004 };
const GLAZED = { gap: 0.008, bevel: 0.004 };

/** One square of the parquet of Versailles: a frame with a lattice of slanted slats inside. */
const versailles = (() => {
  const [size, frame, step, slat] = [1, 0.085, 0.235, 0.075];
  const pieces = [
    { shape: box(0, 0, size, frame) }, { shape: box(0, size - frame, size, frame) },
    { shape: box(0, frame, frame, size - 2 * frame), grain: DOWN }, { shape: box(size - frame, frame, frame, size - 2 * frame), grain: DOWN },
  ];
  for (let u = -4; u < 4; u++) {
    for (let v = -4; v < 4; v++) {
      const odd = (u + v) & 1;
      const [x, y] = [u * step, v * step];
      for (const [shape, along] of [
        [box(x + slat, y + slat, step - slat, step - slat), odd ? 0 : 1],
        [odd ? box(x + slat, y, step - slat, slat) : box(x, y, step + slat, slat), 0],
        [odd ? box(x, y, slat, step + slat) : box(x, y + slat, slat, step - slat), 1],
      ]) {
        const inside = clipToRectangle(moved(turned(shape, Math.PI / 4), size / 2, size / 2 - slat * 0.7), frame, frame, size - frame, size - frame);
        if (inside.length > 2) pieces.push({ shape: inside, grain: turned([[1 - along, along]], Math.PI / 4)[0] });
      }
    }
  }
  return pieces;
})();

/** The two medieval tiles: a flower, and arcs that make rings with the tiles beside it. Measured from the middle of a tile of size 1. */
const inlays = (() => {
  const flower = [turned(box(-0.075, -0.075, 0.15, 0.15), Math.PI / 4)];
  const rings = [];
  for (let k = 0; k < 4; k++) {
    const angle = (k * Math.PI) / 2;
    flower.push(turned(oval(0.2, 0, 0.13, 0.13, 10), angle), turned([[0.33, 0.33], [0.46, 0.4], [0.46, 0.46], [0.4, 0.46]], angle));
    rings.push(turned([[0, 0.04], [0.055, 0.15], [0, 0.27], [-0.055, 0.15]], angle));
    for (const [near, far] of [[0.3, 0.37], [0.13, 0.18]]) {
      for (let q = 0; q < 4; q++) {
        const [a, b] = [(q * Math.PI) / 8, ((q + 1) * Math.PI) / 8];
        rings.push(turned([[near, a], [far, a], [far, b], [near, b]].map(([r, t]) => [-0.47 + Math.cos(t) * r, -0.47 + Math.sin(t) * r]), angle));
      }
    }
  }
  return [flower, rings];
})();

/** Rings of pebbles, set on edge, that fill a square of size 1.1 around the middle. */
const pebbles = (() => {
  const [half, pieces] = [0.55, []];
  for (let ring = 0; ring < 13; ring++) {
    const radius = ring * 0.062;
    const count = Math.max(1, Math.round((radius * FULL) / 0.052));
    for (let q = 0; q < count; q++) {
      const angle = (q / count) * FULL + ring * 0.4;
      const [x, y] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      if (Math.max(Math.abs(x), Math.abs(y)) > half - 0.02) continue;
      pieces.push({ shape: moved(turned(oval(0, 0, 0.029, 0.022, 7), angle), x, y), part: ring % 4 === 3 || ring === 0 ? 1 : ring > 9 ? q & 1 : 0 });
    }
  }
  return pieces;
})();

/** A round inlay with stars, of radius 1. */
const rosette = (() => {
  const pieces = [];
  const spot = (turn, radius) => [Math.cos(turn * FULL) * radius, Math.sin(turn * FULL) * radius];
  const ring = (near, far, count, partOf) => {
    for (let i = 0; i < count; i++) {
      const [a, m, b] = [i / count, (i + 0.5) / count, (i + 1) / count];
      pieces.push({ shape: [spot(a, near), spot(a, far), spot(m, far), spot(b, far), spot(b, near)], part: partOf(i) });
    }
  };
  const points = (near, far, count, inner, outer) => {
    for (let i = 0; i < count; i++) {
      pieces.push({ shape: [spot(i / count, near), spot((i + 0.5) / count, far), spot((i + 1) / count, near)], part: inner });
      pieces.push({ shape: [spot((i + 0.5) / count, far), spot((i + 1) / count, near), spot((i + 1.5) / count, far)], part: outer });
    }
  };
  pieces.push({ shape: oval(0, 0, 0.16, 0.16, 28), part: 2 });
  ring(0.165, 0.23, 16, () => 1);
  points(0.235, 0.475, 12, 2, 0);
  ring(0.48, 0.535, 24, (i) => (i & 1 ? 1 : 3));
  points(0.54, 0.78, 24, 3, 0);
  ring(0.785, 0.86, 48, (i) => (i & 1 ? 1 : 2));
  ring(0.865, 1, 12, () => 0);
  return pieces;
})();

const SCALE = 0.22;
/** A fish scale in slats: its round top, and below it the two scales that lie over it. */
const scale = (() => {
  const [r, count] = [SCALE * 0.5, 8];
  const top = (x) => Math.sqrt(Math.max(0, r * r - x * x));
  const foot = (x) => top(Math.abs(x) - r) - r;
  const at = (i) => (i / count - 0.5) * SCALE * 0.97;
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [at(i), at(i + 1)];
    return [[a, foot(a) + 0.003], [b, foot(b) + 0.003], [b, Math.max(foot(b) + 0.0031, top(b) - 0.003)], [a, Math.max(foot(a) + 0.0031, top(a) - 0.003)]];
  });
})();

/**
 * tilt turns the whole pattern, centred puts its middle in the middle of the room, and view is how many
 * metres of it a picture shows.
 */
export const PATTERNS = {
  boards: { view: 1.9, draw: (area, add) => boards(area, add, { wide: 0.2, sway: 0 }) },
  wide: { view: 2.4, draw: (area, add) => boards(area, add, { wide: 0.32, sway: 0.5 }) },
  diagonal: { view: 1.9, tilt: Math.PI / 4, draw: (area, add) => boards(area, add, { wide: 0.2, sway: 0 }) },
  rounds: {
    view: 1.5,
    draw: (area, add) => naturalCells(area, { size: 0.34, skip: 0.06, gap: 0.03, wander: 0.55 }, (cell, c, r) => {
      const slice = soften(cell, 2);
      const [x, y] = [0, 1].map((k) => slice.reduce((sum, p) => sum + p[k], 0) / slice.length);
      // Bark, and then the rings of the tree.
      [1, 0.93, 0.78, 0.75, 0.6, 0.57, 0.42, 0.39, 0.24, 0.21, 0.1].forEach((size, i) => add({
        shape: slice.map((p) => [x + (p[0] - x) * size, y + (p[1] - y) * size]), at: [c, r], gap: 0, seam: i === 0, whole: true, thin: i > 0,
        lift: i * 0.0005, shade: i === 0 ? 0.5 : i & 1 ? 1.08 - i * 0.02 : 0.68,
      }));
    }),
  },
  herringbone: { view: 1.5, tilt: Math.PI / 4, draw: (area, add) => herringbone(area, add, { width: 0.1, long: 5, look: PARQUET }) },
  double: { view: 1.8, tilt: Math.PI / 4, draw: (area, add) => herringbone(area, add, { width: 0.16, long: 3, split: 2, look: PARQUET }) },
  chevron: {
    view: 1.6,
    draw: ([x0, y0, x1, y1], add) => {
      const [wide, high, rise] = [0.42, 0.11, 0.336];
      const long = Math.hypot(wide, rise);
      overGrid([x0, y0 - rise - high, x1, y1], wide, high, (i, j) => {
        const [left, right] = i & 1 ? [0, rise] : [rise, 0];
        const [x, y] = [i * wide, j * high];
        add({ ...PARQUET, shape: [[x, y + left], [x + wide, y + right], [x + wide, y + right + high], [x, y + left + high]], at: [i, j], grain: [wide / long, (right - left) / long] });
      });
    },
  },
  basket: { view: 1.6, draw: (area, add) => basket(area, add, { size: 0.4, count: 4, look: PARQUET }) },
  bond: { view: 1.6, draw: (area, add) => bond(area, add, { long: 0.5, wide: 0.1, look: PARQUET }) },
  checker: { view: 1.8, draw: (area, add) => squares(area, add, { size: 0.3, two: true, look: PARQUET }) },
  versailles: {
    view: 1.5, centred: true,
    draw: (area, add) => overGrid(area, 1, 1, (i, j) => versailles.forEach(({ shape, grain }, k) => add({ ...PARQUET, shape: moved(shape, i, j), grain, at: [i, j, k] }))),
  },
  chantilly: {
    view: 1.4, centred: true,
    draw: (area, add) => {
      const [size, frame, inner] = [0.9, 0.09, 0.315];
      const field = inner / 4;
      overGrid(area, size, size, (i, j) => {
        let k = 0;
        const lay = (x, y, w, h, grain) => add({ ...PARQUET, shape: box(i * size + x, j * size + y, w, h), grain, at: [i, j, k++] });
        const middle = frame + inner;
        lay(0, 0, size, frame);
        lay(0, size - frame, size, frame);
        lay(0, frame, frame, size - 2 * frame, DOWN);
        lay(size - frame, frame, frame, size - 2 * frame, DOWN);
        lay(frame, middle, size - 2 * frame, frame);
        lay(middle, frame, frame, inner, DOWN);
        lay(middle, middle + frame, frame, inner, DOWN);
        for (const [x, y, flat] of [[frame, frame, false], [middle + frame, frame, true], [frame, middle + frame, true], [middle + frame, middle + frame, false]]) {
          for (let q = 0; q < 4; q++) {
            if (flat) lay(x, y + q * field, inner, field);
            else lay(x + q * field, y, field, inner, DOWN);
          }
        }
      });
    },
  },

  flags: {
    view: 2.4,
    draw: ([x0, y0, x1, y1], add) => strips(y0, y1, 0.56, 0.4, 21, (row, low, high) => strips(x0, x1, 0.76, 0.6, row * 17 + 3, (k, from, to) => {
      const look = { gap: 0.02, bevel: 0.01, uneven: 0.007 };
      const cut = chance(row, k, 4) < 0.25 ? (low + high) / 2 : null;
      add({ ...look, shape: rectangle(from, low, to, cut ?? high), at: [row, k] });
      if (cut) add({ ...look, shape: rectangle(from, cut, to, high), at: [row, k, 1] });
    })),
  },
  slabs: { view: 2.2, draw: (area, add) => squares(area, add, { size: 0.5, look: SLAB }) },
  diamond: { view: 2.2, tilt: Math.PI / 4, draw: (area, add) => squares(area, add, { size: 0.42, look: SLAB }) },
  chequer: { view: 2.2, draw: (area, add) => squares(area, add, { size: 0.42, two: true, look: { gap: 0.006 } }) },
  crazy: {
    view: 2.2,
    draw: (area, add) => naturalCells(area, { size: 0.48, skip: 0.18, gap: 0.03, wander: 0.8 }, (cell, c, r) => add({ shape: soften(cell, 1, 0.1), at: [c, r], gap: 0, bevel: 0.012, uneven: 0.007 })),
  },
  cobbles: {
    view: 1.2,
    draw: (area, add) => naturalCells(area, { size: 0.16, skip: 0.06, gap: 0.012, wander: 0.6 }, (cell, c, r) => add({ shape: soften(cell, 1), at: [c, r], gap: 0, dome: 0.035, whole: true })),
  },
  pebbles: {
    view: 1.5, centred: true,
    draw: ([x0, y0, x1, y1], add) => overGrid([x0 + 0.55, y0 + 0.55, x1 + 0.55, y1 + 0.55], 1.1, 1.1, (i, j) => pebbles.forEach(({ shape, part }, k) => add({ shape: moved(shape, i * 1.1, j * 1.1), part, at: [i, j, k], gap: 0, dome: 0.012, whole: true }))),
  },
  bricks: { view: 1.2, draw: (area, add) => bond(area, add, { long: 0.24, wide: 0.115, look: BRICK }) },
  'brick-herringbone': { view: 1.2, draw: (area, add) => herringbone(area, add, { width: 0.115, long: 2, look: BRICK }) },
  'brick-basket': { view: 1.2, draw: (area, add) => basket(area, add, { size: 0.24, count: 2, look: BRICK }) },
  rosette: {
    view: 3.2, centred: true,
    draw: (area, add, { radius }) => {
      squares(area, add, { size: 0.42, look: { gap: 0.006 } });
      add({ shape: oval(0, 0, radius * 1.012, radius * 1.012, 48), at: [0, 0, 98], tint: '#8d8371', lift: 0.002, gap: 0 });
      rosette.forEach(({ shape, part }, k) => add({ shape: shape.map(([x, y]) => [x * radius, y * radius]), part, at: [k, 0, 99], gap: 0.003, lift: 0.004, thin: true }));
    },
  },

  tiles: { view: 1.4, draw: (area, add) => squares(area, add, { size: 0.2, look: GLAZED }) },
  hexagon: {
    view: 1.4,
    draw: (area, add) => {
      const side = 0.115;
      const wide = side * Math.sqrt(3);
      const shape = Array.from({ length: 6 }, (_, k) => [side * Math.sin((k * Math.PI) / 3), side * Math.cos((k * Math.PI) / 3)]);
      overGrid(area, wide, side * 1.5, (i, j) => add({ ...GLAZED, shape: moved(shape, (i + (j & 1) / 2) * wide, j * side * 1.5), at: [i, j] }), 1);
    },
  },
  octagon: {
    view: 1.4,
    draw: (area, add) => {
      const [s, c] = [0.26, 0.075];
      const eight = [[c, 0], [s - c, 0], [s, c], [s, s - c], [s - c, s], [c, s], [0, s - c], [0, c]];
      overGrid(area, s, s, (i, j) => {
        add({ shape: moved(eight, i * s, j * s), at: [i, j], gap: 0.007 });
        add({ shape: moved([[-c, 0], [0, -c], [c, 0], [0, c]], i * s, j * s), at: [i, j, 1], part: 1, gap: 0.007 });
      }, 1);
    },
  },
  star: {
    view: 1.4,
    draw: (area, add) => {
      const size = 0.3;
      const spot = (turn, radius) => [Math.cos(turn) * radius, Math.sin(turn) * radius];
      const points = Array.from({ length: 8 }, (_, k) => {
        const angle = (k * Math.PI) / 4;
        return [[0, 0], spot(angle - Math.PI / 8, size * 0.373), spot(angle, size * 0.49), spot(angle + Math.PI / 8, size * 0.373)];
      });
      overGrid(area, size, size, (i, j) => {
        add({ shape: box(i * size, j * size, size, size), at: [i, j], part: 1, gap: 0, lift: -0.0025, thin: true });
        points.forEach((shape) => add({ shape: moved(shape, i * size, j * size), at: [i, j, 1], gap: 0 }));
      }, 1);
    },
  },
  inlaid: {
    view: 1.3,
    draw: (area, add) => {
      const size = 0.24;
      overGrid(area, size, size, (i, j) => {
        add({ shape: box(i * size, j * size, size, size), at: [i, j], gap: 0.007 });
        for (const shape of inlays[(i + j) & 1]) add({ shape: shape.map(([x, y]) => [(i + 0.5 + x) * size, (j + 0.5 + y) * size]), at: [i, j, 1], part: 1, gap: 0, lift: 0.002, thin: true, seam: false });
      });
    },
  },
  mosaic: {
    view: 1.5, centred: true,
    draw: (area, add) => overGrid(area, 0.05, 0.05, (i, j) => {
      const [u, v] = [Math.abs(mod(i, 20) - 9.5), Math.abs(mod(j, 20) - 9.5)];
      const [far, edge] = [u + v, Math.max(u, v)];
      const part = edge > 9 ? 1 : far < 3 ? 2 : far < 5 ? 0 : far < 7 ? 1 : far > 14 ? 3 : 0;
      add({ shape: box(i * 0.05, j * 0.05, 0.05, 0.05), at: [i, j], part, gap: 0.006, thin: true, seam: (i & 3) === 0 && (j & 3) === 0 });
    }),
  },
  scales: {
    view: 1.3,
    draw: (area, add) => overGrid(area, SCALE, SCALE / 2, (i, j) => scale.forEach((slat, k) => add({
      shape: moved(slat, (i + (j & 1) / 2) * SCALE, (j * SCALE) / 2), at: [i, j], gap: 0, seam: k === 3, thin: true,
    })), 1),
  },
};

/** The colour of a piece, a little different from its neighbours. */
export function tintOf({ at, part = 0, tint }, palette) {
  const tints = palette[part];
  return { tint: tint ?? tints[Math.floor(chance(at[0], at[1], (at[2] ?? 0) + 200) * tints.length)], light: 0.94 + chance(at[0], at[1], (at[2] ?? 0) + 400) * 0.12 };
}
