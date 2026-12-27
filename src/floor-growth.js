// What lies or grows on a floor: moss in the joints, straw, gravel, leaves, and the crumbs in the dust.
// Everything has a fixed place on the land, so nothing jumps when the walls of the room move.
import * as THREE from 'three';
import { Copies, smooth } from './copies.js';
import { chance } from './floor-patterns.js';
import { BRIGHT, DARK, GREEN, tuftGeometry } from './moss.js';
import { createNoise } from './noise.js';
import { boundsOf } from './outline.js';
import { createFixedRandom } from './random.js';

const CELL = 0.0175;
const MOST_TUFTS = 45000;

/** Moss starts in the joints and along the walls, creeps over the edges, and forms cushions where it does well. */
export function growOnFloor({ area: [x0, y0, x1, y1], contains, near, top, bed, seams, much }, materials, earth) {
  const [hills, edges, tones, patches] = [createNoise(172), createNoise(173), createNoise(174), createNoise(175)];
  // The squares lie on fixed places of the pattern.
  const [c0, r0] = [Math.floor(x0 / CELL), Math.floor(y0 / CELL)];
  const [columns, rows] = [Math.ceil(x1 / CELL) - c0, Math.ceil(y1 / CELL) - r0];
  const depth = new Float32Array(columns * rows).fill(-1);
  const wet = (x, y) => 0.13 * (1 - near(x, y)) ** 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [x, y] = [(c + c0 + 0.5) * CELL, (r + r0 + 0.5) * CELL];
      depth[r * columns + c] = (patches(x * 0.95 + 11, y * 0.95 + 7) + wet(x, y) + 0.17 * (much - 1) - (earth ? 0.56 : 0.66)) * 0.36;
    }
  }
  const lush = 0.03 * (0.45 + 0.75 * much);
  for (const shape of seams) {
    const size = boundsOf(shape);
    const most = Math.min(size[2] - size[0], size[3] - size[1]) * 0.35 + 0.006;
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.025));
      for (let s = 0; s < steps; s++) {
        const [x, y] = [a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps];
        const reach = Math.min(most, lush * smooth(0.34, 0.74, hills(x * 1.05 + 40, y * 1.05 + 40) + wet(x, y) + 0.2 * (much - 1)) * 1.5 - 0.003);
        if (reach <= 0) continue;
        const [c, r] = [x / CELL - c0, y / CELL - r0];
        const wide = Math.ceil(reach / CELL) + 1;
        for (let q = Math.max(0, Math.floor(r) - wide); q <= Math.min(rows - 1, r + wide); q++) {
          for (let p = Math.max(0, Math.floor(c) - wide); p <= Math.min(columns - 1, c + wide); p++) {
            const inside = reach + CELL * 0.35 - Math.hypot(p + 0.5 - c, q + 0.5 - r) * CELL;
            if (inside > depth[q * columns + p]) depth[q * columns + p] = inside;
          }
        }
      }
    });
  }

  const mossy = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const cell = r * columns + c;
      if (depth[cell] < -0.03) continue;
      const [x, y] = [(c + c0) * CELL, (r + r0) * CELL];
      depth[cell] += (edges(x * 7 + 30, y * 7) - 0.54) * 0.06 + (edges(x * 27, y * 27) - 0.5) * 0.03;
      if (depth[cell] > 0 && contains(x + CELL / 2, y + CELL / 2)) mossy.push(cell);
    }
  }

  const [tufts, cushions] = [new Copies(MOST_TUFTS), new Copies(MOST_TUFTS / 2)];
  const share = Math.min(1, MOST_TUFTS / (mossy.length * 1.05));
  const larger = Math.min(1.8, share ** -0.5);
  const [matrix, position, scale, rotation, turn, color] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Color()];
  for (const cell of mossy) {
    const [c, r] = [(cell % columns) + c0, Math.floor(cell / columns) + r0];
    const [jx, jy, spin, pick, shade, big] = [0, 1, 2, 3, 4, 5].map((k) => chance(c, r, 800 + k));
    const [x, y] = [(c + jx) * CELL, (r + jy) * CELL];
    const thick = smooth(0, 0.04, depth[cell]);
    const lumps = edges(c * CELL * 16 + 40, r * CELL * 16);
    const surface = (depth[cell] < 0.012 ? (top + bed) / 2 : top) + 0.024 * thick * lumps * 1.4;
    const fresh = smooth(0.42, 0.68, tones(x * 1.7 + 20, y * 1.7) * 0.75 + lumps * 0.25);
    const light = (0.25 + 0.75 * thick) * (0.55 + 0.45 * lumps) + (shade - 0.5) * 0.5;
    color.copy(DARK).lerp(GREEN, Math.min(1, Math.max(0, light * 1.4))).lerp(BRIGHT, Math.min(1, Math.max(0, fresh * (light + 0.1))));
    if (pick < share) {
      const size = (0.0145 + big * 0.011 + thick * 0.005) * larger;
      rotation.setFromEuler(turn.set((jy - 0.5) * 0.9, (jx - 0.5) * 0.9, spin * 6.3));
      tufts.add(matrix.compose(position.set(x, y, surface), rotation, scale.set(size, size, size * 1.1)), color);
    }
    if (((c + r) & 1) === 0 && shade < share * 0.95) {
      const size = (0.016 + 0.01 * thick) * (0.8 + big * 0.5) * larger;
      cushions.add(matrix.compose(position.set(x, y, surface - size * 0.55), rotation.identity(), scale.set(size * 1.3, size * 1.2, size * 0.6)), color.multiplyScalar(0.55));
    }
  }
  return finish([cushions.mesh(new THREE.SphereGeometry(1, 5, 3), materials.moss), tufts.mesh(tuftGeometry(), materials.leaf)]);
}

