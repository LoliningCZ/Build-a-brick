// Windows of every shape, for any width and height, in timber or stone.
// One with a straight top keeps its panes about the same size: it adds more casements as it grows, then posts between
// them and fixed lights on top. In a curved wall it is made of flat panes at slight angles, and the frame around them bends.
// The other shapes have a frame that follows their outline, and one or two leaves of the same shape.
// Built around x = 0, with the lower edge at y = 0.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { glassMaterial, isPicture } from './glass.js';
import { addFromHinge, createLeaf, divide } from './leaf.js';
import { addRibbon, moulding } from './ribbon.js';
import { buildShutters } from './shutters.js';
import { linesOf } from './tracery.js';
import { addExtras, ironDepth } from './window-extras.js';
import { WINDOWS, frameOf, isPair, lookOf, paintOf, patternOf } from './window-looks.js';
import { hasSill, outlineOf, stepsOf, widen } from './window-shapes.js';

const FRAME = 0.08;
const POST = 0.07;
const SASH = 0.045;
/** How far the curve may lie away from the middle of a flat pane. */
const PANE_DIP = 0.03;
const BAR = 0.012;
/** How far the frame reaches over the wall around it. */
const OVER = 0.05;
/** Wider than this, a window has two leaves: with wooden bars, with leaded glass, and with a whole picture. */
const ONE_LEAF = { bars: 0.72, leaded: 1.25, picture: 1.75 };
const widestLeaf = (glass) => (glass === 'bars' ? ONE_LEAF.bars : isPicture(glass) ? ONE_LEAF.picture : ONE_LEAF.leaded);
/** Stone frames look like they are put together from blocks of about this length. */
const BLOCK = 0.3;
/** How far a window that tips out swings around its upper edge. */
const TIPPED = THREE.MathUtils.degToRad(38);
const DARK_SASH = '#3f3a36';

/** What the parts of a window are made of. */
function partsOf(opening, materials) {
  const look = lookOf(opening);
  const type = frameOf(look);
  const stone = look.material === 'stone';
  // Dark oak keeps the warm brown that windows have always had.
  const [frame, sash] = stone ? [type.tints[0], DARK_SASH] : type.id === 'dark-oak' ? ['#5d3b22', '#7a5233'] : [type.tints[2], type.tints[1]];
  return {
    look, stone, frame, sash, tints: type.tints,
    solid: materials.forFrame(look.material, type),
    sashes: stone ? materials.wood : materials.forFrame(look.material, type),
    plain: materials.glass,
  };
}

/** The colour of bars that are drawn on the glass. */
const barTint = ({ stone, sash }) => (stone ? '#5d4632' : sash);

/**
 * A glazed panel, measured from its hinge side. picture is the glass of the whole window as { material, x, y, width, height },
 * where x and y say which part of it this panel shows; without it the panel has wooden bars.
 */
function buildPanel(side, width, height, parts, picture) {
  const boxes = createBoxes();
  const add = (from, to, options) => addFromHinge(boxes, side, from, to, { tint: parts.sash, ...options });
  add([0, 0, -0.045], [SASH, height, 0], { offset: 1 });
  add([width - SASH, 0, -0.045], [width, height, 0], { offset: 2 });
  add([SASH, 0, -0.045], [width - SASH, SASH, 0], { grain: 0, offset: 3 });
  add([SASH, height - SASH, -0.045], [width - SASH, height, 0], { grain: 0, offset: 4 });

  if (!picture) {
    const columns = divide(width - SASH * 2, 0.34);
    const rows = divide(height - SASH * 2, 0.42);
    for (let i = 1; i < columns.count; i++) {
      const x = SASH + i * columns.size;
      add([x - BAR, SASH, -0.036], [x + BAR, height - SASH, -0.009], { offset: 5 + i });
    }
    for (let i = 1; i < rows.count; i++) {
      const y = SASH + i * rows.size;
      add([SASH, y - BAR, -0.033], [width - SASH, y + BAR, -0.012], { grain: 0, offset: 9 + i });
    }
  }

  const geometry = new THREE.PlaneGeometry(width - SASH * 2, height - SASH * 2);
  if (picture) {
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, (picture.x + position.getX(i)) / picture.width + 0.5, (picture.y + height / 2 + position.getY(i)) / picture.height);
    }
  }
  const glass = new THREE.Mesh(geometry, picture?.material ?? parts.plain);
  glass.position.set((side * width) / 2, height / 2, -0.022);
  glass.userData.noShadow = true;
  return [new THREE.Mesh(boxes.build(), parts.sashes), glass];
}

