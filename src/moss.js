// Thick moss on the outside of a wall. It starts in the gaps between planks or stones, spreads over
// their edges where it does well, and covers a few of them completely.
import * as THREE from 'three';
import { Copies, smooth } from './copies.js';
import { strength } from './finishes.js';
import { measureFace } from './measure.js';
import { createNoise } from './noise.js';
import { createRandom, currentSalt } from './random.js';
import { ledge, onOpening } from './surface.js';

/** Moss is worked out on a grid of small squares over the wall. This is their size in metres. */
const CELL = 0.0125;
/** How far the grid goes past both ends of the wall. */
const EDGE = 0.15;
const MOST_TUFTS = 42000;

export const DARK = new THREE.Color('#3d5118');
export const GREEN = new THREE.Color('#64801f');
export const BRIGHT = new THREE.Color('#a3b92f');

/** A tiny star of leaves that points away from the wall. */
export function tuftGeometry() {
  const [position, normal, index] = [[], [], []];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + (i % 2) * 0.3;
    const long = i % 2 ? 0.62 : 1;
    const up = i % 2 ? 0.75 : 0.4;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    position.push(-s * 0.2, c * 0.2, 0, s * 0.2, -c * 0.2, 0, c * long, s * long, up);
    for (const lean of [0.2, 0.2, 0.7]) {
      const size = Math.hypot(lean, 1);
      normal.push((c * lean) / size, (s * lean) / size, 1 / size);
    }
    index.push(i * 3, i * 3 + 2, i * 3 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

const gridOf = (wall) => {
  const [columns, rows] = gridSize(wall);
  return { x: -wall.length / 2 - EDGE, y: 0, columns, rows, cell: CELL };
};

const gridSize = ({ length, height }) => [Math.round((length + EDGE * 2) / CELL), Math.round(height / CELL)];

function growMoss(wall, { heights, shapes }) {
  const { length, height, finish } = wall;
  const random = createRandom(71);
  const [hills, edges, tones] = [createNoise(72), createNoise(73), createNoise(74)];
  const [columns, rows] = gridSize(wall);
  const top = ledge(wall).y;
  const stone = finish.material === 'stone';

  // How far moss reaches past the gaps at a place, in metres. Below zero, nothing grows there.
  const much = strength(finish);
  const lush = (0.55 + 0.45 * much) * { stone: 0.055, wood: 0.03, plaster: 0.03 }[finish.material];
  const reachAt = (x, y) => {
    const damp = 0.24 * (much - 1) + 0.16 * Math.exp(-y * 1.5) + 0.07 * smooth(0.5, 0, top - y) + 0.05 * smooth(0.8, 0, Math.min(x, length - x));
    return lush * smooth(stone ? 0.36 : 0.45, stone ? 0.76 : 0.82, hills(x * 1.05, y * 1.35) + damp) * 1.5 - 0.004;
  };

  // How deep inside the moss each square is, in metres.
  const depth = new Float32Array(columns * rows).fill(-1);
  const spread = (cx, cy, reach, radius, distance) => {
    const [c0, r0] = [(cx + EDGE) / CELL, cy / CELL];
    const wide = Math.ceil(radius / CELL);
    for (let r = Math.max(0, Math.floor(r0) - wide); r <= Math.min(rows - 1, r0 + wide); r++) {
      for (let c = Math.max(0, Math.floor(c0) - wide); c <= Math.min(columns - 1, c0 + wide); c++) {
        const inside = reach - distance((c + 0.5 - c0) * CELL, (r + 0.5 - r0) * CELL);
        if (inside > depth[r * columns + c]) depth[r * columns + c] = inside;
      }
    }
  };

  // Moss sits on top of every plank or stone, so it hangs further down from a gap than it climbs up.
  const fromGap = (dx, dy) => Math.hypot(dx, dy < 0 ? dy * 0.62 : dy * 1.35);
  for (const shape of shapes) {
    // The dark core behind the planks has no gaps of its own.
    const xs = shape.map((p) => p[0]);
    const ys = shape.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (x1 - x0 > length - 0.2 && y1 - y0 > 1) continue;
    // Bricks behind plaster stay clean.
    if (finish.shape === 'exposed' && x1 - x0 < 0.25 && y1 - y0 < 0.1) continue;
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
      for (let s = 0; s < steps; s++) {
        const [x, y] = [a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps];
        const reach = reachAt(x, y);
        if (reach > 0) spread(x, y, reach, reach / 0.62 + CELL, fromGap);
      }
    });
    // Here and there, a whole stone is covered.
    const chance = random();
    const size = Math.min(x1 - x0, y1 - y0);
    if (stone && size > 0.055 && x1 - x0 < 1 && y1 < top + 0.01 && chance < 0.17 * much ** 1.5 * smooth(0.36, 0.56, hills(x0, y0) + 0.12 * Math.exp(-y0))) {
      const [mx, my, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
      const [px, py] = [(random() - 0.5) * w * 0.7, random() * h * 0.4];
      spread(mx, my, 0, Math.max(w, h), (dx, dy) => Math.max(Math.abs(dx) - w, Math.abs(dy) - h, (Math.hypot((dx - px) / w, (dy - py) / h) - 1.05) * size * 0.4) + 0.004);
    }
  }
  // Loose clumps: on wood they follow the grain, and there are a few small ones everywhere.
  const upright = !['horizontal', 'logs', 'clapboard', 'wattle'].includes(finish.shape);
  for (let i = 0; i < (stone ? 50 : 95); i++) {
    const [x, y] = [random() * length, random() ** 1.35 * (height - 0.1)];
    const large = random() < 0.22;
    const size = large ? 0.05 + random() * 0.08 : 0.012 + random() * 0.026;
    const long = finish.material === 'wood' ? 1.3 + random() * 1.1 : 1 + random() * 0.4;
    if (random() > smooth(0.3, 0.6, hills(x * 1.05, y * 1.35) + 0.12) * Math.min(1, much * 1.1)) continue;
    const [kx, ky] = upright ? [1, 1 / long] : [1 / long, 1];
    spread(x, y, size, size * long, (dx, dy) => Math.hypot(dx * kx, dy * ky));
  }

  // Ragged edges, and thin places inside.
  const mossy = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const cell = r * columns + c;
      if (depth[cell] < -0.03 || heights[cell] <= 0) continue;
      const [x, y] = [c * CELL, r * CELL];
      depth[cell] += (edges(x * 7 + 30, y * 7) - 0.54) * 0.075 + (edges(x * 27, y * 27) - 0.5) * 0.04;
      if (depth[cell] > 0) mossy.push(cell);
    }
  }

  const moss = { tufts: new Copies(MOST_TUFTS), cushions: new Copies(MOST_TUFTS / 2) };
  // Too much moss for that many tufts: use fewer of them, but larger ones.
  const share = Math.min(1, MOST_TUFTS / (mossy.length * 1.05));
  const larger = Math.min(1.7, share ** -0.5);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const turn = new THREE.Euler();
  const color = new THREE.Color();
  for (const cell of mossy) {
    const [c, r] = [cell % columns, Math.floor(cell / columns)];
    const thick = smooth(0, 0.035, depth[cell]);
    // Moss fills a gap until it is almost level with the stones beside it.
    let around = heights[cell];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const [nr, nc] = [r + dr, c + dc];
        if (nr >= 0 && nr < rows && nc >= 0 && nc < columns) around = Math.max(around, heights[nr * columns + nc]);
      }
    }
    const lumps = edges(c * CELL * 24 + 40, r * CELL * 24);
    const fill = heights[cell] + Math.min(0.05, around - heights[cell]) * (0.35 + 0.5 * thick);
    const surface = fill + 0.002 + 0.016 * thick * lumps * 1.4;
    const x = (c + 0.5) * CELL - EDGE - length / 2;
    const y = (r + 0.5) * CELL;
    const [jx, jy, spin, chance, shade, big] = [random(), random(), random(), random(), random(), random()];

    // Mostly olive green, with fresh yellow-green areas and dark edges.
    const fresh = smooth(0.42, 0.68, tones(x * 1.7 + 20, y * 1.7) * 0.75 + lumps * 0.25);
    const light = (0.25 + 0.75 * thick) * (0.55 + 0.45 * lumps) + (shade - 0.5) * 0.5;
    color.copy(DARK).lerp(GREEN, Math.min(1, Math.max(0, light * 1.4))).lerp(BRIGHT, Math.min(1, Math.max(0, fresh * (light + 0.1))));

    if (chance < share) {
      const size = (0.0115 + big * 0.009 + thick * 0.004) * larger;
      rotation.setFromEuler(turn.set(-0.35 + (jy - 0.5) * 0.9, (jx - 0.5) * 0.9, spin * 6.3));
      moss.tufts.add(matrix.compose(position.set(x + (jx - 0.5) * CELL, y + (jy - 0.5) * CELL, surface), rotation, scale.set(size, size, size * 1.1)), color);
    }
    // Soft cushions underneath, so no wall shows between the leaves.
    if ((c + (r % 4 < 2 ? 0 : 1)) % 2 === 0 && r % 2 === 0 && depth[cell] > 0.003 && shade < share * 1.9) {
      const size = (0.012 + 0.008 * thick) * (0.8 + big * 0.5) * larger;
      rotation.identity();
      moss.cushions.add(matrix.compose(position.set(x + (jx - 0.5) * 0.02, y + (jy - 0.5) * 0.02, surface - size * 0.62), rotation, scale.set(size * 1.25, size * 1.1, size * 0.6)), color.multiplyScalar(0.55));
    }
  }
  return moss;
}

