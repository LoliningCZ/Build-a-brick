// A door in a frame that suits any width and height: a single door, then a double door, then a gate as it gets wider.
// Its frame and its leaves follow the outline of its shape. How the door itself is made is in door-kinds.js,
// its glass in door-lights.js and its metal in ironwork.js.
// Built around x = 0, standing on y = 0.
import * as THREE from 'three';
import { addBand, halfOutline, inBlocks, level, BLOCK } from './bands.js';
import { createBoxes } from './boxes.js';
import { buildBody } from './door-kinds.js';
import { addFan, addPanes, addSide, lightHoles, regionsOf } from './door-lights.js';
import { DOORS, METALS, ONLY_GLASS, doorKind, doorLookOf, sidesOf } from './door-looks.js';
import { FINISHES } from './finishes.js';
import { cutHoles } from './holes.js';
import { addIron, buildBell, planIron, rowsFor } from './ironwork.js';
import { createLeaf } from './leaf.js';
import { addPiece, mirrored } from './pieces.js';
import { clip } from './polygons.js';
import { createRandom } from './random.js';
import { outlineOf, widen } from './window-shapes.js';

/** High enough to cover the edge of any floor behind it. */
const THRESHOLD = 0.065;
/** How far the frame reaches over the wall around it. */
const OVER = 0.05;
const POST = 0.07;
/** The space around the leaves. */
const GAP = 0.011;
const CREAM = ['#e9dfc6', '#e4d9be'];
const BARN = ['#94392c', '#8c3428'];

/** The colours of a door. Dark oak keeps the warm brown that doors have always had. */
function colorsOf(look, materials) {
  const type = DOORS[look.material].frames.find(({ id }) => id === look.frame);
  const paint = FINISHES.wood.types.find(({ id }) => id === look.paint);
  const stone = look.material === 'stone';
  const [oakFrame, oakDoor] = [!stone && type.id === 'dark-oak', paint.id === 'dark-oak'];
  const metal = METALS.find(({ id }) => id === look.metal);
  return {
    stone,
    frame: oakFrame ? '#5d3b22' : type.tints[stone ? 0 : 2],
    blocks: type.tints,
    solid: oakFrame ? materials.wood : materials.forFrame(look.material, type),
    tints: oakDoor ? ['#8a5b37', '#7f5230', '#845634', '#7a4e2d'] : paint.tints,
    other: ['cream', 'birch'].includes(paint.id) ? BARN : CREAM,
    dark: oakDoor ? '#6b4327' : paint.beam,
    wood: oakDoor ? materials.wood : materials.forFrame('wood', paint),
    metal: metal.id === 'black' ? materials.iron : materials.forMetal(metal),
  };
}

/** An outline that stands on the floor, with its lowest corners at some height. */
function standing(points, y) {
  const low = Math.min(...points.map((p) => p[1]));
  return points.map((p) => (p[1] < low + 1e-6 ? [p[0], y] : p));
}

/** Builds one leaf. outline is measured in the door, and side is 1 when it hangs on the left. */
function buildLeaf(look, outline, side, { edge, foot, isGate, pair, last }, colors) {
  const pivot = createLeaf(-side * edge, foot, 0.04, side);
  const local = outline.map(([x, y]) => [edge + side * x, y - foot]);
  if (side < 0) local.reverse();
  const width = Math.max(...local.map((p) => p[0]));
  const height = Math.max(...local.map((p) => p[1]));
  const leaf = {
    ...colors, outline: local, width, height, edge, side, isGate, pair, last, shape: look.shape, thick: isGate ? 0.075 : 0.055, random: createRandom(5),
  };
  leaf.rows = rowsFor(leaf);
  const panes = regionsOf(look.light, leaf);
  leaf.lights = panes.regions.length;
  const plan = planIron(look, leaf, panes.regions);
  leaf.free = plan.free;

  const [wood, iron, frames, metal] = Array.from({ length: 4 }, createBoxes);
  const flipped = (boxes) => mirrored(boxes, side);
  let face = 0;
  if (ONLY_GLASS.includes(look.light)) {
    addPiece(flipped(wood), local, {}, -leaf.thick, 0, { behind: true, tint: leaf.tints[0], offset: 0.6 });
    // A screen has a wooden panel below the paper.
    if (look.light === 'screen') addPiece(flipped(wood), widen(local, -Math.min(0.1, width * 0.2)), { y1: height * 0.27 - 0.07 }, -0.002, 0.012, { tint: leaf.tints[1], along: [1, 0], offset: 1.4 });
  } else face = buildBody(look.body, leaf, flipped(wood), flipped(iron));
  // The leaf that closes last has a tongue that fits into the other one, so no daylight shows between them.
  if (pair && last) addPiece(flipped(wood), clip(local, -1, 0, 0.012 - width).map(([x, y]) => [x + 0.01, y]), {}, -leaf.thick * 0.7, -leaf.thick * 0.3, { behind: true, tint: '#2c1c10' });
  const body = new THREE.Group().add(new THREE.Mesh(wood.build(), leaf.wood), new THREE.Mesh(iron.build(), leaf.metal));
  if (panes.regions.length) cutHoles(body, lightHoles(panes.regions, side));
  const glass = addPanes(look, panes, { ...leaf, face }, flipped(frames), flipped(metal));
  const parts = addIron(flipped(metal), flipped(frames), look, plan, leaf, face);
  pivot.add(...body.children, new THREE.Mesh(frames.build(), leaf.wood), new THREE.Mesh(metal.build(), leaf.metal), ...glass, ...parts);
  // Nothing is left of the parts that a door does not have.
  for (const part of [...pivot.children]) if (part.geometry.index?.count === 0) pivot.remove(part);
  return pivot;
}

