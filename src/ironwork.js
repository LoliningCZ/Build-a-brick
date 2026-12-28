// Everything of metal on a door: hinges, handles, knockers, locks, bolts and star studs.
// Places are measured from the hinge of a leaf. z is the front of the door there. Everything lies flat, except the rings.
import * as THREE from 'three';
import { acrossAt, addKnob, addPiece } from './pieces.js';
import { addRibbon, rod } from './ribbon.js';
import { widen } from './window-shapes.js';

const arc = (cx, cy, rx, ry, from, to, count = 14) => Array.from({ length: count + 1 }, (_, i) => {
  const angle = from + ((to - from) * i) / count;
  return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
});
/** A flat piece of iron of any shape. */
const plate = (iron, points, z, high = 0.012) => addPiece(iron, points, {}, z - 0.004, z + high, { along: [1, 0] });
/** A line that rolls up at its end, starting at [x, y] and growing away from it. way is 1 to roll upwards. */
function scroll([x, y], long, tall, way, forward = 1) {
  const r = Math.min(tall * 0.45, long * 0.42);
  const [cx, cy] = [x + forward * (long - r), y + way * (tall - r)];
  const roll = Array.from({ length: 25 }, (_, i) => {
    const [turn, size] = [(i / 24) * 7.4, r * (1 - 0.74 * (i / 24) ** 0.85)];
    return [cx + forward * size * Math.sin(turn - 0.2), cy - way * size * Math.cos(turn - 0.2)];
  });
  const [bx, by] = roll[0];
  const stem = Array.from({ length: 6 }, (_, i) => {
    const t = i / 6;
    return [x + (bx - x) * t, y + (by - y) * t ** 1.8];
  });
  return [...stem, ...roll];
}

const HINGES = {
  plain(iron, { x, y, reach, z, nails }) {
    const half = 0.025;
    plate(iron, [[x, y - half], [x + reach, y - half], [x + reach, y + half], [x, y + half]], z);
    if (!nails) return;
    const count = Math.max(1, Math.round(reach / 0.24));
    for (let i = 0; i < count; i++) addKnob(iron, x + ((i + 0.5) * reach) / count, y, z + 0.012, 0.02, 0.014, { sides: 8 });
  },
  strap(iron, { x, y, reach, z }) {
    const tip = Math.min(0.11, reach * 0.3);
    const k = Math.min(1, reach / 0.3);
    plate(iron, [[0, -0.031], [reach - tip, -0.019], [reach - tip, -0.045], [reach - tip * 0.55, -0.028], [reach, 0], [reach - tip * 0.55, 0.028], [reach - tip, 0.045], [reach - tip, 0.019], [0, 0.031]].map(([u, v]) => [x + u, y + v * k]), z);
    const count = Math.max(2, Math.round((reach - tip) / 0.14));
    for (let i = 0; i < count; i++) addKnob(iron, x + ((i + 0.5) * (reach - tip)) / count, y, z + 0.012, 0.0115 * k, 0.009, { sides: 8 });
  },
  c(iron, { x, y, reach, room, z }) {
    const r = Math.min(room, reach * 0.62, 0.26);
    plate(iron, [[0, -0.022], [reach, -0.016], [reach, 0.016], [0, 0.022]].map(([u, v]) => [x + u, y + v]), z);
    const wide = reach * 0.66;
    addRibbon(iron, arc(x + wide + 0.018, y, wide, r, Math.PI / 2 - 0.05, Math.PI * 1.5 + 0.05, 22), [[-0.017, z - 0.004], [0.017, z - 0.004], [0.012, z + 0.017], [-0.012, z + 0.017]]);
    for (const way of [1, -1]) addKnob(iron, x + wide + 0.02, y + way * r, z, 0.03, 0.024);
    addKnob(iron, x + reach, y, z, 0.034, 0.026);
    for (const t of [0.35, 0.7]) addKnob(iron, x + reach * t, y, z + 0.012, 0.012, 0.009, { sides: 8 });
  },
  scroll(iron, { x, y, reach, room, z }) {
    plate(iron, [[0, -0.02], [reach, -0.012], [reach, 0.012], [0, 0.02]].map(([u, v]) => [x + u, y + v]), z);
    const tall = Math.min(room, reach * 0.36, 0.15);
    const bar = rod(0.0095, z + 0.006);
    for (const [from, long] of [[0.04, 0.42], [0.46, 0.42]]) for (const way of [1, -1]) addRibbon(iron, scroll([x + reach * from, y + way * 0.008], reach * long, tall * (from > 0.1 ? 0.82 : 1), way), bar);
    addKnob(iron, x + reach, y, z, 0.027, 0.022);
  },
  cockerel(iron, { x, y, reach, room, z }) {
    // Two curved wings that end in a small head, like a pair of birds back to back.
    const tall = Math.min(room, 0.2);
    const wide = Math.min(reach, 0.2);
    for (const way of [1, -1]) {
      const wing = [[0, 0.004], [0.3, 0.004], [0.44, 0.22], [0.52, 0.5], [0.72, 0.68], [1, 0.72], [0.98, 0.86], [0.8, 0.98], [0.52, 1], [0.28, 0.86], [0.12, 0.55], [0, 0.42]].map(([u, v]) => [x + u * wide, y + way * v * tall]);
      plate(iron, way > 0 ? wing : wing.reverse(), z);
      for (const [u, v] of [[0.14, 0.16], [0.34, 0.6], [0.66, 0.84]]) addKnob(iron, x + u * wide, y + way * v * tall, z + 0.012, 0.0095, 0.008, { sides: 8 });
    }
  },
};

