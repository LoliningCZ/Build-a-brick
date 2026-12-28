// Shutters of every kind. They stand open at first, and a tap closes them. A pair folds back against the wall, or stands
// away from it where another window or the end of the wall is in the way.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { cutHoles } from './holes.js';
import { columnAt } from './window-extras.js';
import { isPair } from './window-looks.js';
import { hasSill, outlineOf, widen } from './window-shapes.js';

const THICK = 0.028;
/** What is nailed on both faces of a shutter. */
const DETAIL = 0.016;
const FLAT = THREE.MathUtils.degToRad(170);
const ASIDE = THREE.MathUtils.degToRad(98);
const CREAM = ['#e9dfc6', '#e4d9be'];
const FRUIT = ['#c0432f', '#d6652f', '#b53528', '#d8a93c', '#e4bd58', '#7fa23c', '#6b8f32', '#95b84a'];

/** A flat piece of any shape with a front and a back. */
function slab(boxes, points, back, front, options) {
  boxes.addPlate(points, () => front, back, 1, options);
  boxes.addPlate(points, () => -back, 0, -1, { ...options, sides: false });
}
/** The same thing on both faces of a shutter. */
function onBothFaces(boxes, points, options, high = DETAIL, low = 0) {
  boxes.addPlate(points, () => THICK + high, THICK + low, 1, options);
  boxes.addPlate(points, () => high, low, -1, options);
}
const rectangle = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Keeps the part of a shape where far(p) is not above 0. */
function keep(shape, far) {
  return shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const [p, q] = [far(a), far(b)];
    const t = p / (p - q);
    return [...(p <= 0 ? [a] : []), ...(p * q < 0 ? [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]] : [])];
  });
}

/** Vertical boards that fill the space between bottomAt and topAt. paintAt can cut each board into colours. */
function addBoards(boxes, { side, width, bottomAt, topAt, tints }, paint = null) {
  let count = Math.max(3, Math.round(width / 0.115));
  if (paint && count % 2) count++;
  for (let i = 0; i < count; i++) {
    const [a, b] = [(i * width) / count + 0.001, ((i + 1) * width) / count - 0.001];
    const steps = [0, 0.25, 0.5, 0.75, 1].map((t) => a + (b - a) * t);
    const board = [...steps.map((u) => [u, bottomAt(u)]), ...steps.reverse().map((u) => [u, topAt(u)])];
    const add = (shape, tint) => shape.length > 2 && slab(boxes, shape.map(([u, y]) => [side * u, y]), 0, THICK, { tint, offset: i * 0.31 });
    if (!paint) {
      add(board, tints[i % tints.length]);
      continue;
    }
    // Zigzag stripes, which run up towards both edges.
    const size = 0.17;
    const height = ([u, y]) => y - Math.abs(u - width / 2);
    const heights = board.map(height);
    for (let k = Math.floor(Math.min(...heights) / size); k * size < Math.max(...heights); k++) {
      add(keep(keep(board, (p) => k * size - height(p)), (p) => height(p) - (k + 1) * size), (k % 2 ? CREAM : tints)[i % 2]);
    }
  }
}

/** The heart is one piece up to its notch, and has two round tops from there. */
const HEART = [[0, 0], [0.16, 0.13], [0.31, 0.27], [0.43, 0.42], [0.5, 0.58]];
const LOBE = Array.from({ length: 7 }, (_, i) => [0.25 * Math.cos((i * Math.PI) / 12), 0.27 * Math.sin((i * Math.PI) / 12)]);
const stepsFrom = (line) => line.slice(1).map((b, i) => ({ x0: line[i][0], y0: line[i][1], x1: b[0], y1: b[1] }));

function cutHeart(mesh, boxes, x, y, size) {
  const scaled = (line) => line.map(([u, v]) => [u * size, v * size]);
  cutHoles(new THREE.Group().add(mesh), [
    { x, y, steps: stepsFrom(scaled(HEART)) },
    ...[-1, 1].map((side) => ({ x: x + side * 0.25 * size, y: y + 0.58 * size, steps: stepsFrom(scaled(LOBE)) })),
  ]);
  // The cut edge of the boards.
  const right = [...HEART, ...LOBE.slice(1).map(([u, v]) => [0.25 + u, 0.58 + v]), ...LOBE.slice(0, -1).reverse().map(([u, v]) => [0.25 - u, 0.58 + v])];
  const loop = [...right, ...right.slice(1, -1).reverse().map(([u, v]) => [-u, v])];
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const at = ([u, v], z) => [x + u * size, y + v * size, z];
    boxes.quad([at(a, 0), at(b, 0), at(b, THICK), at(a, THICK)], [a[1] - b[1], b[0] - a[0], 0], {});
  });
}

