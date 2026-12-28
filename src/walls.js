// Puts a wall together: its timber or masonry, what grows on it, and its doors and windows.
import * as THREE from 'three';
import { buildBeams } from './beams.js';
import { createBoxes } from './boxes.js';
import { buildCobwebs } from './cobwebs.js';
import { curvesWindows, radiusOf } from './curve.js';
import { cutOut } from './cutout.js';
import { buildDoor } from './doors.js';
import { describe } from './finishes.js';
import { cutHoles } from './holes.js';
import { buildIce } from './ice.js';
import { buildMasonry } from './masonry.js';
import { buildMoss } from './moss.js';
import { buildVines } from './vines.js';
import { cutShape, rectangle } from './polygons.js';
import { buildPlaster } from './plaster.js';
import { buildTimber } from './timber.js';
import { isPair, shapeIn, shuttersIn, spaceOf } from './window-looks.js';
import { buildWindow, holeFor } from './windows.js';

const BUILDERS = { wood: buildTimber, stone: buildMasonry, plaster: buildPlaster };

/**
 * Builds the wall itself, with its beams. shapes, when given, collects the outlines of all planks and
 * stones, before openings are cut out of them. Moss and vines grow along those.
 */
function buildStructure(wall, materials, shapes = null) {
  const { length, finish } = wall;
  // Only square holes are left open while building. The others are cut out of the finished wall.
  const isStraight = (opening) => shapeIn(wall, opening) === 'straight';
  const openings = wall.openings.filter(isStraight);
  const boxes = createBoxes();
  // Hands over each solid piece of a rectangle, already moved so the wall is centred.
  const each = (rect, use) => {
    shapes?.push(rectangle(rect.x0, rect.y0, rect.x1, rect.y1));
    for (const p of cutOut(rect, openings)) use({ ...p, x0: p.x0 - length / 2, x1: p.x1 - length / 2 });
  };
  // The same for a shape with slanted sides.
  const eachShape = (shape, use) => {
    shapes?.push(shape);
    for (const part of cutShape(shape, openings)) use(part.map(([x, y]) => [x - length / 2, y]));
  };

  const group = new THREE.Group();
  BUILDERS[finish.material]({ wall, type: describe(finish).type, boxes, each, eachShape, group, materials });
  group.add(new THREE.Mesh(boxes.build(), materials.forWall(finish)));
  cutHoles(group, wall.openings.filter((o) => !isStraight(o)).map((o) => ({ x: o.x + o.width / 2 - length / 2, y: o.y, steps: holeFor(shapeIn(wall, o), o) })));
  // Beams go around every window at some distance, whatever its shape.
  if (finish.beams !== 'none') group.add(buildBeams(wall, materials, shapes && ((shape) => shapes.push(shape))));
  return group;
}

/** How much space there is on the left and right of a window for its shutters, as [left, right]. */
function roomBeside(wall, opening) {
  const { x, y, width, height } = opening;
  const room = [x - 0.1, wall.length - x - width - 0.1];
  for (const o of [...wall.openings, ...(wall.touches ?? [])]) {
    if (o === opening || o.y > y + height + 0.1 || o.y + o.height < y - 0.1) continue;
    const side = o.x + o.width / 2 > x + width / 2 ? 1 : 0;
    const gap = side ? o.x - x - width : x - o.x - o.width;
    // Two windows with shutters share the space between them.
    const shares = o.type === 'window' && isPair(shuttersIn(wall, o));
    room[side] = Math.min(room[side], shares ? gap / 2 : gap - 0.1);
  }
  return room.map((r) => r - 0.05);
}

/** The result is centred on x = 0, stands on y = 0 and faces along z. */
export function buildWall(wall, materials) {
  const { length, thickness, openings, finish } = wall;
  // What grows on a wall leaves room for shutters and the like.
  const roomy = { ...wall, openings: openings.map((o) => spaceOf(wall, o)) };
  const shapes = finish.special === 'vines' ? [] : null;
  const group = buildStructure(wall, materials, shapes);
  if (shapes) group.add(buildVines(roomy, shapes.flatMap((shape) => shape.map((a, i) => [a, shape[(i + 1) % shape.length]])), materials));
  if (finish.special === 'mossy') {
    group.add(buildMoss(roomy, materials, () => {
      const outlines = [];
      return { bare: buildStructure({ ...wall, openings: [] }, materials, outlines), shapes: outlines };
    }));
  }
  if (finish.special === 'icy') group.add(buildIce(roomy, materials));
  if (finish.special === 'cobwebs') group.add(buildCobwebs(wall, materials, group, roomy.openings));

  for (const opening of openings) {
    const part = opening.type === 'door'
      ? buildDoor(opening, thickness, materials)
      : buildWindow(opening, thickness, materials, shapeIn(wall, opening), curvesWindows(wall) ? radiusOf(wall) : Infinity, { kind: shuttersIn(wall, opening), room: roomBeside(wall, opening) });
    part.position.set(opening.x + opening.width / 2 - length / 2, opening.y, 0);
    // Lets the scene find and swing the leaves that belong to this opening.
    for (const child of part.children) if (child.userData.move) child.userData.openingId = opening.id;
    // Doors stay flat when the wall is bent. Of a window, only the panes do.
    if (opening.type === 'window' && curvesWindows(wall)) {
      for (const child of [...part.children]) {
        const { pane } = child.userData;
        child.position.add(part.position);
        const holder = new THREE.Group().add(child);
        if (pane) holder.userData.opening = { x: part.position.x + pane.x, width: pane.width };
        group.add(holder);
      }
    } else {
      part.userData.opening = { x: part.position.x, width: opening.width };
      group.add(part);
    }
  }
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.material !== materials.glass && !o.userData.noShadow;
    o.receiveShadow = true;
  });
  return group;
}