/** Makes a part slide up instead of swinging. */
function slides(part, far) {
  const { y } = part.position;
  part.userData.move = (open) => { part.position.y = y + far * open; };
}

/** Lets a leaf turn around its upper edge. */
function tips(leaf, height) {
  leaf.position.y += height;
  for (const part of leaf.children) part.position.y -= height;
  leaf.userData.move = (open) => { leaf.rotation.x = -TIPPED * open; };
}

/** A fixed leaf never moves, and one that would run into bars or stone opens to the inside. */
function settle(leaf, { look, inward }) {
  if (look.opens === 'fixed') delete leaf.userData.move;
  if (!inward) return;
  const { move } = leaf.userData;
  leaf.position.z -= SASH;
  for (const part of leaf.children) part.position.z += SASH;
  if (move) leaf.userData.move = (open) => move(-open);
}

function buildStraight({ width, height }, thickness, parts, radius) {
  const w = width / 2;
  const d = thickness / 2 + 0.035;
  const boxes = createBoxes();
  const group = new THREE.Group();
  const tint = parts.frame;

  boxes.add([-w - OVER, 0, -d], [-w + FRAME, height, d], { tint, offset: 1 });
  boxes.add([w - FRAME, 0, -d], [w + OVER, height, d], { tint, offset: 2 });
  boxes.add([-w - 0.09, height - FRAME, -d - 0.015], [w + 0.09, height + 0.06, d + 0.015], { tint, grain: 0, offset: 3 });
  boxes.add([-w - 0.11, -0.06, -d - 0.06], [w + 0.11, 0.05, d + 0.06], { tint, grain: 0, offset: 4 });

  const x0 = -w + FRAME;
  const y0 = 0.05;
  const innerWidth = width - FRAME * 2;
  const innerHeight = height - FRAME - y0;
  const { glass } = parts.look;
  const material = glass === 'bars' ? null : glassMaterial(glass, innerWidth, innerHeight, { tint: barTint(parts) });
  const pictureAt = (x, y) => material && { material, x, y: y - y0, width: innerWidth, height: innerHeight };

  // Tall windows get a row of fixed lights above the part that opens.
  const topLight = innerHeight > 1.55 ? Math.min(0.6, innerHeight * 0.28) : 0;
  const openHeight = innerHeight - (topLight ? topLight + POST : 0);
  if (topLight) {
    boxes.add([x0, y0 + openHeight, -0.08], [-x0, y0 + openHeight + POST, 0.08], { tint, grain: 0, offset: 5 });
  }

  // Wide windows are split into bays with a post between them.
  const curved = Number.isFinite(radius);
  const bays = Math.ceil((innerWidth + POST) / (curved ? Math.min(0.8, Math.sqrt(8 * PANE_DIP * Math.abs(radius))) : 1.75));
  const bayWidth = (innerWidth - POST * (bays - 1)) / bays;
  for (let i = 0; i < bays; i++) {
    const left = x0 + i * (bayWidth + POST);
    if (i > 0) boxes.add([left - POST, y0, -0.08], [left, y0 + innerHeight, 0.08], { tint, offset: 6 + i });

    const gap = 0.006;
    const pair = parts.look.opens === 'side' && !curved && bayWidth > widestLeaf(glass);
    const pane = { x: left + bayWidth / 2, width: bayWidth };
    const leafWidth = (pair ? bayWidth / 2 : bayWidth) - gap * 1.5;
    for (const side of pair ? [1, -1] : [1]) {
      const hinge = side > 0 ? left + gap : left + bayWidth - gap;
      const panel = (y, tall) => buildPanel(side, leafWidth, tall, parts, pictureAt(hinge + (side * leafWidth) / 2, y));
      const tall = openHeight - gap * 2;
      if (parts.look.opens === 'up') {
        // The lower half slides up behind the upper one.
        const lower = tall / 2 + SASH / 2;
        const [high, low] = [new THREE.Group().add(...panel(y0 + gap + tall - lower, lower)), new THREE.Group().add(...panel(y0 + gap, lower))];
        high.position.set(hinge, y0 + gap + tall - lower, 0.03);
        low.position.set(hinge, y0 + gap, -0.018);
        slides(low, (tall - lower) * 0.94);
        for (const half of [high, low]) half.userData.pane = pane;
        group.add(high, low);
        continue;
      }
      const leaf = createLeaf(hinge, y0 + gap, 0.03, side);
      leaf.add(...panel(y0 + gap, tall));
      if (parts.look.opens === 'tips') tips(leaf, tall);
      settle(leaf, parts);
      leaf.userData.pane = pane;
      group.add(leaf);
    }
    if (topLight) {
      const y = y0 + openHeight + POST;
      const fixed = new THREE.Group();
      fixed.position.set(left, y, 0.03);
      fixed.add(...buildPanel(1, bayWidth, topLight, parts, pictureAt(left + bayWidth / 2, y)));
      fixed.userData.pane = pane;
      group.add(fixed);
    }
  }

  group.add(new THREE.Mesh(boxes.build(), parts.solid));
  return group;
}