/** One of a pair, from its hinge towards the middle of the window. side is 1 for the left one. */
function buildLeaf(kind, leaf, materials) {
  const { side, width, bottomAt, topAt, tints } = leaf;
  const wood = createBoxes();
  const iron = createBoxes();
  const group = new THREE.Group();
  const [low, high] = [bottomAt(0.05), topAt(0.05)];
  const tall = high - low;
  const flip = (points) => points.map(([u, y]) => [side * u, y]);
  const light = { tint: tints[1] };
  /** From where to where a bar at some height lies on the shutter. There may be no room for it on a tiny one. */
  const across = (y, thick) => {
    const inside = Array.from({ length: 41 }, (_, i) => 0.012 + ((width - 0.024) * i) / 40).filter((u) => bottomAt(u) <= y - thick && topAt(u) >= y + thick);
    return inside.length > 1 ? [inside[0], inside.at(-1)] : null;
  };
  const strap = (y, reach = 0.74, half = 0.017) => {
    const end = across(y, half)?.[1];
    if (!end) return;
    const points = flip([[-0.035, y - half], [end * reach, y - half], [end * reach + 0.03, y], [end * reach, y + half], [-0.035, y + half]]);
    onBothFaces(iron, points, {}, DETAIL + 0.007, 0);
  };
  const batten = (y) => {
    const place = across(y, 0.045);
    if (!place) return;
    const [from, to] = place;
    onBothFaces(wood, flip(rectangle(from, y - 0.045, to, y + 0.045)), { ...light, along: [1, 0], offset: y });
  };

  const framed = kind === 'panelled' || kind === 'slatted' || kind === 'half';
  if (framed) {
    const rim = Math.min(0.06, width * 0.17);
    const rails = [low, ...(tall > 0.6 ? [(low + high - rim) / 2] : []), high - rim];
    const bar = (points, offset, along) => slab(wood, flip(points), -0.006, THICK + 0.006, { ...light, offset, along });
    bar(rectangle(0, low, rim, high), 0.2, [0, 1]);
    bar(rectangle(width - rim, low, width, high), 0.6, [0, 1]);
    rails.forEach((y, i) => bar(rectangle(rim, y, width - rim, y + rim), 1 + i * 0.4, [1, 0]));
    for (let i = 1; i < rails.length; i++) {
      const [y0, y1] = [rails[i - 1] + rim, rails[i]];
      if (kind === 'slatted') {
        const count = Math.max(2, Math.round((y1 - y0) / 0.05));
        for (let k = 0; k < count; k++) {
          const y = y0 + ((k + 0.5) * (y1 - y0)) / count;
          const transform = new THREE.Matrix4().makeRotationX(-0.62).setPosition(0, y, THICK / 2);
          const [a, b] = side > 0 ? [rim, width - rim] : [rim - width, -rim];
          wood.add([a, -0.029, -0.004], [b, 0.029, 0.004], { tint: tints[k % 2 ? 2 : 0], grain: 0, offset: k * 0.23, transform });
        }
      } else {
        slab(wood, flip(rectangle(rim, y0, width - rim, y1)), 0.008, THICK - 0.008, { tint: tints[0], offset: i });
        const inset = Math.min(0.045, width * 0.1);
        slab(wood, flip(rectangle(rim + inset, y0 + inset, width - rim - inset, y1 - inset)), 0.001, THICK - 0.001, { ...light, offset: i + 0.5 });
      }
    }
    for (const y of [low + tall * 0.14, high - tall * 0.14]) strap(y, 0.6);
  } else {
    const boards = createBoxes();
    addBoards(boards, leaf, kind === 'stripes');
    const mesh = new THREE.Mesh(boards.build(), materials.paint);
    const [below, above] = [low + tall * 0.17, high - tall * 0.17];
    if (kind === 'heart') cutHeart(mesh, wood, (side * width) / 2, low + tall * 0.5 - Math.min(0.13, width * 0.27), Math.min(0.26, width * 0.52));
    group.add(mesh);
    if (kind === 'ironbound') {
      for (const y of [below, (below + above) / 2, above]) strap(y, 0.86, 0.034);
      const rows = Math.max(3, Math.round(tall / 0.15));
      for (let j = 0; j <= rows; j++) for (const part of [0.17, 0.5, 0.83]) {
        const [x, y] = [side * width * part, low + 0.05 + (j / rows) * (tall - 0.1)];
        iron.addStone([x - 0.013, y - 0.013, -0.012], [x + 0.013, y + 0.013, THICK + 0.012], 0.008);
      }
    } else {
      if (kind !== 'stripes') for (const y of [below, above]) batten(y);
      if (kind === 'braced' && above - below > 0.25) {
        const [a, b] = [0.03, width - 0.03];
        const half = 0.055;
        onBothFaces(wood, flip([[a, below + 0.045], [a + half * 1.6, below + 0.045], [b, above - 0.045], [b - half * 1.6, above - 0.045]]), { ...light, along: [0.4, 0.9], offset: 0.8 }, DETAIL - 0.002);
      }
      for (const y of [below, above]) strap(y);
    }
  }
  group.add(new THREE.Mesh(wood.build(), materials.paint), new THREE.Mesh(iron.build(), materials.iron));
  return group;
}

