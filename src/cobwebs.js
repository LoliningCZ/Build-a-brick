// A few old cobwebs: silky sheets of fine threads stretched across a corner, with some loose strands.
// A web only hangs where it has something to hold on to: in the angle between a post and the ledge, in the
// corner of a frame, along the ledge, from its lip to the wall behind it, or from the wall down to the ground.
// All of them are on the outside of the wall.
import * as THREE from 'three';
import { beamLines } from './beams.js';
import { curvesWindows } from './curve.js';
import { strength } from './finishes.js';
import { measureFace } from './measure.js';
import { createRandom } from './random.js';
import { faceAt, ledge, onOpening, roomBelow } from './surface.js';
import { lookOf, shapeIn, shuttersIn } from './window-looks.js';

/** Webs need straight edges and corners to hold on to, and nothing in front of the window. */
const holdsWebs = (wall, opening) => shapeIn(wall, opening) === 'straight' && (opening.type === 'door' || (shuttersIn(wall, opening) === 'none' && !lookOf(opening).extras.length));

const ACROSS = 16;
const ALONG = 10;

/** structure is the finished wall without its doors and windows. taken is the space they need with everything around them. */
export function buildCobwebs(wall, materials, structure, taken = wall.openings) {
  const { length, thickness, openings, finish } = wall;
  const top = ledge(wall);
  const much = strength(finish);
  const scale = 0.85 + 0.35 * much;
  const group = new THREE.Group();
  // Where new silk goes, and the loose threads that belong to it.
  let into = { group, strands: [] };

  /** A single loose thread with small kinks. It hangs through when it has slack. */
  const strand = (a, b, slack, random) => {
    let last = a;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12;
      const kink = i < 12 ? 0.006 : 0;
      const next = a.map((v, k) => v + (b[k] - v) * t + (random() - 0.5) * kink - (k === 1 ? 4 * t * (1 - t) * slack : 0));
      into.strands.push(...last, ...next);
      last = next;
    }
  };

  const addSilk = (position, uv, index) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, materials.web);
    mesh.userData.noShadow = true;
    into.group.add(mesh);
  };

  const finishThreads = () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(into.strands, 3));
    into.group.add(new THREE.LineSegments(geometry, materials.thread));
  };

  /**
   * A web across a corner, held by two arms that are given as the way from the corner to their ends.
   * Its free edge is pulled inwards between the ends, and bow is how far it bulges, as [x, y, z].
   */
  function sheet(corner, armA, armB, bow, seed) {
    const random = createRandom(seed);
    // Two thin layers at different depths look much softer than one.
    for (let layer = 0; layer < 2; layer++) {
      const [size, pull, wave] = [1 - layer * (0.2 + random() * 0.15), 0.24 + random() * 0.14, random() * 6];
      const position = [];
      const uv = [];
      const index = [];
      for (let j = 0; j <= ALONG; j++) {
        for (let i = 0; i <= ACROSS; i++) {
          const [s, t] = [i / ACROSS, j / ALONG];
          const uneven = 1 + 0.07 * Math.sin(s * 9 + wave) * Math.sin(s * Math.PI);
          const u = ((1 - s) ** 2 + 2 * s * (1 - s) * pull) * t * size * uneven;
          const v = (s ** 2 + 2 * s * (1 - s) * pull) * t * size * uneven;
          const out = Math.sin(s * Math.PI) * t * (2 - t) * (layer ? 0.35 : 1);
          corner.forEach((c, k) => position.push(c + armA[k] * u + armB[k] * v + bow[k] * out));
          // Every web shows another part of the threads.
          uv.push(((seed * 0.37 + layer * 0.5) % 1) + s, t);
          if (i < ACROSS && j < ALONG) {
            const at = j * (ACROSS + 1) + i;
            index.push(at, at + 1, at + ACROSS + 2, at, at + ACROSS + 2, at + ACROSS + 1);
          }
        }
      }
      addSilk(position, uv, index);
    }
    const end = (arm, far) => corner.map((c, k) => c + arm[k] * far);
    // Threads that hold the web, and one that came loose and hangs down.
    strand(end(armA, 1.25), end(armB, 0.55), 0.01, random);
    strand(end(armA, 0.6), end(armB, 1.3), 0.02, random);
    if (armB[1] > 0) return;
    const from = end(armA, 0.35 + random() * 0.4);
    const drop = Math.hypot(...armB) * (0.45 + random() * 0.4);
    strand(from, [from[0] + (random() - 0.5) * 0.05, from[1] - drop, from[2]], 0, random);
  }

  // The real surface under the ledge and under the window sills, measured only when it is needed.
  const CELL = 0.02;
  const grid = { x: -length / 2, y: 0, columns: Math.ceil(length / CELL), rows: Math.ceil(top.y / CELL), cell: CELL };
  let heights = null;
  const surface = (x, y, most) => {
    heights ??= measureFace(structure, grid);
    let out = 0;
    // The highest of the places around it, so the silk never sinks into a stone.
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = Math.min(grid.columns - 1, Math.max(0, Math.floor((x - grid.x) / CELL) + dc));
        const r = Math.min(grid.rows - 1, Math.max(0, Math.floor(y / CELL) + dr));
        out = Math.max(out, heights[r * grid.columns + c]);
      }
    }
    return Math.min(out, most) + 0.003;
  };

  /**
   * Silk under something that sticks out, such as the ledge: it runs from the lip down to the wall.
   * y is the lower side of that thing and out is how far its lip is from the middle of the wall.
   */
  const hangingWeb = (middle, y0, out, wide, most, seed) => {
    const random = createRandom(seed);
    const from = Math.max(0.02, Math.min(length - 0.02 - wide, middle - wide / 2));
    // It stays above doors and windows.
    const high = Math.min(most, ...[0, 0.25, 0.5, 0.75, 1].map((s) => roomBelow(taken, from + wide * s, y0 - 0.001, 0.08) - 0.01));
    if (high < 0.05) return;
    const columns = Math.round(wide / 0.025);
    const wave = random() * 6;
    const lean = 0.35 + random() * 0.3;
    const lip = out - 0.004;
    // It is tied to the wall at a few points, with the edge pulled up between them.
    const ties = 3 + Math.round(random());
    const drop = (s) => {
      const whole = Math.min(1, s < lean ? s / lean : (1 - s) / (1 - lean)) ** 0.7;
      return high * whole * (1 - 0.34 * Math.abs(Math.sin(s * Math.PI * ties + wave)) ** 0.8) + 0.004;
    };
    const point = (s, t) => {
      const x = from + wide * s - length / 2;
      const wallAt = surface(x, y0 - drop(s), out);
      // Pulled in towards the angle under the ledge.
      const [near, far] = [(1 - t) ** 2 + t * (1 - t) * 0.9, t ** 2 + t * (1 - t) * 0.9];
      const inner = 1 - near - far;
      return [x, y0 - 0.002 - drop(s) * far, Math.max(wallAt * (inner + far) + lip * near, surface(x, y0 - drop(s) * far, out))];
    };
    // A shorter layer in front of the long one makes it soft, and a thick old web has one more.
    for (let layer = 0; layer < (much > 1.1 ? 3 : 2); layer++) {
      const [position, uv, index] = [[], [], []];
      for (let j = 0; j <= ALONG; j++) {
        for (let i = 0; i <= columns; i++) {
          const [s, t] = [i / columns, j / ALONG];
          const [x, y, z] = point(s, t);
          const short = 1 - layer * 0.27;
          position.push(x, y0 - (y0 - y) * short, z + layer * 0.003);
          uv.push(((seed * 0.37 + layer * 0.41) % 1) + s * wide * 1.4, 0.2 + 0.8 * t);
          if (i < columns && j < ALONG) {
            const at = j * (columns + 1) + i;
            index.push(at, at + 1, at + columns + 2, at, at + columns + 2, at + columns + 1);
          }
        }
      }
      addSilk(position, uv, index);
    }
    // Threads from the lip to the wall, and loose ends.
    for (let i = 0; i < 4; i++) {
      const [a, b] = [0.08 + random() * 0.84, 0.08 + random() * 0.84];
      strand(point(a, 0), point(b, 1), 0, random);
    }
    for (let i = 0; i < 1 + Math.round(much); i++) {
      const loose = point(0.1 + random() * 0.8, 0);
      const long = Math.min(high * (0.7 + random() * 0.8), roomBelow(taken, loose[0] + length / 2, y0 - 0.001, 0.08));
      strand(loose, [loose[0] + (random() - 0.5) * 0.04, loose[1] - long, loose[2]], 0, random);
    }
  };

  // Corner posts and beams stand out from the wall. Only beside those is there a corner under the ledge.
  const beams = finish.beams !== 'none';
  const posts = [];
  if (beams) {
    for (const { points, width } of beamLines(finish.beams, length, top.y)) {
      if (points.length === 2 && points[0][0] === points[1][0] && Math.max(points[0][1], points[1][1]) > top.y - 0.01) posts.push({ x: points[0][0], half: width / 2 });
    }
  } else if (finish.material === 'wood') {
    posts.push({ x: 0.105, half: 0.105 }, { x: length - 0.105, half: 0.105 });
  }
  const raised = beams ? 0.066 : 0.014;

  /** A web between a post and the ledge, on the side of the post that dir points to. */
  const postWeb = (post, dir, wide, high, seed) => {
    const x = post.x + dir * post.half;
    const next = Math.min(...posts.map((other) => (other.x - post.x) * dir - other.half - post.half).filter((room) => room > 0));
    const across = Math.min(wide, next * 0.8);
    if (across < 0.15) return;
    const down = Math.min(high * Math.min(1, across / wide + 0.25), roomBelow(taken, x + dir * 0.05, top.y - 0.001, 0.06) - 0.02);
    if (down < 0.12 || onOpening(taken, x + dir * across * 0.5, top.y - down * 0.3, 0.05)) return;
    const face = faceAt(wall, x + dir * 0.05, top.y - down) + raised;
    const lip = Math.max(top.out - 0.004, face + 0.01);
    sheet([x - length / 2, top.y - 0.002, face], [dir * across, 0, lip - face], [0, -down, 0], [0, 0, 0.05], seed);
  };

  /** Silk at the foot of the wall: it is tied to the wall at the top and spreads out onto the ground. */
  const footWeb = (middle, wide, most, seed) => {
    const random = createRandom(seed);
    const from = Math.max(0.02, Math.min(length - 0.02 - wide, middle - wide / 2));
    let high = most;
    for (const o of openings) {
      if (o.x - 0.07 > from + wide || o.x + o.width + 0.07 < from) continue;
      // Below a window it stays lower; in front of a door it would be in the way.
      high = Math.min(high, o.y - 0.12);
    }
    if (high < 0.2) return;
    const columns = Math.round(wide / 0.03);
    const [wave, ties, lean] = [random() * 6, 2 + Math.round(random() * 2), 0.3 + random() * 0.4];
    const reach = 0.16 + random() * 0.14;
    const point = (s, t) => {
      const whole = Math.min(1, s < lean ? s / lean : (1 - s) / (1 - lean)) ** 0.5;
      const up = high * whole * (1 - 0.5 * Math.abs(Math.sin(s * Math.PI * ties + wave)) ** 0.8) * (0.85 + 0.15 * Math.sin(s * 8 + wave * 3)) + 0.01;
      const x = from + wide * s - length / 2;
      // Pulled in towards the angle between the wall and the ground.
      const [ground, tied] = [(1 - t) ** 2 + t * (1 - t) * 0.5, t ** 2 + t * (1 - t) * 0.5];
      const y = 0.005 + up * tied;
      return [x, y, surface(x, y, thickness) + reach * (0.3 + 0.7 * whole) * ground];
    };
    for (let layer = 0; layer < (much > 1.1 ? 3 : 2); layer++) {
      const [position, uv, index] = [[], [], []];
      for (let j = 0; j <= ALONG; j++) {
        for (let i = 0; i <= columns; i++) {
          const [s, t] = [i / columns, j / ALONG];
          const [x, y, z] = point(s, t * (1 - layer * 0.14));
          position.push(x, y, z + layer * 0.003);
          uv.push(((seed * 0.37 + layer * 0.41) % 1) + s * wide * 1.4, 0.4 + 0.6 * t);
          if (i < columns && j < ALONG) {
            const at = j * (columns + 1) + i;
            index.push(at, at + 1, at + columns + 2, at, at + columns + 2, at + columns + 1);
          }
        }
      }
      addSilk(position, uv, index);
    }
    for (let i = 0; i < 5; i++) strand(point(0.05 + random() * 0.9, 0), point(0.15 + random() * 0.7, 1), 0, random);
  };

  /** A web between a post and the sill at the foot of the wall. */
  const postFoot = (post, dir, wide, high, seed) => {
    const x = post.x + dir * post.half;
    if (onOpening(taken, x + dir * wide * 0.5, 0.2, wide * 0.5) || onOpening(taken, x + dir * 0.1, high * 0.8, 0.1)) return;
    const face = thickness / 2 + (beams ? 0.062 : 0.046);
    sheet([x - length / 2, 0.02, face], [dir * wide, 0, 0.02], [0, high, 0], [0, 0, 0.03], seed);
  };

  /** A torn veil that hangs from the ledge onto the frame of a door or window below it. */
  const veil = ({ x, y, width, height }, seed) => {
    const random = createRandom(seed);
    const [high, low] = [top.y - 0.002, y + height + 0.065];
    if (high - low < 0.12 || high - low > 1.1) return;
    const wide = Math.min(width * 0.95, 1.1 + random() * 0.5);
    const from = x + (width - wide) * random() - length / 2;
    const [left, right, bend] = [0.05 + random() * 0.2, 0.05 + random() * 0.2, random() * 6];
    const [front, back] = [top.out - 0.004, thickness / 2 + 0.052];
    const point = (s, t) => {
      // Both sides are pulled in, and it hangs through a little.
      const pull = Math.sin(t * Math.PI * 0.85);
      const [a, b] = [left * pull + 0.02 * Math.sin(t * 9 + bend), 1 - right * pull + 0.02 * Math.sin(t * 7 + bend * 2)];
      return [from + wide * (a + (b - a) * s), high + (low - high) * t, front + (back - front) * t - 0.02 * Math.sin(t * Math.PI)];
    };
    const [position, uv, index] = [[], [], []];
    for (let j = 0; j <= ALONG; j++) {
      for (let i = 0; i <= ACROSS; i++) {
        position.push(...point(i / ACROSS, j / ALONG));
        uv.push(((seed * 0.37) % 1) + (i / ACROSS) * wide, 0.12 + (j / ALONG) * 0.6);
        if (i < ACROSS && j < ALONG) {
          const at = j * (ACROSS + 1) + i;
          index.push(at, at + 1, at + ACROSS + 2, at, at + ACROSS + 2, at + ACROSS + 1);
        }
      }
    }
    addSilk(position, uv, index);
    for (let i = 0; i < 6; i++) strand(point(random(), 0), point(random(), 1), 0, random);
  };

  // The corners at both ends come first. After them, more and more places along the ledge fill up, until
  // their webs grow into each other. Every place keeps its own web while the others appear.
  if (posts.length) {
    const ends = [posts.reduce((a, b) => (b.x < a.x ? b : a)), posts.reduce((a, b) => (b.x > a.x ? b : a))];
    postWeb(ends[0], 1, 0.95 * scale, 0.72 * scale, 11);
    if (much >= 0.35) postWeb(ends[1], -1, 0.8 * scale, 0.6 * scale, 23);
    if (much >= 0.2) postFoot(ends[1], -1, 0.75 * scale, 0.72 * scale, 27);
    if (much >= 0.5) postFoot(ends[0], 1, 0.65 * scale, 0.6 * scale, 29);
  }
  const count = Math.max(1, Math.round(length / 0.72));
  // Neighbours are far apart in the order in which they appear.
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => ((a * 0.618 + 0.4) % 1) - ((b * 0.618 + 0.4) % 1));
  for (let i = 0; i < count; i++) {
    const random = createRandom(500 + i);
    const [move, size, deep] = [random() - 0.5, random(), random()];
    const needed = 0.05 + (1.25 * order.indexOf(i)) / count;
    if (much < needed) continue;
    const middle = ((i + 0.5 + move * 0.5) / count) * length;
    const young = 0.75 + 0.25 * Math.min(1, (much - needed) / 0.5);
    const [wide, high] = [(0.6 + size * 0.5) * scale * young, (0.15 + deep ** 2 * 0.4) * scale * young];
    const post = beams && posts.find((p) => p.x > 0.3 && p.x < length - 0.3 && Math.abs(p.x - middle) < 0.36);
    if (post) postWeb(post, i % 2 ? 1 : -1, wide * 0.8, high * 1.5, 40 + i * 12);
    else hangingWeb(middle, top.y, top.out, wide, high, 40 + i * 12);
  }

  // The same along the ground, where the first web comes a little later.
  const places = Math.max(1, Math.round(length / 0.95));
  const later = Array.from({ length: places }, (_, i) => i).sort((a, b) => ((a * 0.618 + 0.75) % 1) - ((b * 0.618 + 0.75) % 1));
  for (let i = 0; i < places; i++) {
    const random = createRandom(700 + i);
    const [move, size, tall] = [random() - 0.5, random(), random()];
    const needed = 0.1 + (1.4 * later.indexOf(i)) / places;
    if (much < needed) continue;
    const young = 0.8 + 0.2 * Math.min(1, (much - needed) / 0.5);
    footWeb(((i + 0.5 + move * 0.5) / places) * length, (0.8 + size * 0.5) * scale * young, (0.44 + tall * 0.22) * scale * young, 81 + i * 12);
  }

  openings.forEach((opening, i) => {
    if (!holdsWebs(wall, opening)) return;
    const { x, y, width, type } = opening;
    const number = Number(opening.id) || 0;
    if (much >= 1.1 + Math.min(i, 3) * 0.15) veil(opening, 61 + number * 5);
    // Under the sill of a window.
    if (type === 'window' && much >= 0.6 + Math.min(i, 3) * 0.15) {
      const wide = Math.min(width * 0.8, 0.7 * scale);
      hangingWeb(x + width * (number % 2 ? 0.3 : 0.7), y - 0.06, thickness / 2 + 0.095, wide, 0.24 * scale, 63 + number * 5);
    }
  });
  finishThreads();

  // In the corners of each frame. Doors and windows swing out through these, so they shrink into their corner in time.
  const corners = [];
  openings.forEach((opening, i) => {
    const { id, type, x, y, width, height } = opening;
    if (!holdsWebs(wall, opening)) return;
    const number = Number(id) || 0;
    const door = type === 'door';
    const jamb = door ? (width >= 2.7 ? 0.19 : 0.13) : 0.08;
    const size = Math.min(0.5, width * 0.42, height * 0.42) * scale;
    const web = (dir, above, seed) => {
      into = { group: new THREE.Group(), strands: [] };
      into.group.position.set((dir > 0 ? x + jamb : x + width - jamb) - length / 2, above ? y + height - jamb : y + 0.052, thickness / 2 + 0.03);
      sheet([0, 0, 0], [dir * size, 0, above ? 0 : 0.02], [0, above ? -size * 0.8 : size * 0.85, 0], [0, 0, above ? -0.03 : -0.05], seed);
      finishThreads();
      group.add(into.group);
      // It turns with its door or window when the wall is bent.
      into.group.userData.opening = !door && curvesWindows(wall)
        ? { x: into.group.position.x + (dir * size) / 2, width: size }
        : { x: x + width / 2 - length / 2, width };
      corners.push({ id, web: into.group });
    };
    const dir = number % 2 ? 1 : -1;
    const late = Math.min(i, 3) * 0.12;
    if (much >= 0.3 + late) web(dir, true, 31 + number * 5);
    if (!door && much >= 0.7 + late) web(-dir, false, 34 + number * 5);
    if (much >= 1.1 + late) web(-dir, true, 33 + number * 5);
    if (!door && much >= 1.4 + late) web(dir, false, 32 + number * 5);
  });
  group.userData.makeWay = (opennessOf) => {
    for (const { id, web } of corners) {
      const left = 1 - opennessOf(id);
      web.visible = left > 0.01;
      web.scale.setScalar(Math.max(0.01, left));
    }
  };
  return group;
}
