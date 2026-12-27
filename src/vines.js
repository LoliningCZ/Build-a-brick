// Vines on a wall: from a few strands that hang from the top, over woody stems that climb up from the ground,
// to a wall that is covered in ivy. A little moss grows in the gaps.
// Both grow on the outside only, which is the side that doors and windows open to.
import * as THREE from 'three';
import { Copies, smooth } from './copies.js';
import { strength } from './finishes.js';
import { createNoise } from './noise.js';
import { createRandom, currentSalt } from './random.js';
import { faceAt, ledge, onOpening } from './surface.js';

const LEAF_COLORS = ['#5d7d2c', '#6f9136', '#86a645', '#4d6b27', '#9ab655'].map((c) => new THREE.Color(c));
const CUSHION_COLORS = ['#4f6e28', '#5a7b2d', '#668834'].map((c) => new THREE.Color(c));

const VINE_COLORS = ['#3f6b2a', '#4d7a30', '#5b8a38', '#36602a'].map((c) => new THREE.Color(c));
const IVY_COLORS = ['#2f5a26', '#3a6b2a', '#477c2f', '#558c36', '#6b9c3c', '#8fb04a'].map((c) => new THREE.Color(c));
const STEM_COLOR = new THREE.Color('#5a4a2c');
const WOOD_COLORS = ['#5b4a33', '#675437', '#5f6330', '#6c7634'].map((c) => new THREE.Color(c));

function shapeGeometry(points, faces) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(faces.flat());
  g.computeVertexNormals();
  return g;
}

/** A pointed leaf, folded a little along its middle. It grows along y and faces z. */
const leafGeometry = () => shapeGeometry(
  [[0, 0, 0], [-0.32, 0.45, 0.1], [0, 0.5, 0], [0.32, 0.45, 0.1], [0, 1, 0.06]],
  [[0, 2, 1], [0, 3, 2], [1, 2, 4], [2, 3, 4]],
);

/** An ivy leaf with five points around a slightly sunken middle. */
function ivyGeometry() {
  const half = [[0, 0.06], [0.24, -0.08], [0.46, 0.1], [0.3, 0.32], [0.5, 0.56], [0.2, 0.62], [0, 1]];
  const outline = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  const points = [[0, 0.36, -0.05], ...outline.map(([x, y]) => [x, y, Math.abs(x) * 0.12 + (y > 0.9 ? 0.06 : 0)])];
  return shapeGeometry(points, outline.map((_, i) => [0, i + 1, ((i + 1) % outline.length) + 1]));
}

// The moss in the gaps stays the same while doors and windows move, so it is only worked out once.
let grown = { key: '' };

