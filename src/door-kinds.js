// The twelve ways to make a door, from plain planks to carved panels. Everything is cut to the outline of its leaf,
// which is measured from the hinge, with its front at z = 0. See doors.js.
import { addBand } from './bands.js';
import { divide } from './leaf.js';
import { acrossAt, addKnob, addPiece } from './pieces.js';
import { addRibbon, moulding, rod } from './ribbon.js';
import { widen } from './window-shapes.js';

const DARK = '#2c1c10';
const [LEVEL, UPRIGHT] = [[1, 0], [0, 1]];
/** How far the rails of a door stand out in front of it. */
const RAIL = 0.024;

/** Upright boards. Each lies a little deeper or higher than the next. */
function addPlanks(wood, { outline, width, thick, tints, random }, wanted, front = 0) {
  const planks = divide(width, wanted, 2);
  for (let i = 0; i < planks.count; i++) {
    addPiece(wood, outline, { x0: i * planks.size + 0.003, x1: (i + 1) * planks.size - 0.003 }, -thick, front - random() * 0.006, { behind: true, tint: tints[i % tints.length], offset: i * 1.3 });
  }
  return planks;
}

/** A dark layer inside, so no daylight shows between the boards. */
function addCore(wood, { outline, thick }) {
  addPiece(wood, widen(outline, -0.008), {}, -thick * 0.7, -thick * 0.3, { behind: true, tint: DARK });
}

/** Battens across the back, and slanted braces between them on a gate. */
function addBattens(wood, { outline, width, thick, rows, isGate, lights, dark }) {
  const half = isGate ? 0.08 : 0.055;
  const inside = { x0: 0.03, x1: width - 0.03 };
  for (const y of rows) addPiece(wood, outline, { ...inside, y0: y - half, y1: y + half }, -thick - 0.03, -thick, { behind: true, along: LEVEL, tint: dark, offset: y });
  if (!isGate || lights) return;
  for (let i = 1; i < rows.length; i++) {
    const [low, high] = [rows[i - 1] + half, rows[i] - half];
    addPiece(wood, outline, { x0: 0.08, x1: width - 0.08, y0: low, y1: high, planes: slanted([0.08, low], [width - 0.08, high], 0.11) }, -thick - 0.024, -thick, { behind: true, along: [width, high - low], tint: dark, offset: i });
  }
}

/** The two sides of a slanted bar, as lines to cut along. */
function slanted([x0, y0], [x1, y1], wide) {
  const long = Math.hypot(x1 - x0, y1 - y0);
  const [nx, ny] = [-(y1 - y0) / long, (x1 - x0) / long];
  const d = nx * x0 + ny * y0;
  return [[nx, ny, d + wide / 2], [-nx, -ny, wide / 2 - d]];
}

/**
 * A frame of thick wood with thin panels in it. rows are the heights of the rails, columns how many panels stand beside
 * each other. fill(rect, inner, i) draws one of the panels, where inner is the outline that it has to stay inside.
 */
function addPanels(wood, leaf, { rows, columns, rim = 0.095, rail = 0.09 }, fill) {
  const { outline, width, thick, tints } = leaf;
  const wide = Math.min(rim, width * 0.17);
  const inner = widen(outline, -wide);
  addPiece(wood, widen(outline, -wide * 0.5), {}, -thick + 0.018, -0.018, { behind: true, tint: tints[2], offset: 0.7 });
  addBand(wood, outline, inner, -thick, 0, () => tints[0]);
  const xs = inner.map((p) => p[0]);
  const ys = inner.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const edges = [y0, ...rows.map((t) => y0 + (y1 - y0) * t), y1];
  const post = Math.min(rail * 0.85, (x1 - x0) * 0.16);
  rows.forEach((_, i) => addPiece(wood, inner, { y0: edges[i + 1] - rail / 2, y1: edges[i + 1] + rail / 2 }, -thick, 0, { behind: true, along: LEVEL, tint: tints[1], offset: 2 + i * 0.4 }));
  for (let j = 0; j + 1 < edges.length; j++) {
    const [low, high] = [edges[j] + (j ? rail / 2 : 0), edges[j + 1] - (j + 2 < edges.length ? rail / 2 : 0)];
    const count = typeof columns === 'function' ? columns(j) : columns;
    for (let i = 0; i < count; i++) {
      const [a, b] = [x0 + ((x1 - x0) * i) / count + (i ? post / 2 : 0), x0 + ((x1 - x0) * (i + 1)) / count - (i + 1 < count ? post / 2 : 0)];
      if (i) addPiece(wood, inner, { x0: a - post, x1: a, y0: low, y1: high }, -thick, -0.001, { behind: true, tint: tints[(i + j) % 2], offset: 3 + i + j });
      fill({ x0: a, x1: b, y0: low, y1: high }, inner, i + j * count);
    }
  }
}
const shrink = ({ x0, x1, y0, y1 }, by) => ({ x0: x0 + by, x1: x1 - by, y0: y0 + by, y1: y1 - by });

