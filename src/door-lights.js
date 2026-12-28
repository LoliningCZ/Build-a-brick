// Glass in doors: where it sits, the frame around each pane, and the lights above and beside a door.
import * as THREE from 'three';
import { addBand, halfOutline, level } from './bands.js';
import { ONLY_GLASS } from './door-looks.js';
import { glassMaterial } from './glass.js';
import { acrossAt, addPiece } from './pieces.js';
import { addRibbon, moulding, rod } from './ribbon.js';
import { outlineOf, rowsOf, widen } from './window-shapes.js';

const ARCHES = ['round-arch', 'pointed', 'ogee', 'trefoil', 'horseshoe', 'tudor', 'low-arch', 'triangle'];
const boundsOf = (points) => {
  const [xs, ys] = [0, 1].map((k) => points.map((p) => p[k]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const moved = (points, x, y) => points.map(([u, v]) => [u + x, v + y]);

/** Makes a shape smaller until it lies inside another. make(scale) gives the shape. */
function fit(make, inside) {
  let shape = make(1);
  for (let scale = 1; scale > 0.12; scale *= 0.88) {
    shape = make(scale);
    if (shape.every(([x, y]) => {
      const row = acrossAt(inside, y);
      return row && x >= row[0] - 1e-6 && x <= row[1] + 1e-6;
    })) break;
  }
  return shape;
}

/**
 * The panes in one leaf: { regions, shared }. shared is true when a picture goes on in the other leaf.
 * leaf is { outline, width, height, edge, pair, shape }, measured from the hinge.
 */
export function regionsOf(light, leaf) {
  const { regions, shared = false } = placesOf(light, leaf);
  // On a tiny door there may be no room left for some of them.
  return { regions: regions.filter((points) => points.length > 2 && rowsOf(points).length), shared };
}

function placesOf(light, { outline, width, height, edge, pair, shape }) {
  const rim = (far) => widen(outline, -Math.min(far, width * 0.17));
  const inner = rim(0.075);
  const middle = (y) => {
    const row = acrossAt(inner, y) ?? [0, width];
    return (row[0] + row[1]) / 2;
  };
  const centred = (kind, wide, tall, y) => fit((k) => moved(outlineOf(kind, wide * k, tall * k), middle(y), y - (tall * k) / 2), inner);
  switch (light) {
    case 'peephole': return { regions: [centred('straight', Math.min(0.19, width * 0.32), Math.min(0.22, height * 0.12), height * 0.73)] };
    case 'pane': return { regions: [centred('straight', Math.min(0.4, width * 0.5), Math.min(0.5, height * 0.25), height * 0.71)] };
    case 'circle': {
      const size = Math.min(0.42, width * 0.6, height * 0.28);
      return { regions: [centred('round', size, size, height * 0.69)] };
    }
    case 'slits': {
      const step = Math.min(0.15, width * 0.22);
      const tall = Math.min(0.55, height * 0.26);
      return { regions: [-1, 0, 1].map((i) => fit((k) => moved(outlineOf('straight', step * 0.42 * k, tall * k), middle(height * 0.69) + i * step * k, height * 0.69 - (tall * k) / 2), inner)), shared: false };
    }
    case 'arched': return { regions: [centred('round-arch', Math.min(0.62, width * 0.62), Math.min(1, height * 0.44), height * 0.66)] };
    case 'top': return { regions: [level(rim(0.1), [height * 0.5, Infinity])], shared: true };
    case 'coloured': {
      const kind = ARCHES.includes(shape) ? shape : 'pointed';
      if (!pair) return { regions: [centred(kind, Math.min(1.1, width * 0.68), Math.min(1.3, height * 0.5), height * 0.66)] };
      // One arch over both leaves.
      const half = (k) => moved(halfOutline(outlineOf(kind, edge * 1.36 * k, Math.min(1.5, height * 0.5) * k), -1, 0.08), edge, height * 0.43 + (1 - k) * 0.3);
      return { regions: [fit(half, inner)], shared: true };
    }
    case 'all': {
      const inside = rim(0.09);
      return { regions: [level(inside, [height * 0.07, height * 0.4]), level(inside, [height * 0.4 + 0.075, Infinity])], shared: true };
    }
    case 'screen': return { regions: [level(rim(0.06), [height * 0.27, Infinity])], shared: true };
    case 'mosaic': return { regions: [rim(0.04)], shared: true };
    default: return { regions: [] };
  }
}

/** The glass itself. toDoor turns a place in the pane into one in the whole picture, which reaches over [x0, y0, x1, y1]. */
function sheet(points, [x0, y0, x1, y1], toDoor, material, z) {
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))));
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, (toDoor(position.getX(i)) - x0) / (x1 - x0), (position.getY(i) - y0) / (y1 - y0));
  const glass = new THREE.Mesh(geometry, material);
  glass.position.z = z;
  glass.userData.noShadow = true;
  return glass;
}
const materialFor = (kind, [x0, y0, x1, y1], dark) => glassMaterial(kind, x1 - x0, y1 - y0, { tint: dark, shape: 'straight' });

/** The holes for the panes, for cutHoles. side is -1 for the right leaf of a pair. */
export const lightHoles = (regions, side) => regions.map((points) => ({ x: 0, y: 0, steps: rowsOf(points.map(([x, y]) => [side * x, y])) }));