export function buildVines(wall, seams, materials) {
  const { length, height, openings, finish } = wall;
  const much = strength(finish);
  let random = createRandom(21);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const spread = () => (random() + random() + random()) / 1.5 - 1;
  const top = ledge(wall);
  const [leaves, cushions, vineLeaves, stems] = [new Copies(), new Copies(), new Copies(36000), new Copies(9000)];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const size3 = new THREE.Vector3();
  const turn = new THREE.Euler();
  const rotation = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  const place = (list, x, y, z, angles, scale, color) => {
    rotation.setFromEuler(turn.set(...angles, 'YXZ'));
    list.add(matrix.compose(position.set(x - length / 2, y, z), rotation, size3.set(...scale)), color);
  };

  /** How well moss grows at a place, from 0 to 1: best in the corners, then under the ledge and at the foot. */
  const patches = Array.from({ length: 5 }, () => random() * 10);
  function damp(x, y) {
    const phase = 3;
    const uneven = 0.5 + 0.28 * Math.sin(x * 2.3 + patches[0] + phase) + 0.22 * Math.sin(x * 5.9 + y * 2.1 + patches[1] + phase);
    const toSide = Math.min(x, length - x);
    const toTop = Math.max(0, top.y - y);
    const corner = Math.max(0.3 - toSide, 1 - Math.hypot(toSide / 1.35, toTop / 1.1), 1 - Math.hypot(toSide / 1.25, y / 0.95));
    const under = (1 - smooth(0.05, 0.18 + 0.6 * uneven, toTop)) * smooth(0.15, 0.6, uneven);
    const foot = (1 - smooth(0.05, 0.12 + 0.5 * uneven, y)) * smooth(0.2, 0.65, uneven);
    const spots = 0.3 * smooth(0.68, 0.92, 0.5 + 0.5 * Math.sin(x * 3.1 + y * 2.7 + patches[2] + phase) * Math.cos(y * 3.7 - x * 1.3 + patches[3]));
    return Math.min(1, corner * 1.5 + under * 0.9 + foot * 0.65 + spots);
  }

  /** Fills the gaps between planks or stones. */
  function growInSeams(leaves, cushions) {
    // Outlines hidden behind something else are left out: the core of the wall, and bricks behind plaster.
    const open = seams.filter(([a, b]) => {
      if (Math.abs(a[0] - b[0]) > length - 0.2 && Math.abs(a[1] - top.y) > 0.01 && Math.abs(a[1] - 0.18) > 0.07) return false;
      return finish.shape !== 'exposed' || finish.beams !== 'none' || a[1] < 0.26 || a[1] >= top.y - 0.01;
    });
    // Longer gaps are picked more often, so moss is spread evenly over all of them.
    let total = 0;
    const ends = open.map(([a, b]) => (total += Math.hypot(b[0] - a[0], b[1] - a[1])));
    const tries = Math.min(10000, total * 70);
    for (let i = 0; i < tries; i++) {
      const at = random() * total;
      let [low, high] = [0, ends.length - 1];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (ends[middle] < at) low = middle + 1;
        else high = middle;
      }
      const [a, b] = open[low];
      const t = random();
      const [sx, sy] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const wet = damp(sx, sy);
      if (random() > wet * Math.min(1.2, much)) continue;
      // Where it is dampest, the moss swells out of the gap.
      const loose = 0.006 + 0.016 * wet;
      for (let k = 0; k < 5; k++) {
        const [x, y] = [sx + spread() * loose * 1.6, sy + spread() * loose * 1.6];
        const size = 0.016 + random() * 0.015 + wet * 0.01;
        const around = random() * Math.PI * 2;
        const lean = 0.2 + random() * 0.6;
        const color = pick(LEAF_COLORS);
        if (x < -0.02 || x > length + 0.02 || y < 0.01 || y > height) continue;
        place(leaves, x, y, faceAt(wall, x, y) + 0.004 + random() * 0.012 * wet, [lean, 0, around], [size, size, size], color);
      }
      const size = 0.011 + random() * 0.01 + wet * 0.009;
      const color = pick(CUSHION_COLORS);
      if (sx > 0 && sx < length && sy > 0.01) {
        place(cushions, sx, sy, faceAt(wall, sx, sy) - 0.006, [0, 0, random() * 3], [size * 1.3, size, size * 0.7], color);
      }
    }
  }

  /** A carpet of ivy leaves. It starts under the ledge and in the corners, and reaches the ground last. */
  function growIvy(ivy) {
    const random = createRandom(31);
    const hills = createNoise(32);
    const off = finish.beams === 'none' ? 0.012 : 0.062;
    const step = 0.047;
    // From the bottom up, so every leaf hangs over the ones below it.
    for (let y = 0.05; y < height + 0.02; y += step) {
      for (let x = -0.03; x < length + 0.03; x += step) {
        const [jx, jy, ragged, big, turned, lean, shade, deep] = Array.from({ length: 8 }, random);
        const [px, py] = [x + (jx - 0.5) * step * 1.5, y + (jy - 0.5) * step * 1.5];
        const down = Math.max(0, top.y - py) / top.y;
        const corner = Math.max(0, 1 - Math.min(px, length - px) / 1.1);
        // How far the slider has to be before ivy grows here.
        const needed = 0.98 + 0.72 * down ** 0.85 - 0.24 * corner + (hills(px * 1.15, py * 0.8) - 0.5) * 1.15 + ragged * 0.12;
        const grown = much - Math.min(1.9, needed);
        if (grown < 0) continue;
        const size = (0.062 + big * 0.045) * (0.55 + 0.45 * smooth(0, 0.2, grown)) * (1 + 0.22 * smooth(1.4, 2, much));
        const face = faceAt(wall, Math.max(0, Math.min(length, px)), Math.min(py, height)) + off;
        // Young leaves are bright, and those deep inside are dark.
        const bright = 0.15 + shade * 0.55 + (deep > 0.6 ? 0.25 : 0) - (deep < 0.25 ? 0.2 : 0);
        place(ivy, px, py + size * 0.4, face + deep * 0.045, [0.12 + lean * 0.5, (jx - 0.5) * 0.7, Math.PI + (turned - 0.5) * 1.5], [size, size, size], IVY_COLORS[Math.max(0, Math.min(5, Math.floor(bright * 6)))]);
        // Where it is thick, dark leaves underneath hide the wall.
        if (grown > 0.1 || much > 1.9) {
          const under = size * 1.25;
          place(ivy, px + (lean - 0.5) * step, py + under * 0.3, face, [0.05, 0, Math.PI + (shade - 0.5) * 3], [under, under, under], IVY_COLORS[deep < 0.5 ? 0 : 1]);
        }
        // Along the top it also grows over the ledge.
        if (py > height - step && grown > 0) {
          for (let k = 0; k < 4; k++) place(ivy, px + (k % 2) * 0.02, height + 0.012 + deep * 0.03, top.out * (0.95 - k * 0.42 - jy * 0.25), [-1.25 + lean * 0.5, turned * 6.3, 0], [size, size, size], IVY_COLORS[1 + ((k + Math.floor(shade * 4)) % 4)]);
        }
      }
    }
  }

  // How far a vine has to stand off the wall to hang in front of the frame and sill of an opening.
  const inFront = wall.thickness / 2 + 0.115;

  /** How much a vine hangs in front of a door or window, from 0 to 1. It comes away from the wall gradually. */
  function drapes(x, y) {
    return Math.max(0, ...openings.map((o) => {
      const beside = Math.max(o.x - 0.1 - x, x - o.x - o.width - 0.1, 0);
      const above = Math.max(y - o.y - o.height - 0.1, 0);
      const below = Math.max(o.y - 0.08 - y, 0);
      return (1 - smooth(0, 0.16, beside)) * (1 - smooth(0, 0.3, above)) * (1 - smooth(0, 0.35, below));
    }));
  }

  /** Works out the path and the leaves of a vine that comes over the ledge and hangs down. */
  function growVine(x0, wanted, thick, seed) {
    // Every vine has its own numbers, so changing one leaves the others as they are.
    const random = createRandom(seed);
    const [phase, sway, lean, extra] = [random() * 6, 0.03 + random() * 0.05, (random() - 0.5) * 0.22, random()];
    const off = finish.beams === 'none' ? 0.02 : 0.07;
    const drop = height - top.y;
    const below = openings.find((o) => x0 > o.x - 0.05 && x0 < o.x + o.width + 0.05);
    let long = wanted;
    if (below) {
      const lintel = top.y - below.y - below.height;
      // Long enough to hang over a window, but short above a door, so you can still walk through.
      // Like a curtain, they hang lower towards the sides.
      const fromMiddle = Math.abs((x0 - below.x) / below.width - 0.5) * 2;
      if (below.type === 'window') long = lintel + 0.1 + below.height * (0.12 + 0.3 * fromMiddle ** 2 + 0.25 * extra) * Math.min(1.3, 0.4 + 0.6 * much) * (1 - 0.6 * smooth(1.3, 1.9, much));
      else long = Math.min(wanted + 0.2, lintel + 0.16 + extra * 0.2);
    }
    const points = [{ x: x0, y: height + 0.012, z: top.out * 0.35 }];
    const leavesOnVine = [];
    for (let d = 0; d < long + drop; d += 0.045) {
      const down = Math.max(0, d - drop);
      const x = x0 + lean * down + Math.sin(down * 5.5 + phase) * sway * Math.min(1, down * 3);
      const y = height + 0.012 - d;
      if (y < 0.06) break;
      // Over the edge of the ledge first, then back towards the wall, and out again over a frame.
      const wallward = smooth(0.02, 0.4, down);
      const over = d < drop ? 0 : drapes(x, y);
      const rest = faceAt(wall, x, Math.min(y, top.y - 0.01)) + off;
      const hanging = d < drop ? top.out + 0.014 : (top.out + 0.014) * (1 - wallward) + rest * wallward;
      const taper = 1 - d / (long + drop);
      points.push({ x, y, z: hanging + Math.max(0, inFront - hanging) * over, width: 0.0065 * thick * (0.4 + 0.6 * taper) });
      for (const dir of [1, -1]) {
        const [chance, tilt, big] = [random(), random(), random()];
        if (chance > 0.72) continue;
        leavesOnVine.push({ point: points.length - 1, dir, tilt, big, size: (0.05 + big * 0.045) * (0.5 + 0.5 * taper) });
      }
    }
    // An open window needs room, so its vines can be pushed to the nearest side, like a curtain.
    const toSide = below && (x0 < below.x + below.width / 2 ? below.x - 0.07 - x0 : below.x + below.width + 0.07 - x0);
    const aside = below ? Math.sign(toSide) * Math.min(Math.abs(toSide), 0.5) : 0;
    return { points, leaves: leavesOnVine, opening: below, aside };
  }

  const last = new THREE.Vector3();
  const next = new THREE.Vector3();
  const along = new THREE.Vector3();
  const middle = new THREE.Vector3();
  /** Draws a vine. open is how far the door or window behind it is open, from 0 to 1. */
  function drawVine({ points, leaves: list, opening, aside }, open, leafCopies, stemCopies) {
    const shift = ({ y }) => (opening && open ? aside * open * smooth(-0.3, 0.25, opening.y + opening.height - y) : 0);
    points.forEach((p, i) => {
      next.set(p.x + shift(p) - length / 2, p.y, p.z);
      if (i) {
        along.copy(next).sub(last);
        const long = along.length();
        rotation.setFromUnitVectors(UP, along.divideScalar(long));
        stemCopies.add(matrix.compose(middle.copy(last).add(next).multiplyScalar(0.5), rotation, size3.set(p.width, long * 1.08, p.width)), STEM_COLOR);
      }
      last.copy(next);
    });
    for (const { point, dir, tilt, big, size } of list) {
      const p = points[point];
      const around = Math.PI + dir * (0.5 + tilt * 0.9);
      place(leafCopies, p.x + shift(p) + dir * 0.012, p.y, p.z + 0.008 + big * 0.012, [0.15 + tilt * 0.4, 0, around], [size, size, size], VINE_COLORS[Math.floor(big * VINE_COLORS.length)]);
    }
  }

  /** Woody stems that climb up from the ground, two twisted around each other, with twigs and a little moss. */
  function growStems() {
    const off = finish.beams === 'none' ? 0.018 : 0.07;
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    const link = (a, b, width, color) => {
      start.set(a.x - length / 2, a.y, a.z);
      end.set(b.x - length / 2, b.y, b.z);
      along.copy(end).sub(start);
      const long = along.length();
      if (long < 1e-5) return;
      rotation.setFromUnitVectors(UP, along.divideScalar(long));
      stems.add(matrix.compose(middle.copy(start).add(end).multiplyScalar(0.5), rotation, size3.set(width, long * 1.15, width)), color);
    };
    /** Bends a path around doors and windows, always to the side it started on. */
    const around = (x, y, x0) => {
      let result = x;
      for (const o of openings) {
        const near = (1 - smooth(0, 0.55, o.y - 0.12 - y)) * (1 - smooth(0, 0.55, y - o.y - o.height - 0.14));
        if (!near) continue;
        const side = x0 < o.x + o.width / 2 ? o.x - 0.17 : o.x + o.width + 0.17;
        const beside = x0 < o.x + o.width / 2 ? Math.min(result, side) : Math.max(result, side);
        result += (beside - result) * near;
      }
      return result;
    };
    const blocked = (x, y) => x < 0.04 || x > length - 0.04 || onOpening(openings, x, y, 0.09);

    // Where each stem starts along the wall, how far it leans, and how much it takes before it grows.
    [[0.09, 1.9, 0.7], [0.86, -2.6, 0.85], [0.52, 1.5, 1.05], [0.33, -1.6, 1.2], [0.68, 1.7, 1.3], [0.96, -0.7, 1.4]].forEach(([place0, lean, needed], number) => {
      if (much <= needed) return;
      const own = createRandom(800 + number);
      const x0 = place0 * length;
      const [phase, wave, wide] = [own() * 6, 0.12 + own() * 0.14, 0.022 + own() * 0.012];
      const tall = (top.y - 0.05) * Math.min(1, 0.4 + (much - needed) * 1.3);
      const steps = Math.ceil(tall / 0.05);
      let before = null;
      for (let i = 0; i <= steps; i++) {
        const y = (i / steps) * tall;
        const t = y / top.y;
        // Up first, then along the wall.
        const x = around(x0 + lean * t ** 1.7 + Math.sin(y * 2.3 + phase) * wave, y, x0);
        const [chance, dir, size, kind] = [own(), own() < 0.5 ? -1 : 1, own(), own()];
        if (blocked(x, y)) break;
        const thin = wide * (1 - 0.65 * (y / tall)) * Math.min(1.25, 0.6 + 0.4 * much);
        const z = faceAt(wall, x, y) + off + thin * 0.6;
        const twist = y * 9 + phase;
        const now = {
          a: { x: x + Math.cos(twist) * thin * 0.9, y, z: z + Math.sin(twist) * thin * 0.6 },
          b: { x: x - Math.cos(twist) * thin * 1.1, y, z: z - Math.sin(twist) * thin * 0.6 },
        };
        if (before) {
          link(before.a, now.a, thin, WOOD_COLORS[Math.floor(kind * 4)]);
          link(before.b, now.b, thin * 0.7, WOOD_COLORS[Math.floor(chance * 4)]);
        }
        before = now;
        // Twigs with a few leaves.
        if (chance > 0.24 || i < 5) continue;
        const twig = createRandom(900 + number * 100 + i);
        let from = { x, y, z };
        const long = 0.12 + size ** 1.6 * 0.95;
        for (let d = 0.05; d < long; d += 0.05) {
          const [tx, ty] = [x + dir * d * 0.85, y + d * (1.5 * kind - 0.35) + Math.sin(d * 8 + kind * 6) * 0.045];
          const [leaf, turned, big] = [twig(), twig(), twig()];
          if (blocked(tx, ty) || ty < 0.03 || ty > top.y - 0.02) break;
          const to = { x: tx, y: ty, z: faceAt(wall, tx, ty) + off };
          link(from, to, 0.0055 * (1 - (0.6 * d) / long), STEM_COLOR);
          if (leaf < 0.75) {
            const s = 0.045 + big * 0.045;
            place(vineLeaves, tx, ty, to.z + 0.012, [0.2 + turned * 0.4, 0, Math.PI + (turned - 0.5) * 2.4], [s, s, s], VINE_COLORS[Math.floor(big * 4)]);
          }
          from = to;
        }
      }
    });
  }

  const key = JSON.stringify([currentSalt(), finish, length, height, wall.thickness]);
  if (grown.key !== key) {
    grown = { key, leaves: new Copies(), cushions: new Copies(), ivy: new Copies(28000) };
    growInSeams(grown.leaves, grown.cushions);
    growIvy(grown.ivy);
  }
  // Start again from a fixed number: the step above is often skipped, and the vines must not change with it.
  random = createRandom(22);
  const free = (x, y) => !onOpening(openings, x + length / 2, y, 0.08);
  leaves.addFrom(grown.leaves, free);
  cushions.addFrom(grown.cushions, free);
  // Leaves may hang over the edge of a frame, but not in front of the glass.
  vineLeaves.addFrom(grown.ivy, (x, y) => !onOpening(openings, x + length / 2, y, 0.055));
  const allVines = [];
  // Every place along the wall has one vine of its own, which appears when the slider is far enough.
  // They are longest and closest together near the corners, and every window gets a curtain.
  const apart = 0.13;
  for (let i = 0; i < length / apart - 2; i++) {
    const own = createRandom(500 + i);
    const [move, rank, long, thick] = [own(), own(), own(), own()];
    const x = 0.15 + (i + move * 0.8) * apart;
    const corner = Math.max(0, 1 - Math.min(x, length - x) / 0.95);
    const below = openings.find((o) => o.type === 'window' && x > o.x - 0.04 && x < o.x + o.width + 0.04);
    // On a wall full of ivy, windows are kept clear.
    const share = below ? Math.min(0.42, 0.4 * much) - 0.36 * smooth(1.3, 1.9, much) : much * (0.17 + 0.42 * corner);
    const always = i === 2 || i === Math.floor(length / apart) - 6;
    if (rank > share && !always) continue;
    const reach = (0.25 + long * 0.7 + corner * long * 0.95) * (0.45 + 0.55 * much);
    allVines.push(growVine(x, reach, 0.75 + thick * 0.45, 700 + i));
  }
  growStems();
  for (const vine of allVines) if (!vine.opening) drawVine(vine, 0, vineLeaves, stems);
  // A few tufts on top of the ledge, also where the vines come from.
  for (let i = 0; i < 7; i++) {
    const cx = ((i + random()) / 7) * length;
    const wide = 0.12 + random() * 0.24;
    for (let k = 0; k < 420 * wide * Math.min(1, 0.3 + 0.7 * much); k++) {
      const x = cx + spread() * wide;
      const z = (0.25 + spread() * 0.7) * top.out;
      const size = 0.018 + random() * 0.026;
      if (k % 6 === 0) place(cushions, x, height, z, [0, 0, 0], [size * 1.5, size * 0.7, size * 1.5], pick(CUSHION_COLORS));
      place(leaves, x, height + 0.008 + random() * 0.02, z, [-1.1 + random() * 0.7, random() * 6.3, 0], [size, size, size], pick(LEAF_COLORS));
    }
  }

  const group = new THREE.Group();
  group.add(
    cushions.mesh(new THREE.IcosahedronGeometry(1, 1), materials.moss),
    leaves.mesh(leafGeometry(), materials.leaf),
    stems.mesh(new THREE.CylinderGeometry(1, 1, 1, 6), materials.moss),
    vineLeaves.mesh(ivyGeometry(), materials.leaf),
  );

  // Vines over a door or window are kept apart, because they move when it opens.
  const draped = allVines.filter((vine) => vine.opening);
  if (draped.length) {
    const [drapedLeaves, drapedStems] = [new Copies(5000), new Copies(5000)];
    const draw = (opennessOf) => {
      drapedLeaves.clear();
      drapedStems.clear();
      for (const vine of draped) drawVine(vine, opennessOf(vine.opening.id), drapedLeaves, drapedStems);
    };
    draw(() => 0);
    const meshes = [drapedStems.mesh(new THREE.CylinderGeometry(1, 1, 1, 5), materials.moss), drapedLeaves.mesh(ivyGeometry(), materials.leaf)];
    for (const mesh of meshes) mesh.frustumCulled = false;
    group.add(...meshes);
    group.userData.makeWay = (opennessOf) => {
      draw(opennessOf);
      [drapedStems, drapedLeaves].forEach((copies, i) => {
        meshes[i].instanceMatrix.array.set(copies.matrices.subarray(0, copies.count * 16));
        meshes[i].userData.bend?.(meshes[i].instanceMatrix.array, copies.count);
        meshes[i].instanceMatrix.needsUpdate = true;
      });
    };
  }
  return group;
}