/** A band between two outlines with the same number of corners, from one depth to another. tintAt(along) gives its colour. */
function addBand(boxes, outer, inner, back, front, tintAt) {
  const count = outer.length;
  let along = 0;
  let twisted = false;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const [a, b, c, d] = [outer[i], outer[j], inner[j], inner[i]];
    let [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    // Where the outer corners come together, there is still a triangle to fill.
    if (Math.hypot(dx, dy) < 1e-6) [dx, dy] = [c[0] - d[0], c[1] - d[1]];
    const long = Math.hypot(dx, dy);
    if (long < 1e-6) continue;
    boxes.setTint(tintAt(along + long / 2));
    const options = { grain: Math.abs(dx) > Math.abs(dy) ? 0 : 1, offset: 0.3 + (i % 5) * 0.17 };
    const [out, away] = [[dy / long, -dx / long, 0], [-dy / long, dx / long, 0]];
    const at = ([x, y], z) => [x, y, z];
    const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    twisted ||= turn(a, b, c) !== 1 || turn(a, c, d) !== 1 || turn(a, b, d) !== 1;
    boxes.quad([at(a, front), at(b, front), at(c, front), at(d, front)], [0, 0, 1], options);
    boxes.quad([at(a, back), at(b, back), at(c, back), at(d, back)], [0, 0, -1], options);
    boxes.quad([at(a, back), at(b, back), at(b, front), at(a, front)], out, options);
    boxes.quad([at(d, back), at(c, back), at(c, front), at(d, front)], away, options);
    along += long;
  }
  if (!twisted) return;
  // In a tight corner the pieces cannot fill everything, so there the whole face is filled right behind them.
  const [around, hole] = [outer, inner].map((points) => points.map((p) => new THREE.Vector2(...p)));
  boxes.setTint(tintAt(0));
  for (const corners of THREE.ShapeUtils.triangulateShape(around, [hole])) {
    for (const [z, way] of [[front - 0.0008, 1], [back + 0.0008, -1]]) {
      const [p, q, r] = corners.map((k) => [...[...outer, ...inner][k], z]);
      boxes.quad([p, q, r, r], [0, 0, way], { offset: 0.4 });
    }
  }
}

/** Long straight parts of an outline in shorter pieces, so stone frames can change colour from block to block. */
const inBlocks = (points) => points.flatMap((a, i) => {
  const b = points[(i + 1) % points.length];
  const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / BLOCK));
  return Array.from({ length: count }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count]);
});

/** The half of an outline on one side, closed along the middle. */
function halfOutline(points, side, gap) {
  const half = points.filter(([x]) => x > gap);
  const [low, high] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
  const shape = [[gap, low], ...half, [gap, high]];
  return side > 0 ? shape : shape.map(([x, y]) => [-x, y]).reverse();
}

/** A leaf of any shape, with its glass. The outline is in the window's own measures. */
function buildShapedLeaf(outline, hinge, side, parts, picture) {
  const leaf = createLeaf(hinge, 0, 0.03, side);
  const thin = parts.stone ? 0.024 : SASH * 0.85;
  const inner = widen(outline, -thin);
  const move = ([x, y]) => [x - hinge, y];
  const boxes = createBoxes();
  addBand(boxes, outline.map(move), inner.map(move), -0.045, 0, () => parts.sash);
  leaf.add(new THREE.Mesh(boxes.build(), parts.sashes));

  const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(...move(p)))));
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) + hinge) / picture.width + 0.5, (position.getY(i) - picture.y) / picture.height);
  const glass = new THREE.Mesh(geometry, picture.material);
  glass.position.z = -0.022;
  glass.userData.noShadow = true;
  leaf.add(glass);
  return leaf;
}