function finish(meshes) {
  for (const mesh of meshes) {
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
  }
  return meshes;
}

/** A stalk of straw: a thin roof of two sides, as light as a shape can be. */
function stalkGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -1, 0, 0.5, -1, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 1, 0, 0.5, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, -0.7, 0.7, 0, -0.7, 0.7, 0, 0, 1, 0, 0, 1, 0, 0.7, 0.7, 0, 0.7, 0.7], 3));
  g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]);
  return g;
}

function leafGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.3, 0.32, 0.1, 0, 0.45, 0, 0.3, 0.32, 0.1, -0.2, 0.72, 0.1, 0.2, 0.72, 0.1, 0, 1, 0.08], 3));
  g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 5, 2, 5, 6, 2, 6, 4]);
  g.computeVertexNormals();
  return g;
}

const range = (random, from, to) => from + random() * (to - from);

/**
 * What is scattered over each kind of ground. each is how many there are on a square metre, most how many there can be
 * at all, and lie gives the turn and the size of one, or null for a bare spot.
 */
const LITTER = {
  packed: [{ each: 30, most: 4000, shape: 'stone', colors: (tints) => tints, light: [1, 1.5], lie: (random) => stone(random, 0.006 + random() ** 4 * 0.03) }],
  straw: [{
    each: 1500, most: 52000, shape: 'stalk', colors: () => ['#d9bb6a', '#c9a751', '#e6cf88', '#b8954a', '#cdb067'], light: [0.75, 1.15],
    lie: (random, patch) => (random() > 0.35 + patch * 0.95 ? null : { up: random() * 0.022, turn: [0, (random() - 0.5) * 0.25, random() * 6.3], size: [range(random, 0.08, 0.26), 0.003, 0.0035] }),
  }],
  sand: [{ each: 90, most: 9000, shape: 'stone', colors: (tints) => tints, light: [0.8, 1.3], lie: (random) => stone(random, 0.003 + random() ** 6 * 0.018) }],
  gravel: [{ each: 1000, most: 34000, shape: 'stone', colors: (tints) => tints, light: [0.75, 1.35], lie: (random) => ({ ...stone(random, range(random, 0.009, 0.02)), up: random() * 0.008 - 0.004 }) }],
  leaves: [
    { each: 60, most: 5000, shape: 'stone', colors: (tints) => tints, light: [0.7, 1.3], lie: (random) => stone(random, 0.004 + random() ** 3 * 0.014) },
    {
      each: 460, most: 26000, shape: 'leaf', colors: () => ['#b5652b', '#c98a35', '#8a4a26', '#a33d25', '#d3a544', '#6f5a2e', '#7d5a34'], light: [0.7, 1.15],
      lie: (random, patch) => {
        if (random() > patch * 1.25 + 0.1) return null;
        const size = range(random, 0.045, 0.1);
        return { up: 0.004 + random() * 0.02, turn: [(random() - 0.5) * 0.5, (random() - 0.5) * 0.6, random() * 6.3], size: [size, size, size] };
      },
    },
    { each: 7, most: 900, shape: 'stick', colors: () => ['#5a4630', '#6d563b'], light: [0.8, 1.2], lie: (random) => ({ up: 0.008, turn: [0, 0, random() * 6.3], size: [0.006, range(random, 0.1, 0.4), 0.006] }) },
  ],
  dust: [{ each: 34, most: 6000, shape: 'stone', colors: () => ['#b3a68c', '#9c8f78', '#c9bda5', '#7e7263'], light: [0.8, 1.1], byAmount: true, lie: (random) => stone(random, 0.0025 + random() ** 4 * 0.011) }],
};
const stone = (random, size) => ({ up: 0, turn: [random() * 3, random() * 3, random() * 6], size: [size, size * range(random, 0.7, 1), size * 0.75] });
const SHAPES = {
  stone: () => new THREE.IcosahedronGeometry(1, 0),
  stalk: stalkGeometry,
  leaf: leafGeometry,
  stick: () => new THREE.CylinderGeometry(1, 0.6, 1, 5),
};