/** Panels with a raised middle, in two steps. */
function addRaised(wood, leaf, rect, inner, i) {
  const least = Math.min(rect.x1 - rect.x0, rect.y1 - rect.y0);
  if (least < 0.03) return;
  const step = Math.min(0.03, least * 0.18);
  const tint = leaf.tints[(i * 3 + 1) % leaf.tints.length];
  addPiece(wood, widen(inner, -step), shrink(rect, step), -0.02, -0.01, { tint, offset: i * 0.4 });
  addPiece(wood, widen(inner, -step * 1.7), shrink(rect, step * 1.7), -0.02, -0.002, { tint, offset: i * 0.4 });
}

/** A panel that looks like folded cloth. */
function addFolds(wood, leaf, rect, inner, i) {
  const [wide, tall] = [rect.x1 - rect.x0, rect.y1 - rect.y0];
  if (wide < 0.04 || tall < 0.08) return;
  const count = Math.max(3, Math.round(wide / 0.045) | 1);
  const step = (wide - 0.016) / count;
  const safe = widen(inner, -0.006);
  for (let k = 0; k < count; k++) {
    const left = rect.x0 + 0.008 + k * step;
    // The ends of the folds go up and down.
    const [low, high] = [rect.y0 + (k % 2 ? 0.05 : 0.02) * Math.min(1, tall * 2), rect.y1 - (k % 2 ? 0.05 : 0.02) * Math.min(1, tall * 2)];
    for (const [a, b, lean] of [[0, 0.5, -0.75], [0.5, 1, 0.75]]) {
      const z = (x) => -0.018 + 0.021 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - left) / step))) + 0.002;
      addPiece(wood, safe, { x0: left + a * step, x1: left + b * step, y0: low, y1: high }, -0.02, z, { tint: leaf.tints[(i + k) % 2], offset: i * 0.3 + k * 0.1, normal: [lean, 0, 1] });
    }
  }
}

/** A carved flower in a ring, with a leaf in each corner. */
function addFlower(wood, leaf, rect, inner, i) {
  const [cx, cy] = [(rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2];
  const r = Math.min(rect.x1 - rect.x0, rect.y1 - rect.y0) * 0.4;
  if (r < 0.03) return;
  const light = leaf.tints[1];
  // In a pointed top there may be less room.
  const beside = [cy - r, cy, cy + r].map((y) => acrossAt(inner, y));
  if (beside.some((row) => !row || row[0] > cx - r || row[1] < cx + r)) return;
  const circle = Array.from({ length: 20 }, (_, k) => [cx + r * Math.cos((k * Math.PI) / 10), cy + r * Math.sin((k * Math.PI) / 10)]);
  addRibbon(wood, circle, moulding(r * 0.16, -0.02, 0.004), { closed: true, tint: light, offset: i * 0.2 });
  const petals = 8;
  for (let k = 0; k < petals; k++) {
    const angle = (k * Math.PI * 2) / petals;
    addKnob(wood, cx + r * 0.5 * Math.cos(angle), cy + r * 0.5 * Math.sin(angle), -0.018, r * 0.32, 0.018, { tall: r * 0.13, turn: angle, tint: leaf.tints[k % 2 ? 0 : 3] });
  }
  addKnob(wood, cx, cy, -0.018, r * 0.17, 0.026, { tint: light });
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const [x, y] = [sx > 0 ? rect.x1 : rect.x0, sy > 0 ? rect.y1 : rect.y0].map((v, k) => v - (k ? sy : sx) * r * 0.3);
    const row = acrossAt(inner, y + sy * r * 0.2);
    if (!row || row[0] > x - r * 0.25 || row[1] < x + r * 0.25) continue;
    addKnob(wood, x, y, -0.018, r * 0.24, 0.014, { tall: r * 0.1, turn: Math.atan2(sy, sx), tint: leaf.tints[2] });
  }
}

