// What a window can have around it or in front of it: stone blocks, a rain hood, a little roof, iron bars and curled
// ironwork. Everything is measured like the window itself, around x = 0 with the lower edge at y = 0.
import * as THREE from 'three';
import { addRibbon, moulding, rod } from './ribbon.js';
import { outlineOf, widen } from './window-shapes.js';

const ROOF = ['#8a5236', '#9a6040', '#7c4830', '#a06a48'];
const BEAM = '#4a3120';
/** The same place always gets the same number, from 0 to 1. */
const mixed = (i, j) => Math.abs(Math.sin(i * 12.99 + j * 78.23) * 43758.55) % 1;

/** Where a line from the bottom to the top at x goes in and out of an outline. */
export function columnAt(points, x) {
  const ys = [];
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if (x0 > x !== x1 > x) ys.push(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
  });
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
}
/** Half of how wide an outline is at some height. */
export function halfAt(points, y) {
  const xs = [];
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if (y0 > y !== y1 > y) xs.push(Math.abs(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)));
  });
  return xs.length ? Math.max(...xs) : 0;
}

/** The part of an outline above its straight sides, from right to left. */
function headOf(shape, points) {
  if (shape !== 'round') return points.slice(1, -1);
  const ys = points.map((p) => p[1]);
  const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
  return points.filter((p) => p[1] >= middle - 1e-6);
}

/** Places along a line, as a function of how far along it is, from 0 to 1. */
function walkAlong(line) {
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = far.at(-1);
  return {
    total,
    at: (t) => {
      const goal = Math.min(1, Math.max(0, t)) * total;
      const i = Math.max(1, far.findIndex((v) => v >= goal - 1e-9));
      const part = (goal - far[i - 1]) / (far[i] - far[i - 1] || 1);
      return { index: i - 1 + part };
    },
  };
}
const between = (line, index) => {
  const i = Math.min(line.length - 2, Math.floor(index));
  const t = index - i;
  return [0, 1].map((k) => line[i][k] + (line[i + 1][k] - line[i][k]) * t);
};

function addBlocks(boxes, { shape, width, height, outline, wall, tints }) {
  const [near, far, gap] = [0.045, 0.2, 0.004];
  const block = (points, number, more = 0) => boxes.addPlate(points, () => wall + 0.055 + more, wall - 0.03, 1, { tint: tints[number % tints.length], offset: number * 0.37 });
  const flat = shape === 'straight' || shape === 'slit';
  const top = flat ? height + near : outline[1][1];
  if (shape !== 'round') {
    const half = flat ? width / 2 : outline[0][0];
    const count = Math.max(2, Math.round(top / 0.2));
    for (let i = 0; i < count; i++) {
      const [y0, y1] = [(i * top) / count + gap, ((i + 1) * top) / count - gap];
      for (const side of [1, -1]) {
        const [a, b] = [side * (half + near), side * (half + (i % 2 ? far : 0.13))];
        block([[a, y0], [b, y0], [b, y1], [a, y1]], i * 2 + (side > 0 ? 1 : 0));
      }
    }
  }
  if (flat) {
    // A flat arch: its stones lean outwards from the keystone.
    const count = Math.round((width + 0.3) / 0.2) | 1;
    const [low, high] = [width / 2 + 0.13, width / 2 + 0.2];
    for (let i = 0; i < count; i++) {
      const key = i === (count - 1) / 2;
      const at = (k, half, side) => (k / count - 0.5) * 2 * half + side * gap;
      const [y0, y1] = [top + gap, top + 0.17 + (key ? 0.05 : 0)];
      block([[at(i, low, 1), y0], [at(i + 1, low, -1), y0], [at(i + 1, high, -1), y1], [at(i, high, 1), y1]], i + 3, key ? 0.02 : 0);
    }
    return;
  }
  const whole = shape === 'round';
  const pick = (points) => (whole ? [...points, points[0]] : headOf(shape, points));
  const [inner, outer, high] = [near, far, far + 0.05].map((by) => pick(widen(outline, by)));
  const { total, at } = walkAlong(pick(outline));
  const count = whole ? Math.max(8, Math.round(total / 0.27)) : Math.max(5, Math.round(total / 0.24)) | 1;
  for (let i = 0; i < count; i++) {
    const key = !whole && i === (count - 1) / 2;
    const edge = gap / total;
    const [a, b, c] = [i / count + edge, (i + 0.5) / count, (i + 1) / count - edge].map((t) => at(t).index);
    for (const [p, q] of [[a, b], [b, c]]) block([between(inner, p), between(key ? high : outer, p), between(key ? high : outer, q), between(inner, q)], i + 1, key ? 0.02 : 0);
  }
}