// Moss stays the same while doors and windows move, so it is only worked out once.
let grown = { key: '' };
// The wall underneath is measured less often still: only when its material or shape changes.
let measured = { key: '' };

/** getBareWall builds the wall without openings, and is only called when the moss has to grow again. */
export function buildMoss(wall, materials, getBareWall) {
  const { length, height, thickness, finish, openings } = wall;
  const key = JSON.stringify([currentSalt(), finish, length, height, thickness]);
  if (grown.key !== key) {
    const wallKey = JSON.stringify([currentSalt(), { ...finish, amount: 0 }, length, height, thickness]);
    if (measured.key !== wallKey) {
      const { bare, shapes } = getBareWall();
      measured = { key: wallKey, shapes, heights: measureFace(bare, gridOf(wall)) };
      bare.traverse((o) => o.geometry?.dispose());
    }
    grown = { key, ...growMoss(wall, measured) };
  }
  const free = (x, y) => !onOpening(openings, x + length / 2, y, 0.075);
  const [tufts, cushions] = [new Copies(MOST_TUFTS), new Copies(MOST_TUFTS / 2)];
  tufts.addFrom(grown.tufts, free);
  cushions.addFrom(grown.cushions, free);

  const group = new THREE.Group();
  const leaves = tufts.mesh(tuftGeometry(), materials.leaf);
  // The cushions already give the shadow; thousands of leaves would only make it slower.
  leaves.userData.noShadow = true;
  group.add(cushions.mesh(new THREE.SphereGeometry(1, 7, 5), materials.moss), leaves);
  return group;
}