export function litter(kind, type, { area: [x0, y0, x1, y1], contains, near, top, much }, materials) {
  const size = (x1 - x0) * (y1 - y0);
  const [matrix, position, scale, rotation, turn, color] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Color()];
  // Thick and thin places.
  const patch = (x, y) => 0.5 + 0.25 * Math.sin(x * 1.9 + 1.3 * Math.sin(y * 1.2)) + 0.25 * Math.sin(y * 2.3 + 1.7 * Math.cos(x) + 2);
  return finish((LITTER[kind] ?? []).map(({ each, most, shape, colors, light, lie, byAmount }, number) => {
    const density = Math.min(each, most / size) * (byAmount ? much : 1);
    const palette = colors(type.tints).map((tint) => new THREE.Color(tint));
    const copies = new Copies(Math.ceil(density * (size + 4 * (x1 - x0 + y1 - y0) + 16)));
    const step = 0.5;
    for (let j = Math.floor(y0 / step); j * step < y1; j++) {
      for (let i = Math.floor(x0 / step); i * step < x1; i++) {
        const random = createFixedRandom(chance(i, j, 900 + number) * 1e9);
        for (let n = density * step * step; n > 0; n--) {
          const [last, corner, x, y, tone, lightness] = [random(), random(), (i + random()) * step, (j + random()) * step, random(), random()];
          const place = lie(random, patch(x, y));
          if (!place || last > n || !contains(x, y)) continue;
          // Crumbs gather in the corners.
          if (byAmount && corner < near(x, y) * 0.75) continue;
          color.copy(palette[Math.floor(tone * palette.length)]).multiplyScalar(light[0] + (light[1] - light[0]) * lightness);
          copies.add(matrix.compose(position.set(x, y, top + place.up), rotation.setFromEuler(turn.set(...place.turn, 'ZYX')), scale.set(...place.size)), color);
        }
      }
    }
    return copies.mesh(SHAPES[shape](), shape === 'leaf' || shape === 'stalk' ? materials.leaf : materials.moss);
  }));
}