/** The part of an outline between two heights. */
function level(points, [low, high]) {
  const cut = (shape, far) => shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const [p, q] = [far(a), far(b)];
    return [...(p >= 0 ? [a] : []), ...(p * q < 0 ? [[a[0] + ((b[0] - a[0]) * p) / (p - q), a[1] + ((b[1] - a[1]) * p) / (p - q)]] : [])];
  });
  return cut(cut(points, (p) => (low === -Infinity ? 1 : p[1] - low)), (p) => (high === Infinity ? 1 : high - p[1]));
}

/** The pattern of stone or wood in front of the glass. */
function addPattern(group, shape, size, inner, parts) {
  const pattern = patternOf(parts.look, shape);
  if (pattern === 'none') return;
  const boxes = createBoxes();
  const [back, front] = [0.034, 0.092];
  const straightTo = inner[1][1];
  const arch = shape === 'round' ? {} : { rise: size.low + size.height - straightTo, radius: shape === 'lancet' ? 1.6 : 1 };
  const { lines = [], holes = [] } = linesOf(pattern, { ...size, ...arch }, widen(inner, 0.02));
  const wide = Math.max(0.022, Math.min(0.05, size.width * 0.045)) * (pattern === 'net' || pattern === 'panel' ? 0.8 : 1);
  for (const line of lines) addRibbon(boxes, line, moulding(wide, back, front), { tint: parts.frame, offset: 0.2 });
  for (const hole of holes) addRibbon(boxes, hole, moulding(wide, back, front), { closed: true, tint: parts.tints[1], offset: 0.2 });
  if (holes.length) {
    const path = (points) => points.map((p) => new THREE.Vector2(...p));
    const plate = new THREE.Shape(path(inner));
    plate.holes = holes.map((points) => new THREE.Path(path(points)));
    const geometry = new THREE.ShapeGeometry(plate);
    const tint = new THREE.Color(parts.frame);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => tint.toArray()).flat(), 3));
    const behind = geometry.clone();
    behind.setIndex(Array.from(behind.index.array).reverse());
    behind.attributes.normal.array.forEach((v, i, all) => { all[i] = -v; });
    geometry.translate(0, 0, 0.078);
    behind.translate(0, 0, back);
    group.add(new THREE.Mesh(geometry, parts.solid), new THREE.Mesh(behind, parts.solid));
  }
  group.add(new THREE.Mesh(boxes.build(), parts.solid));
}