export function buildDoor(opening, thickness, materials) {
  const { width, height } = opening;
  const look = doorLookOf(opening);
  const colors = colorsOf(look, materials);
  const kind = doorKind(width, look);
  const isGate = kind === 'gate';
  const frame = isGate ? 0.15 : 0.09;
  const w = width / 2;
  const d = thickness / 2 + (isGate ? 0.055 : 0.035);
  const round = look.shape === 'round';
  const group = new THREE.Group();
  const [boxes, wood] = [createBoxes(), createBoxes()];
  const tint = colors.frame;

  // The frame covers the cut edge of the wall on both faces.
  const outline = outlineOf(look.shape, width, height);
  const stand = (points, y) => (round ? points : standing(points, y));
  let inner = stand(widen(outline, -frame), THRESHOLD);
  if (look.shape === 'straight' && !colors.stone) {
    boxes.add([-w - 0.05, 0, -d], [-w + frame, height, d], { tint, offset: 1 });
    boxes.add([w - frame, 0, -d], [w + 0.05, height, d], { tint, offset: 2 });
    boxes.add([-w - 0.1, height - frame, -d - 0.015], [w + 0.1, height + 0.07, d + 0.015], { tint, grain: 0, offset: 3 });
    boxes.add([-w + frame, 0, -d], [w - frame, THRESHOLD, d], { tint, grain: 0, offset: 4 });
  } else if (colors.stone) {
    // Two steps, so light and shadow follow the shape.
    const blocks = (along) => colors.blocks[Math.floor(along / BLOCK) % colors.blocks.length];
    const line = inBlocks(outline);
    const [a, b, c] = [stand(widen(line, OVER), 0), stand(widen(line, -0.025), THRESHOLD * 0.7), stand(widen(line, -frame), THRESHOLD)];
    addBand(boxes, a, b, -d - 0.01, d + 0.01, blocks);
    addBand(boxes, b, c, -d + 0.03, d - 0.03, blocks);
  } else addBand(boxes, stand(widen(outline, OVER), 0), inner, -d, d, () => tint);

  // Windows beside the door, with a post between.
  const side = sidesOf(look, width);
  const paint = { tint, dark: colors.dark, paint: colors.tints };
  if (side) {
    const middle = w - side - POST;
    for (const way of [1, -1]) {
      addSide(group, boxes, wood, clip(inner, -way, 0, -(w - side)), look, paint);
      const [a, b] = [way * middle, way * (w - side)];
      addPiece(boxes, inner, { x0: Math.min(a, b), x1: Math.max(a, b) }, -d + 0.02, d - 0.02, { behind: true, tint, offset: 6 + way });
    }
    inner = clip(clip(inner, 1, 0, middle), -1, 0, middle);
  }
  // A window above it, with a beam between.
  if (look.light === 'fan') {
    const start = outline[1][1];
    const arched = !round && start < height * 0.9 && start > height * 0.4 && look.shape !== 'shouldered' && look.shape !== 'leaning';
    const [low, high] = [Math.min(...inner.map((p) => p[1])), Math.max(...inner.map((p) => p[1]))];
    const rise = arched && high - start > 0.26 ? Math.min(high - start, (high - low) * 0.4) : Math.min(0.5, (high - low) * (round ? 0.3 : 0.22));
    const beam = high - rise;
    addPiece(boxes, inner, { y0: beam - 0.035, y1: beam + 0.035 }, -d + 0.02, d - 0.02, { behind: true, along: [1, 0], tint, offset: 7 });
    addFan(group, boxes, level(inner, [beam + 0.035, Infinity]), look, materials, paint);
    inner = level(inner, [-Infinity, beam - 0.035]);
  }

  // Strips behind the leaves close the gap around them.
  addBand(boxes, inner, stand(widen(inner, -0.035), THRESHOLD + 0.002), -d + 0.01, -0.075, () => tint);
  group.add(new THREE.Mesh(boxes.build(), colors.solid));
  if (side) group.add(new THREE.Mesh(wood.build(), colors.wood));

  const all = widen(inner, -GAP);
  const [edge, foot] = [Math.max(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))];
  const pair = kind !== 'door';
  for (const way of pair ? [1, -1] : [1]) {
    group.add(buildLeaf(look, pair ? halfOutline(all, -way, 0.0015) : all, way, { edge, foot, isGate, pair, last: !pair || way < 0 }, colors));
  }
  if (look.details.includes('bell')) {
    const iron = createBoxes();
    const y = Math.min(1.8, height * 0.82);
    const x = Math.max(...outline.filter((p) => p[1] <= y + 0.3).map((p) => p[0]));
    const bell = buildBell(x + (round ? -0.03 : -0.015), y, d + 0.01, colors.metal, iron);
    group.add(new THREE.Mesh(iron.build(), colors.metal), ...bell);
  }
  return group;
}