/** Slats that cross each other, with air between them. */
function addLattice(wood, leaf) {
  const { outline, width, height, thick, tints } = leaf;
  const rim = Math.min(0.1, width * 0.18);
  const inner = widen(outline, -rim);
  addBand(wood, outline, inner, -thick, 0, () => tints[0]);
  const low = height * 0.36;
  addPiece(wood, inner, { y1: low }, -thick, 0, { behind: true, tint: tints[1], along: LEVEL, offset: 2 });
  // The closed part below has a raised board.
  addPiece(wood, inner, shrink({ x0: rim, x1: width - rim, y0: rim, y1: low }, Math.min(0.06, width * 0.1)), -0.002, 0.012, { tint: tints[2], offset: 1 });
  const around = widen(outline, -rim * 0.7);
  const [size, half] = [0.085, 0.0085];
  const s = Math.SQRT1_2;
  for (const way of [1, -1]) {
    // The slats of one direction, from the lowest corner to the highest.
    const far = [[0, low], [width, low], [0, height], [width, height]].map(([x, y]) => (y - way * x) * s);
    for (let d = Math.ceil(Math.min(...far) / size) * size; d < Math.max(...far); d += size) {
      const z = way > 0 ? -0.022 : -0.034;
      addPiece(wood, around, { y0: low - 0.01, planes: [[-way * s, s, d + half], [way * s, -s, half - d]] }, z - 0.012, z, { behind: true, along: [s, way * s], tint: tints[way > 0 ? 1 : 3], offset: d });
    }
  }
}

/** Zigzag stripes in two colours, painted on planks. */
function addPainted(wood, leaf) {
  const { outline, width, height, thick, tints, random } = leaf;
  const planks = divide(width, 0.15, 2);
  if (planks.count % 2) Object.assign(planks, { count: planks.count + 1, size: width / (planks.count + 1) });
  const size = 0.24;
  const slope = 0.8;
  for (let i = 0; i < planks.count; i++) {
    const [x0, x1] = [i * planks.size + 0.002, (i + 1) * planks.size - 0.002];
    const front = -random() * 0.005;
    const way = i < planks.count / 2 ? slope : -slope;
    // The stripes run up towards the middle of the leaf. y - way * x stays the same along each of them.
    const shift = way > 0 ? 0 : -slope * width;
    const values = [[x0, 0], [x1, 0], [x0, height], [x1, height]].map(([x, y]) => y - way * x + shift);
    for (let k = Math.floor(Math.min(...values) / size); k * size < Math.max(...values); k++) {
      const [low, high] = [k * size - shift, (k + 1) * size - shift];
      addPiece(wood, outline, { x0, x1, planes: [[way, -1, -low], [-way, 1, high]] }, -thick, front, { behind: true, tint: (k % 2 ? leaf.other : tints)[i % 2], offset: i * 0.9 });
    }
  }
}