/** Whether a round thing at (x, y) stays clear of rectangles, given as [x0, y0, x1, y1]. */
const clearOf = (taken) => (x, y, r) => !taken.some(([x0, y0, x1, y1]) => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1);

/** The heights of the battens and hinges on a leaf. The lowest and highest are as far apart as its side is upright. */
export function rowsFor({ outline, height, isGate, shape }) {
  const inset = Math.min(isGate ? 0.36 : 0.32, height * 0.2);
  let [low, high] = [inset, height - inset];
  const start = acrossAt(outline, height * 0.3)?.[0] ?? 0;
  const steep = (y) => shape !== 'leaning' && (acrossAt(outline, y)?.[0] ?? 9) - start > 0.02;
  while (low < height * 0.3 && steep(low)) low += 0.02;
  while (high > height * 0.5 && steep(high + 0.07)) high -= 0.02;
  const count = Math.max(1, Math.round((high - low) / 0.95));
  return Array.from({ length: count + 1 }, (_, i) => low + ((high - low) * i) / count);
}

/**
 * Works out where all metal goes on a leaf, before anything is built. panes are the outlines of its glass.
 * Returns { hinges, handles, taken }, where taken are the places that nails have to stay out of.
 */
export function planIron(look, leaf, panes) {
  const { outline, width, height, rows, isGate, last } = leaf;
  const glass = panes.map((points) => {
    const [xs, ys] = [0, 1].map((k) => points.map((p) => p[k]));
    return [Math.min(...xs) - 0.04, Math.min(...ys) - 0.04, Math.max(...xs) + 0.04, Math.max(...ys) + 0.04];
  });
  const taken = [...glass];
  /** The nearest height for a hinge where no glass is in the way, when there is one close by. */
  const besideGlass = (y) => {
    const free = (at) => !glass.some(([, y0, , y1]) => at + 0.04 > y0 && at - 0.04 < y1);
    if (free(y)) return y;
    const start = acrossAt(outline, y)?.[0] ?? 0;
    const near = Array.from({ length: 34 }, (_, i) => y + (i % 2 ? 0.01 : -0.01) * (i + 1)).find((at) => at > 0.08 && at < height - 0.08 && free(at) && (acrossAt(outline, at)?.[0] ?? 9) < start + 0.05);
    return near ?? y;
  };
  const hinges = look.hinge === 'none' ? [] : rows.filter((_, i) => isGate || i === 0 || i === rows.length - 1).flatMap((wanted) => {
    const y = besideGlass(wanted);
    const row = acrossAt(outline, y);
    if (!row) return [];
    const [left, right] = row;
    let reach = (right - left) * (look.hinge === 'plain' ? (isGate ? 0.85 : 0.7) : 0.72);
    if (look.hinge === 'c' || look.hinge === 'scroll') reach = Math.min(reach, 0.75);
    let room = Math.min(0.26, height * 0.13);
    for (const [x0, y0, , y1] of glass) {
      if (y + 0.05 > y0 && y - 0.05 < y1) reach = Math.min(reach, x0 + 0.02 - left);
      else room = Math.min(room, y < y0 ? y0 - y : y - y1);
    }
    // Next to a large pane there is only room for a short one.
    const short = reach < 0.14;
    reach = Math.max(0.035, reach);
    room = Math.max(0.03, Math.min(room, y - 0.03));
    taken.push([left, y - (short || look.hinge === 'plain' || look.hinge === 'strap' ? 0.05 : room + 0.03), left + reach + 0.03, y + (short || look.hinge === 'plain' || look.hinge === 'strap' ? 0.05 : room + 0.03)]);
    return [{ kind: short && look.hinge !== 'cockerel' ? 'plain' : look.hinge, x: left, y, reach, room, nails: isGate }];
  });

  const handles = [];
  const put = (kind, x, y, k, half, tall = half) => {
    handles.push({ kind, x, y, k });
    taken.push([x - half, y - tall, x + half, y + tall]);
  };
  const size = isGate ? 0.085 : 0.055;
  const at = Math.min(1.05, height * 0.48);
  const right = acrossAt(outline, at)?.[1] ?? width;
  /** The place for a handle, or in the middle of the edge when glass comes that close. */
  const near = (r) => {
    const x = right - r - 0.06;
    const beside = glass.filter(([, y0, x1, y1]) => y0 < at + r && y1 > at - r && x1 - 0.04 > x - r);
    return beside.length ? { x: (right + Math.max(...beside.map((g) => g[2] - 0.04))) / 2, k: 0.55 } : { x, k: 1 };
  };
  const spot = near(size);
  if (look.handle.includes('ring')) put('ring', spot.x, at, spot.k, size + 0.01);
  if (look.handle.includes('latch')) put('latch', look.handle.includes('ring') ? spot.x : right - (spot.k < 1 ? right - spot.x : 0.075), look.handle.includes('ring') ? at + 0.26 : at, 1, 0.035, 0.15);
  if (last && look.details.includes('lock')) put('lock', spot.x, at - 0.2, spot.k, 0.045, 0.08);
  if (last && look.details.includes('bolt')) {
    const y = at + (look.handle.includes('ring') && look.handle.includes('latch') ? 0.52 : 0.3);
    const long = Math.min(0.3, width * 0.5);
    put('bolt', (acrossAt(outline, y)?.[1] ?? right) - long / 2 - 0.015, y, long, long / 2, 0.05);
  }

  const inner = widen(outline, -0.03);
  for (const kind of ['lion', 'hand']) {
    if (!look.handle.includes(kind)) continue;
    const y = Math.min(1.5, height * 0.66);
    const wanted = [y, y - 0.3, y + 0.3, ...glass.flatMap((g) => [g[1] - 0.17, g[3] + 0.17])];
    const places = [1, 0.7, 0.5].flatMap((k) => wanted.map((v) => {
      const row = acrossAt(inner, v);
      return row && { x: (row[0] + row[1]) / 2, y: v, k };
    }));
    const r = 0.12;
    const good = places.find((p) => {
      if (!p || p.y < height * 0.25) return false;
      const rowsAt = [p.y - r * p.k * 1.3, p.y + r * p.k].map((v) => acrossAt(inner, v));
      return rowsAt.every((row) => row && row[0] < p.x - r * p.k && row[1] > p.x + r * p.k) && clearOf(taken)(p.x, p.y, r * p.k);
    });
    const { x, y: v, k } = good ?? { x: near(size).x, y: Math.min(at + 0.34, height * 0.7), k: 0.42 };
    put(kind, x, v, k, r * k, r * k * 1.3);
  }
  return { hinges, handles, taken, free: clearOf(taken) };
}