/** A rod between a fixed place and one that moves. The piece shows as much of it as there is room for. */
function createProp(from, materials) {
  const boxes = createBoxes();
  boxes.add([-0.014, 0, -0.014], [0.014, 1, 0.014], { tint: '#a47a4a' });
  const prop = new THREE.Group().add(new THREE.Mesh(boxes.build(), materials.wood));
  prop.position.set(...from);
  const way = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return { prop, reachTo: (x, y, z) => {
    way.set(x - from[0], y - from[1], z - from[2]);
    prop.scale.set(1, Math.max(0.01, way.length()), 1);
    prop.quaternion.setFromUnitVectors(up, way.normalize());
  } };
}

/** A board over the whole width that turns around its upper or its lower edge. way is -1 when it hangs down from it. */
function buildFlap(width, height, way, tints, materials) {
  const wood = createBoxes();
  const iron = createBoxes();
  const count = Math.max(4, Math.round(width / 0.13));
  for (let i = 0; i < count; i++) {
    const [a, b] = [0, 1].map((k) => ((i + k) / count - 0.5) * width);
    slab(wood, rectangle(a + 0.001, Math.min(0, way * height), b - 0.001, Math.max(0, way * height)), 0, THICK, { tint: tints[i % tints.length], offset: i * 0.29 });
  }
  for (const part of [0.16, 0.84]) {
    const y = way * height * part;
    onBothFaces(wood, rectangle(-width / 2 + 0.02, y - 0.03, width / 2 - 0.02, y + 0.03), { tint: tints[1], along: [1, 0], offset: part });
  }
  for (const x of [-width * 0.36, width * 0.36]) onBothFaces(iron, rectangle(x - 0.015, Math.min(-0.01, way * height * 0.5), x + 0.015, Math.max(0.01, way * height * 0.5)), {}, DETAIL + 0.007);
  return new THREE.Group().add(new THREE.Mesh(wood.build(), materials.paint), new THREE.Mesh(iron.build(), materials.iron));
}

function buildFruit(width, height, materials) {
  const boxes = createBoxes();
  const r = Math.min(0.045, width * 0.04, height * 0.12);
  const circle = Array.from({ length: 9 }, (_, i) => [Math.cos((i * Math.PI * 2) / 9), Math.sin((i * Math.PI * 2) / 9)]);
  FRUIT.forEach((tint, i) => {
    const [group, own] = i < 3 ? [-0.3, i] : i < 5 ? [0.02, i - 3] : [0.31, i - 5];
    const [x, y] = [group * width + (own % 2) * r * 2.05, height * 0.5 + (own > 1 ? 1 : 0) * r * 1.9 + own * 0.004];
    const rings = [{ size: 0.7, z: 0, lean: 0.8 }, { size: 1, z: r * 0.75, lean: 6 }, { size: 0.8, z: r * 1.45, lean: 1.2 }, { size: 0.35, z: r * 1.8, lean: 0.3 }];
    boxes.addDome(circle.map(([u, v]) => [x + u * r, y + v * r]), rings, -1, { tint, offset: i });
  });
  return new THREE.Mesh(boxes.build(), materials.wood);
}

/** Marks a part as a shutter. move gets 0 while it stands open and 1 when it is closed. */
function asShutter(part, move, x, width) {
  Object.assign(part.userData, { part: 'shutters', move, pane: { x, width } });
  move(0);
  return part;
}

/**
 * All parts of the shutters of a window. front is how far its frame and everything on it reach from the middle of the
 * wall, wall the same for the surface of the wall, and room how much space there is on the left and right.
 */