/** pairs is true when shutters need the space on both sides. */
function addHood(boxes, { shape, width, height, outline, wall, tint, pairs, blocks }) {
  const off = blocks ? 0.27 : 0.11;
  const profile = moulding(0.075, wall - 0.03, wall + 0.11, 0.022);
  const square = pairs || ['straight', 'low-arch', 'tudor', 'slit'].includes(shape);
  let line;
  if (square) {
    const [half, top] = [width / 2 + off + 0.03, height + Math.min(off, 0.24)];
    const down = pairs ? height + 0.075 : height - Math.min(0.3, height * 0.3);
    line = [[half, down], [half, top], [-half, top], [-half, down]];
  } else line = headOf(shape, widen(outline, off));
  addRibbon(boxes, line, profile, { tint });
  if (pairs) return;
  // It ends in a small stone on both sides.
  for (const [x, y] of [line[0], line.at(-1)]) boxes.add([x - 0.06, y - 0.07, wall - 0.03], [x + 0.06, y + 0.01, wall + 0.12], { tint, grain: 0, offset: x });
}

const turned = (x, y, z, angle) => new THREE.Matrix4().makeRotationX(angle).setPosition(x, y, z);

function addRoof(boxes, { width, height, wall, pairs, blocks }) {
  const half = width / 2 + 0.19;
  const lift = height + (blocks ? 0.03 : 0);
  for (const side of [1, -1]) {
    const x = side * (width / 2 + 0.11);
    // Two small brackets carry it. With shutters below there is only room for short ones.
    const low = lift + (pairs ? 0.08 : -0.2);
    boxes.add([x - 0.027, low, wall - 0.02], [x + 0.027, lift + 0.24, wall + 0.05], { tint: BEAM });
    const [from, to] = [[wall + 0.02, low + 0.03], [wall + 0.25, lift + 0.1]];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    boxes.add([-0.024, 0, -0.022], [0.024, long, 0.022], { tint: BEAM, transform: turned(x, from[1], from[0], Math.atan2(to[0] - from[0], to[1] - from[1])) });
  }
  const count = Math.max(4, Math.round((half * 2) / 0.12));
  const size = (half * 2) / count;
  for (let j = 0; j < 4; j++) for (let i = 0; i < count + (j % 2); i++) {
    const [a, b] = [i, i + 1].map((k) => Math.max(-half, Math.min(half, (k - (j % 2) / 2) * size - half)));
    const place = turned(0, lift + 0.09 + j * 0.045, wall + 0.29 - j * 0.078, -0.95 - mixed(i, j) * 0.05);
    boxes.add([a + 0.003, -0.05 - mixed(j, i) * 0.012, 0], [b - 0.003, 0.09, 0.018], { tint: ROOF[Math.floor(mixed(i + 3, j) * 4)], offset: mixed(i, j + 5), transform: place });
  }
}

/** Iron rods from edge to edge, in front of the frame. */
function addBars(iron, { outline, front, low }) {
  const z = front + 0.032;
  const edge = widen(outline, 0.03);
  const [width, bottom, top] = [Math.max(...edge.map((p) => p[0])) * 2, Math.min(...edge.map((p) => p[1])), Math.max(...edge.map((p) => p[1]))];
  const count = Math.max(2, Math.round(width / 0.16));
  for (let i = 1; i < count; i++) {
    const x = (i / count - 0.5) * width;
    const [y0, y1] = columnAt(edge, x + 1e-4);
    addRibbon(iron, [[x, Math.max(low, y0)], [x, y1]], rod(0.0125, z), { offset: i * 0.2 });
  }
  const rows = Math.max(2, Math.round((top - bottom) / 0.42));
  for (let j = 0; j < rows; j++) addAcross(iron, edge, bottom + ((j + 0.6) / (rows + 0.2)) * (top - bottom), z + 0.012, front, 0.0125);
}