/** Half round logs of different widths. */
function addLogs(wood, leaf) {
  const { outline, width, thick, tints, random } = leaf;
  const count = Math.max(3, Math.round(width / 0.15));
  const sizes = Array.from({ length: count }, () => 0.8 + random() * 0.45);
  const all = sizes.reduce((a, b) => a + b, 0);
  let x = 0;
  sizes.forEach((share, i) => {
    const wide = (share / all) * width;
    const [left, middle, half] = [x, x + wide / 2, wide / 2];
    const high = Math.min(0.05, half * 0.8);
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const [a, b] = [left + (wide * k) / steps, left + (wide * (k + 1)) / steps];
      const at = (px) => -0.02 + high * Math.sqrt(Math.max(0, 1 - ((px - middle) / half) ** 2));
      const lean = Math.sin((((k + 0.5) / steps) * 2 - 1) * 1.25);
      addPiece(wood, outline, { x0: a, x1: b }, -thick, at, { behind: true, tint: tints[i % tints.length], offset: i * 0.7, normal: [lean, 0, 1 - Math.abs(lean) * 0.7] });
    }
    x += wide;
  });
  return Math.min(0.05, (width / count) * 0.4) - 0.02;
}

/** Nails in rows, where nothing else is in the way. */
export function addStuds(iron, { outline, free }, [dx, dy], radius, z, { shifted = false } = {}) {
  const inner = widen(outline, -radius - 0.02);
  const xs = inner.map((p) => p[0]);
  const ys = inner.map((p) => p[1]);
  const [left, wide, low, tall] = [Math.min(...xs), Math.max(...xs) - Math.min(...xs), Math.min(...ys), Math.max(...ys) - Math.min(...ys)];
  const [columns, rows] = [Math.max(1, Math.round(wide / dx)), Math.max(1, Math.round(tall / dy))];
  for (let j = 0; j <= rows; j++) {
    const y = low + (tall * j) / rows;
    const row = acrossAt(inner, Math.min(low + tall - 1e-4, y + 1e-4));
    for (let i = 0; i <= columns; i++) {
      const x = left + (wide * (i + (shifted && j % 2 ? 0.5 : 0))) / columns;
      if (row && x >= row[0] - 1e-3 && x <= row[1] + 1e-3 && free(x, y, radius)) addKnob(iron, x, y, z, radius, radius * 0.8, { sides: 8 });
    }
  }
}

/**
 * Builds one leaf and returns how far its front stands out where the hinges and handles go.
 * leaf is { outline, width, height, thick, tints, other, dark, rows, isGate, lights, random, free }.
 */