function buildShaped(shape, { width, height }, thickness, parts) {
  const group = new THREE.Group();
  const boxes = createBoxes();
  const d = thickness / 2 + 0.035;
  const outline = outlineOf(shape, width, height);
  const tint = () => parts.frame;
  const blocks = (along) => parts.tints[Math.floor(along / BLOCK) % parts.tints.length];
  const colors = parts.stone ? blocks : tint;

  if (shape === 'slit') {
    // Nothing but a gap to look through, with a rim around it.
    const rim = inBlocks(outline);
    addBand(boxes, widen(rim, 0.075), rim, -d, d, colors);
    group.add(new THREE.Mesh(boxes.build(), parts.solid));
    return group;
  }

  const inner = widen(outline, -FRAME);
  if (parts.stone) {
    // Two steps, so light and shadow follow the shape.
    const middle = widen(outline, -0.02);
    const [a, b, c] = [widen(outline, OVER), middle, inner];
    addBand(boxes, a, b, -d - 0.01, d + 0.01, colors);
    addBand(boxes, b, c, -d + 0.035, d - 0.035, colors);
  } else addBand(boxes, widen(outline, OVER), inner, -d, d, colors);
  if (hasSill(shape)) {
    const half = outline[0][0];
    boxes.add([-half - 0.11, -0.06, -d - 0.06], [half + 0.11, 0.05, d + 0.06], { tint: parts.frame, grain: 0, offset: 4 });
  }
  group.add(new THREE.Mesh(boxes.build(), parts.solid));

  const [innerWidth, low] = [width - FRAME * 2, Math.min(...inner.map((p) => p[1]))];
  const innerHeight = Math.max(...inner.map((p) => p[1])) - low;
  const picture = {
    material: glassMaterial(parts.look.glass, innerWidth, innerHeight, { tint: barTint(parts), shape }),
    width: innerWidth, y: low, height: innerHeight,
  };
  const edge = innerWidth / 2;
  const { opens, glass } = parts.look;
  if (opens === 'up') {
    const middle = low + innerHeight / 2;
    const [high, lower] = [[middle - SASH / 2, Infinity], [-Infinity, middle + SASH / 2]].map((range) => buildShapedLeaf(level(inner, range), -edge, 1, parts, picture));
    delete high.userData.move;
    lower.position.z = -0.018;
    slides(lower, innerHeight * 0.45);
    group.add(high, lower);
  } else if (opens === 'side' && innerWidth > widestLeaf(glass)) {
    for (const side of [1, -1]) group.add(buildShapedLeaf(halfOutline(inner, -side, 0.003), -side * edge, side, parts, picture));
  } else {
    const leaf = buildShapedLeaf(inner, -edge, 1, parts, picture);
    if (opens === 'tips') tips(leaf, low + innerHeight);
    group.add(leaf);
  }
  if (opens !== 'up') for (const leaf of group.children) if (leaf.userData.move) settle(leaf, parts);
  addPattern(group, shape, { width: innerWidth, height: innerHeight, low }, inner, parts);
  return group;
}

/** The hole a shaped window needs in its wall, in steps from the bottom up. */
export const holeFor = (shape, { width, height }) => stepsOf(widen(outlineOf(shape, width, height), shape === 'slit' ? 0.03 : 0));

/** Adds the shutters and everything around a window. */
function addAround(group, shape, opening, thickness, parts, materials, { kind, room }, radius) {
  const { extras } = parts.look;
  const { width, height } = opening;
  const wall = thickness / 2;
  // The front of the frame, with its upper edge.
  const front = wall + 0.05;
  const [stone, frame, wood, iron] = Array.from({ length: 4 }, createBoxes);
  const limestone = WINDOWS.stone.frames.find(({ id }) => id === 'limestone');
  const blocks = parts.stone ? { solid: parts.solid, tints: parts.tints } : { solid: materials.forFrame('stone', limestone), tints: limestone.tints };
  addExtras(extras, { stone, frame, wood, iron }, { shape, width, height, wall, front, low: hasSill(shape) ? 0.03 : -Infinity, tint: parts.frame, tints: blocks.tints, pairs: kind !== 'none' });
  for (const [boxes, material] of [[stone, blocks.solid], [frame, parts.solid], [wood, materials.wood], [iron, materials.iron]]) {
    const geometry = boxes.build();
    if (geometry.index.count) group.add(new THREE.Mesh(geometry, material));
  }
  if (kind === 'none') return;
  const paint = paintOf(parts.look);
  const lift = Math.max(ironDepth(extras), extras.includes('blocks') ? 0.03 : 0);
  group.add(...buildShutters(kind, { shape, width, height, front: front + lift, wall, room, tints: paint.tints, hollow: radius < 0 }, { paint: materials.forFrame('wood', paint), iron: materials.iron, wood: materials.wood }));
}

/**
 * shape is the one it has in its wall (see shapeIn), and radius how tight that wall curves. shutters says which
 * ones it has there and how much room is beside it. The result has its flat parts marked with their place, as
 * userData.pane = { x, width }.
 */
export function buildWindow(opening, thickness, materials, shape = 'straight', radius = Infinity, shutters = { kind: lookOf(opening).shutters, room: [9, 9] }) {
  const parts = partsOf(opening, materials);
  const { extras } = parts.look;
  parts.inward = patternOf(parts.look, shape) !== 'none' || extras.includes('bars') || extras.includes('curls') || (shutters.kind !== 'none' && !isPair(shutters.kind));
  const group = shape === 'straight' ? buildStraight(opening, thickness, parts, radius) : buildShaped(shape, opening, thickness, parts);
  addAround(group, shape, opening, thickness, parts, materials, shutters, radius);
  return group;
}