/** Puts the panes in a leaf. Returns meshes, and adds the frames to wood, and bars to iron. face is how far the door stands out. */
export function addPanes({ light, glass }, { regions, shared }, { edge, thick, dark, side, pair, face }, wood, iron) {
  const slim = ONLY_GLASS.includes(light);
  return regions.flatMap((points) => {
    const around = widen(points, slim ? 0.012 : light === 'slits' ? 0.014 : 0.032);
    if (light === 'peephole') {
      addBand(iron, around, points, -thick - 0.034, face + 0.012, () => '#ffffff');
      const [x0, y0, x1, y1] = boundsOf(points);
      for (const t of [0.25, 0.5, 0.75]) {
        addRibbon(iron, [[x0 + (x1 - x0) * t, y0 - 0.01], [x0 + (x1 - x0) * t, y1 + 0.01]], rod(0.006, -0.012));
        addRibbon(iron, [[x0 - 0.01, y0 + (y1 - y0) * t], [x1 + 0.01, y0 + (y1 - y0) * t]], rod(0.006, -0.003));
      }
      return [];
    }
    addBand(wood, around, points, -thick - (slim ? 0.004 : 0.034), face + (slim ? 0.005 : 0.014), () => dark);
    const bounds = boundsOf(points);
    const toDoor = shared && pair ? (x) => x - side * edge : (x) => x;
    if (shared) {
      const all = regions.map(boundsOf);
      const [low, high] = [Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[3]))];
      const [left, right] = [Math.min(...all.map((b) => b[0])), Math.max(...all.map((b) => b[2]))];
      bounds.splice(0, 4, ...(pair ? [left - edge, low, edge - left, high] : [left, low, right, high]));
    }
    // The leaf on the right is a mirror image, but its glass is not.
    return [sheet(points.map(([x, y]) => [side * x, y]), bounds, pair && shared ? toDoor : side > 0 ? toDoor : (x) => bounds[0] + bounds[2] + x, materialFor(glass, bounds, dark), -thick * 0.5)];
  });
}

/** A fixed window of any shape, with a slim frame. */
function addFixed(group, boxes, points, kind, { tint, dark, plain }) {
  const inner = widen(points, -0.032);
  addBand(boxes, points, inner, -0.03, 0.03, () => tint);
  const bounds = boundsOf(points);
  group.add(sheet(points, bounds, (x) => x, plain ?? materialFor(kind, bounds, dark), 0));
}

/** Where a line from the middle of the foot of a fan reaches its edge. */
function rayTo(points, [cx, cy], angle) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  let far = 0;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    const [ex, ey] = [x1 - x0, y1 - y0];
    const cross = dx * ey - dy * ex;
    if (Math.abs(cross) < 1e-9) return;
    const t = ((x0 - cx) * ey - (y0 - cy) * ex) / cross;
    const u = ((x0 - cx) * dy - (y0 - cy) * dx) / cross;
    if (u >= -1e-6 && u <= 1 + 1e-6) far = Math.max(far, t);
  });
  return [cx + dx * far, cy + dy * far];
}

/** The fixed window above a door. With wooden bars, they spread like a fan. */
export function addFan(group, boxes, points, look, materials, colors) {
  const plain = look.glass === 'bars';
  addFixed(group, boxes, points, look.glass, { ...colors, plain: plain && materials.glass });
  if (!plain) return;
  const [x0, y0, x1, y1] = boundsOf(points);
  const foot = [(x0 + x1) / 2, y0 + 0.02];
  const small = Math.min((x1 - x0) * 0.16, (y1 - y0) * 0.4);
  const bar = moulding(0.018, -0.014, 0.016);
  const count = Math.max(4, Math.round((x1 - x0) / 0.2));
  const arc = (r) => Array.from({ length: 13 }, (_, i) => [foot[0] + r * Math.cos((i * Math.PI) / 12), foot[1] + r * Math.sin((i * Math.PI) / 12)]);
  addRibbon(boxes, arc(small), bar, { tint: colors.tint });
  for (let i = 1; i < count; i++) {
    const angle = (i * Math.PI) / count;
    addRibbon(boxes, [[foot[0] + small * Math.cos(angle), foot[1] + small * Math.sin(angle)], rayTo(points, foot, angle)], bar, { tint: colors.tint, offset: i * 0.2 });
  }
}

/** A narrow window beside a door, above a closed panel. */
export function addSide(group, boxes, wood, points, look, colors) {
  const [, y0, , y1] = boundsOf(points);
  const sill = y0 + Math.min(0.55, (y1 - y0) * 0.28);
  addFixed(group, boxes, level(points, [sill + 0.03, Infinity]), look.glass, colors);
  addPiece(boxes, points, { y0: sill - 0.03, y1: sill + 0.03 }, -0.05, 0.05, { behind: true, along: [1, 0], tint: colors.tint });
  const below = level(points, [-Infinity, sill - 0.03]);
  addPiece(wood, below, {}, -0.025, 0.02, { behind: true, tint: colors.paint[0], offset: 0.4 });
  addPiece(wood, widen(below, -0.04), {}, 0.019, 0.032, { tint: colors.paint[1], offset: 0.8 });
}