export function buildBody(kind, leaf, wood, iron) {
  const { outline, width, height, thick, tints, rows, isGate, free } = leaf;
  const cross = (y, half, tint, offset) => addPiece(wood, outline, { y0: y - half, y1: y + half }, -0.004, RAIL, { along: LEVEL, tint, offset });
  switch (kind) {
    case 'braced': {
      addPlanks(wood, leaf, isGate ? 0.24 : 0.18);
      addCore(wood, leaf);
      const half = Math.min(0.075, height * 0.05);
      rows.forEach((y, i) => cross(y, half, tints[1], y + i));
      for (let i = 1; i < rows.length; i++) {
        const [low, high2] = [rows[i - 1] + half, rows[i] - half];
        addPiece(wood, outline, { y0: low, y1: high2, planes: slanted([0.05, low], [width - 0.05, high2], half * 1.7) }, -0.004, RAIL - 0.004, { along: [width, high2 - low], tint: tints[3], offset: i });
      }
      return RAIL;
    }
    case 'strips': {
      const planks = addPlanks(wood, leaf, 0.27);
      addCore(wood, leaf);
      addBattens(wood, leaf);
      for (let i = 0; i <= planks.count; i++) {
        const x = i * planks.size;
        addPiece(wood, outline, { x0: x - 0.03, x1: x + 0.03 }, -0.004, 0.018, { tint: tints[(i + 1) % 2], offset: 5 + i });
      }
      return 0.018;
    }
    case 'crossed': {
      // Upright boards at the back and slanted ones in front, nailed together.
      addPiece(wood, outline, {}, -thick, -0.02, { behind: true, tint: tints[2], offset: 1 });
      const s = Math.SQRT1_2;
      const size = 0.15;
      for (let k = Math.floor((-width * s) / size); k * size < height * s; k++) {
        const [low, top] = [k * size + 0.003, (k + 1) * size - 0.003];
        addPiece(wood, outline, { planes: [[s, -s, -low], [-s, s, top]] }, -0.024, -leaf.random() * 0.005, { along: [s, s], tint: tints[((k % 4) + 4) % 4], offset: k * 0.6 });
      }
      addStuds(iron, leaf, [0.21, 0.21], 0.009, -0.004, { shifted: true });
      return 0;
    }
    case 'studded':
      addPlanks(wood, leaf, isGate ? 0.24 : 0.18);
      addCore(wood, leaf);
      addBattens(wood, leaf);
      addStuds(iron, leaf, isGate ? [0.25, 0.27] : [0.17, 0.2], isGate ? 0.03 : 0.021, -0.006);
      return 0;
    case 'ironbound': {
      addPlanks(wood, leaf, isGate ? 0.24 : 0.18);
      addCore(wood, leaf);
      addBattens(wood, leaf);
      // One bar on every hinge, and more of them between.
      const step = divide(rows.at(-1) - rows[0], 0.21).size;
      for (let y = rows[0] - Math.floor((rows[0] - 0.06) / step) * step; y < height - 0.05; y += step) {
        if (rows.some((at) => Math.abs(at - y) < 0.02) && !free(0.05, y, 0.02)) continue;
        const row = acrossAt(outline, y);
        if (!row || row[1] - row[0] < 0.12) continue;
        addPiece(iron, outline, { y0: y - 0.032, y1: y + 0.032 }, -0.004, 0.01, { along: LEVEL });
        const nails = divide(row[1] - row[0], 0.14, 2);
        for (let k = 0; k < nails.count; k++) addKnob(iron, row[0] + (k + 0.5) * nails.size, y, 0.01, 0.013, 0.01, { sides: 8 });
      }
      return 0.01;
    }
    case 'panelled':
      addPanels(wood, leaf, { rows: height > 1.5 ? [0.4, 0.8] : [0.5], columns: Math.max(1, Math.round((width - 0.12) / 0.36)) }, (...rest) => addRaised(wood, leaf, ...rest));
      return 0;
    case 'linenfold':
      addPanels(wood, leaf, { rows: height > 1.5 ? [0.34, 0.67] : [0.5], columns: Math.max(1, Math.round((width - 0.1) / 0.27)), rim: 0.075, rail: 0.065 }, (...rest) => addFolds(wood, leaf, ...rest));
      return 0;
    case 'carved': {
      const count = Math.max(2, Math.round((height - 0.15) / Math.max(0.4, Math.min(0.75, width - 0.1))));
      const columns = Math.max(1, Math.round((width - 0.12) / 0.75));
      addPanels(wood, leaf, { rows: Array.from({ length: count - 1 }, (_, i) => (i + 1) / count), columns, rim: 0.08, rail: 0.07 }, (...rest) => addFlower(wood, leaf, ...rest));
      return 0;
    }
    case 'lattice':
      addLattice(wood, leaf);
      return 0;
    case 'painted':
      addPainted(wood, leaf);
      addCore(wood, leaf);
      addBattens(wood, leaf);
      return 0;
    case 'logs': {
      const front = addLogs(wood, leaf);
      addCore(wood, leaf);
      // Two ropes hold the logs together.
      for (const y of rows) {
        const row = acrossAt(outline, y);
        if (row) for (const off of [-0.014, 0.014]) addRibbon(wood, [[row[0] + 0.004, y + off], [row[1] - 0.004, y + off]], rod(0.013, front + 0.004), { tint: '#b59a63', offset: off });
      }
      return front + 0.012;
    }
    default:
      addPlanks(wood, leaf, isGate ? 0.24 : 0.18);
      addCore(wood, leaf);
      addBattens(wood, leaf);
      return 0;
  }
}