/** A ring that hangs from a nail. It is a mesh of its own, because it is round all over. */
function ringAt(x, y, z, radius, metal, thin = 0.2) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * thin, 8, 24), metal);
  ring.position.set(x, y, z);
  return ring;
}

const HANDLES = {
  ring: (iron, { x, y, k }, z, { metal, side, thick, isGate }) => {
    const radius = (isGate ? 0.085 : 0.055) * k;
    return [z + 0.012, -thick - 0.012].map((at) => ringAt(side * x, y, at, radius, metal));
  },
  latch(iron, { x, y }, z) {
    for (const [v, tall] of [[0.085, 0.04], [-0.085, 0.034]]) addKnob(iron, x, y + v, z, 0.024, 0.01, { tall });
    addRibbon(iron, [[x, y + 0.075], [x, y - 0.075]], rod(0.0105, z + 0.036));
    for (const v of [0.07, -0.07]) addKnob(iron, x, y + v, z, 0.012, 0.042, { sides: 8 });
    // The part to press with your thumb.
    plate(iron, [[-0.017, 0.105], [0.017, 0.105], [0.012, 0.135], [-0.012, 0.135]].map(([u, v]) => [x + u, y + v]), z, 0.03);
  },
  lion(iron, { x, y, k }, z, { metal, side }) {
    for (let i = 0; i < 14; i++) {
      const angle = (i * Math.PI * 2) / 14;
      addKnob(iron, x + 0.07 * k * Math.cos(angle), y + 0.076 * k * Math.sin(angle), z, 0.036 * k, 0.02 * k, { tall: 0.02 * k, turn: angle });
    }
    addKnob(iron, x, y, z, 0.07 * k, 0.045 * k, { tall: 0.075 * k, sides: 14 });
    for (const way of [1, -1]) {
      addKnob(iron, x + way * 0.05 * k, y + 0.055 * k, z + 0.012 * k, 0.017 * k, 0.026 * k);
      addKnob(iron, x + way * 0.025 * k, y + 0.022 * k, z + 0.036 * k, 0.015 * k, 0.013 * k, { tall: 0.008 * k, turn: way * 0.4 });
      addKnob(iron, x + way * 0.017 * k, y - 0.03 * k, z + 0.03 * k, 0.021 * k, 0.03 * k, { tall: 0.017 * k });
    }
    addKnob(iron, x, y - 0.004 * k, z + 0.036 * k, 0.012 * k, 0.026 * k, { tall: 0.026 * k });
    return [ringAt(side * x, y - 0.085 * k, z + 0.05 * k, 0.058 * k, metal, 0.17)];
  },
  hand(iron, { x, y, k }, z) {
    const knob = (u, v, r, high, { tall = r, ...options } = {}) => addKnob(iron, x + u * k, y + v * k, z, r * k, high * k, { ...options, tall: tall * k });
    const dome = (half, high) => {
      const shape = [...half, ...half.slice().reverse().map(([u, v]) => [-u, v])].map(([u, v]) => [x + u * k, y + v * k]);
      iron.addDome(shape, [{ size: 1, z, lean: 3 }, { size: 0.86, z: z + high * 0.7 * k, lean: 1 }, { size: 0.5, z: z + high * k, lean: 0.25 }], 1);
    };
    // A sleeve, the back of a hand, and four fingers around a ball.
    dome([[0.034, 0.074], [0.041, 0.118]], 0.034);
    dome([[0.037, -0.02], [0.04, 0.012], [0.031, 0.045], [0.02, 0.08]], 0.04);
    [-0.0275, -0.0095, 0.0085, 0.026].forEach((u, i) => knob(u, i === 1 || i === 2 ? -0.05 : -0.043, 0.0115, 0.046, { tall: 0.047 }));
    knob(-0.045, -0.006, 0.0115, 0.034, { tall: 0.036, turn: -0.3 });
    knob(0, -0.092, 0.031, 0.05, { sides: 14 });
  },
  lock(iron, { x, y, k }, z, { dark }) {
    const half = [[0, -0.07], [0.016, -0.055], [0.034, -0.05], [0.026, -0.025], [0.032, 0], [0.026, 0.025], [0.034, 0.05], [0.016, 0.055], [0, 0.07]].map(([u, v]) => [u * Math.max(0.7, k), v]);
    plate(iron, [...half, ...half.slice(1, -1).reverse().map(([u, v]) => [-u, v])].map(([u, v]) => [x + u, y + v]), z, 0.007);
    for (const v of [0.052, -0.052]) addKnob(iron, x, y + v, z + 0.007, 0.006, 0.005, { sides: 6 });
    // The keyhole.
    addKnob(dark, x, y + 0.008, z + 0.0062, 0.0085, 0.0012, { tint: '#0d0a08' });
    addPiece(dark, [[x - 0.004, y - 0.022], [x + 0.004, y - 0.022], [x + 0.003, y + 0.004], [x - 0.003, y + 0.004]], {}, z + 0.006, z + 0.0076, { tint: '#0d0a08' });
  },
  bolt(iron, { x, y, k: long }, z) {
    plate(iron, [[-0.4, -0.032], [0.5, -0.032], [0.5, 0.032], [-0.4, 0.032]].map(([u, v]) => [x + u * long, y + v]), z, 0.004);
    addRibbon(iron, [[x - long * 0.46, y], [x + long * 0.5, y]], rod(0.0115, z + 0.014));
    for (const u of [-0.3, 0.05, 0.4]) plate(iron, [[-0.015, -0.022], [0.015, -0.022], [0.015, 0.022], [-0.015, 0.022]].map(([a, b]) => [x + u * long + a, y + b]), z, 0.03);
    addRibbon(iron, [[x - long * 0.12, y], [x - long * 0.12, y - 0.055]], rod(0.008, z + 0.022));
    addKnob(iron, x - long * 0.12, y - 0.058, z, 0.014, 0.036);
  },
};