/** A rod across the window, held by the frame at both ends. */
function addAcross(iron, edge, y, z, front, radius) {
  const half = halfAt(edge, y);
  if (half < 0.05) return;
  addRibbon(iron, [[-half, y], [half, y]], rod(radius, z), {});
  for (const x of [-half, half]) iron.add([x - 0.016, y - 0.016, front - 0.03], [x + 0.016, y + 0.016, z + radius], {});
}

function addCurls(iron, { outline, front, low, bars }) {
  const z = front + 0.03 + (bars ? 0.04 : 0);
  const edge = widen(outline, 0.035);
  const [bottom, top] = [Math.min(...edge.map((p) => p[1])), Math.max(...edge.map((p) => p[1]))];
  const tall = Math.min(0.46, (top - bottom) * 0.36);
  const middle = bottom + (top - bottom) * 0.45;
  const half = Math.min(...[-0.5, 0, 0.5].map((t) => halfAt(edge, middle + t * tall)));
  const count = Math.max(1, Math.round((half * 2) / 0.32));
  const wide = (half * 2) / count;
  for (const y of [middle - tall / 2, middle + tall / 2]) addAcross(iron, edge, y, z + 0.01, front, 0.011);
  if (!bars) {
    for (const y of [bottom + (top - bottom) * 0.1, bottom + (top - bottom) * 0.88]) addAcross(iron, edge, y, z + 0.01, front, 0.011);
    for (let i = 0; i <= count; i++) {
      const x = (i - count / 2) * wide * (i === 0 || i === count ? 0.985 : 1);
      const [y0, y1] = columnAt(edge, x + 1e-4) ?? [0, 0];
      if (y1 > y0) addRibbon(iron, [[x, Math.max(low, y0)], [x, y1]], rod(0.011, z), {});
    }
  }
  // Two scrolls that lean on each other, like a heart.
  const r = Math.min(wide * 0.215, tall * 0.25);
  for (let i = 0; i < count; i++) for (const side of [1, -1]) {
    const x = (i + 0.5 - count / 2) * wide;
    const [cx, cy] = [r * 1.02, middle + tall / 2 - r - 0.02];
    const start = -0.5;
    const spiral = Array.from({ length: 33 }, (_, k) => {
      const [turn, size] = [start + (k / 32) * 8.2, r * (1 - 0.72 * (k / 32) ** 0.8)];
      return [cx + size * Math.cos(turn), cy + size * Math.sin(turn)];
    });
    const [ax, ay] = [0.004, middle - tall / 2 + 0.01];
    const [bx, by] = spiral[0];
    const stem = Array.from({ length: 8 }, (_, k) => {
      const t = k / 8;
      const [qx, qy] = [bx * 0.72, by - (by - ay) * 0.45];
      return [(1 - t) ** 2 * ax + 2 * (1 - t) * t * qx + t * t * bx, (1 - t) ** 2 * ay + 2 * (1 - t) * t * qy + t * t * by];
    });
    addRibbon(iron, [...stem, ...spiral].map(([u, v]) => [x + side * u, v]), rod(0.0095, z), {});
  }
}

/** How far the ironwork of a window reaches in front of its frame. */
export const ironDepth = (extras) => (extras.includes('curls') ? (extras.includes('bars') ? 0.1 : 0.06) : extras.includes('bars') ? 0.06 : 0);

/**
 * Adds the extras of a window: stone, wood and iron are the boxes for each material. wall is how far the surface of the
 * wall is from its middle, front the same for the frame, and low where the sill ends.
 */
export function addExtras(extras, { stone, frame, wood, iron }, given) {
  const outline = outlineOf(given.shape, given.width, given.height);
  const all = { ...given, outline, blocks: extras.includes('blocks'), bars: extras.includes('bars') };
  if (extras.includes('blocks')) addBlocks(stone, all);
  if (extras.includes('hood')) addHood(frame, all);
  if (extras.includes('roof')) addRoof(wood, all);
  if (extras.includes('bars')) addBars(iron, all);
  if (extras.includes('curls')) addCurls(iron, all);
}