export function buildShutters(kind, { shape, width, height, front, wall, room, tints, hollow }, materials) {
  const z = front + 0.045;
  const [low, top] = [hasSill(shape) ? 0.056 : -0.055, height + 0.056];
  const parts = [];

  if (isPair(kind)) {
    const follows = (kind === 'arched' || kind === 'stripes') && !['straight', 'slit'].includes(shape);
    const outline = follows && widen(outlineOf(shape, width, height), 0.052);
    const half = follows ? Math.max(...outline.map((p) => p[0])) : width / 2 + 0.052;
    const own = half - 0.003;
    const columns = (u) => columnAt(outline, Math.max(1e-3, Math.min(half - u, half - 2e-3))) ?? [low, low];
    const rise = Math.min(0.22, half * 0.34);
    const bottomAt = follows ? (u) => Math.max(low, columns(u)[0]) : () => low;
    const topAt = follows ? (u) => columns(u)[1]
      : kind === 'arched' ? (u) => top + rise * (1 - (1 - u / half) ** 2)
        : kind === 'half' ? () => low + (top - low) * 0.5 : () => top;
    for (const side of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(-side * half, 0, z);
      pivot.add(buildLeaf(kind, { side, width: own, bottomAt, topAt, tints }, materials));
      const open = -side * (!hollow && room[side > 0 ? 0 : 1] > own + 0.02 ? FLAT : ASIDE);
      parts.push(asShutter(pivot, (t) => { pivot.rotation.y = open * (1 - t); }, (-side * half) / 2, half));
    }
    return parts;
  }

  if (kind === 'sliding') {
    const own = width + 0.18;
    const side = room[1] >= room[0] ? 1 : -1;
    const reach = Math.max(0, Math.min(own, room[side > 0 ? 1 : 0] - 0.05));
    const board = buildLeaf('braced', { side: 1, width: own, bottomAt: () => low, topAt: () => top, tints }, materials);
    board.position.x = -own / 2;
    const iron = createBoxes();
    const rail = top + 0.075;
    for (const x of [-own * 0.3, own * 0.3]) {
      iron.add([x - 0.02, top - 0.12, THICK + 0.001], [x + 0.02, rail + 0.02, THICK + 0.012]);
      iron.addStone([x - 0.035, rail + 0.008, 0.004], [x + 0.035, rail + 0.07, THICK + 0.001], 0.02);
    }
    const slider = new THREE.Group().add(board, new THREE.Mesh(iron.build(), materials.iron));
    slider.position.z = z;
    const fixed = createBoxes();
    const [from, to] = [-own / 2, own / 2 + reach].map((x) => x * side).sort((p, q) => p - q);
    fixed.add([from, rail - 0.012, z + 0.006], [to, rail + 0.012, z + 0.018]);
    for (const x of [from + 0.06, 0, to - 0.06]) fixed.add([x - 0.014, rail - 0.01, wall - 0.03], [x + 0.014, rail + 0.01, z + 0.008]);
    parts.push(new THREE.Mesh(fixed.build(), materials.iron));
    parts.push(asShutter(slider, (t) => { slider.position.x = side * reach * (1 - t); }, 0, width));
    return parts;
  }

  /** A flap with its two props, which lean on the window or on the wall below it. */
  const flap = (y, long, way, angle, from, part, load = null) => {
    const own = width + 0.13;
    const pivot = new THREE.Group().add(buildFlap(own, long, way, tints, materials));
    if (load) pivot.add(load);
    pivot.position.set(0, y, z);
    const props = [-1, 1].map((side) => createProp([side * (own / 2 - 0.05), ...from], materials));
    const both = new THREE.Group().add(pivot, ...props.map(({ prop }) => prop));
    return asShutter(both, (t) => {
      const turn = angle * (1 - t);
      pivot.rotation.x = way * turn;
      props.forEach(({ prop, reachTo }) => {
        prop.visible = t < 0.97;
        reachTo(prop.position.x, y + way * long * part * Math.cos(turn), z + long * part * Math.sin(turn));
      });
      if (load) {
        load.visible = t < 0.3;
        load.scale.setScalar(Math.max(0.01, 1 - t * 3.3));
      }
    }, 0, width);
  };
  const sill = [0.05, front + 0.012];
  if (kind === 'top') return [flap(top, top - low, -1, THREE.MathUtils.degToRad(62), sill, 0.88)];
  const tall = top - 0.09;
  const lower = Math.min(tall * 0.45, 0.55);
  return [
    flap(top, tall - lower - 0.004, -1, THREE.MathUtils.degToRad(68), sill, 0.88),
    flap(0.09, lower, 1, THREE.MathUtils.degToRad(90), [0.05 - Math.min(0.3, lower * 0.7), wall], 0.7, buildFruit(width, lower, materials)),
  ];
}