/** Adds what planIron planned. Returns the parts that are meshes of their own. */
export function addIron(iron, dark, look, { hinges, handles, free }, leaf, face) {
  for (const { kind, ...place } of hinges) HINGES[kind](iron, { ...place, z: face });
  const parts = handles.flatMap(({ kind, ...place }) => HANDLES[kind](iron, place, face, { ...leaf, dark }) ?? []);
  if (look.details.includes('stars')) addStars(iron, leaf, free, face);
  return parts;
}

/** Rows of large nails with a ring of small ones around each. */
function addStars(iron, { outline, width, height }, free, z) {
  const inner = widen(outline, -0.03);
  const columns = Math.max(1, Math.round(width / 0.38));
  const rows = Math.max(2, Math.round(height / 0.36));
  const inside = (x, y, r) => {
    const row = acrossAt(inner, y);
    return row && x - r > row[0] && x + r < row[1] && acrossAt(inner, y - r) && acrossAt(inner, y + r);
  };
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const [x, y] = [((i + 0.5) * width) / columns, ((j + 0.5) * height) / rows];
    if (inside(x, y, 0.03) && free(x, y, 0.03)) addKnob(iron, x, y, z - 0.004, 0.03, 0.026);
    for (let k = 0; k < 8; k++) {
      const angle = (k * Math.PI) / 4;
      const [u, v] = [x + 0.082 * Math.cos(angle), y + 0.082 * Math.sin(angle)];
      if (inside(u, v, 0.013) && free(u, v, 0.013)) addKnob(iron, u, v, z - 0.004, 0.0135, 0.013, { sides: 8 });
    }
  }
}

/** A bell beside the door, hanging from a small arm on the frame, with a chain to pull. */
export function buildBell(x, y, z, metal, iron) {
  addRibbon(iron, [[x, y - 0.05], [x, y + 0.05]], rod(0.009, z + 0.006));
  const parts = [];
  const turned = (points, at) => {
    const bell = new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), 18), metal);
    bell.position.set(...at);
    parts.push(bell);
  };
  const front = z + 0.075;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 8), metal);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(x, y + 0.04, z + 0.038);
  parts.push(arm);
  turned([[0.052, -0.085], [0.047, -0.07], [0.036, -0.045], [0.031, -0.015], [0.02, 0.004], [0.007, 0.012], [0.006, 0.036]], [x, y, front]);
  turned([[0.0005, -0.105], [0.012, -0.098], [0.012, -0.084], [0.0005, -0.076]], [x, y, front]);
  for (let i = 0; i < 9; i++) {
    const link = ringAt(x, y - 0.115 - i * 0.022, front, 0.011, metal, 0.28);
    link.rotation.y = i % 2 ? 0 : Math.PI / 2;
    link.scale.y = 1.25;
    parts.push(link);
  }
  return parts;
}
