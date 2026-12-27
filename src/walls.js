// Puts a wall together: its timber or masonry, what grows on it, and its doors and windows.
import * as THREE from 'three';
import { buildBeams } from './beams.js';
import { createBoxes } from './boxes.js';
import { buildCobwebs } from './cobwebs.js';
import { cutOut } from './cutout.js';
import { buildDoor } from './doors.js';
import { describe } from './finishes.js';
import { buildIce } from './ice.js';
import { buildMasonry } from './masonry.js';
import { buildMoss } from './moss.js';
import { buildVines } from './vines.js';
import { cutShape, rectangle } from './polygons.js';
import { buildPlaster } from './plaster.js';
import { buildTimber } from './timber.js';
import { buildWindow } from './windows.js';

const BUILDERS = { wood: buildTimber, stone: buildMasonry, plaster: buildPlaster };

/**
 * Builds the wall itself, with its beams. shapes, when given, collects the outlines of all planks and
 * stones, before openings are cut out of them. Moss and vines grow along those.
 */
function buildStructure(wall, materials, shapes = null) {
  const { length, openings, finish } = wall;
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
  if (finish.beams !== 'none') group.add(buildBeams(wall, materials, shapes && ((shape) => shapes.push(shape))));
  return group;
}

/** The result is centred on x = 0, stands on y = 0 and faces along z. */
export function buildWall(wall, materials) {
  const { length, thickness, openings, finish } = wall;
  const shapes = finish.special === 'vines' ? [] : null;
  const group = buildStructure(wall, materials, shapes);
  if (shapes) group.add(buildVines(wall, shapes.flatMap((shape) => shape.map((a, i) => [a, shape[(i + 1) % shape.length]])), materials));
  if (finish.special === 'mossy') {
    group.add(buildMoss(wall, materials, () => {
      const outlines = [];
      return { bare: buildStructure({ ...wall, openings: [] }, materials, outlines), shapes: outlines };
    }));
  }
  if (finish.special === 'icy') group.add(buildIce(wall, materials));
  if (finish.special === 'cobwebs') group.add(buildCobwebs(wall, materials, group));

  for (const opening of openings) {
    const part = opening.type === 'door'
      ? buildDoor(opening, thickness, materials)
      : buildWindow(opening, thickness, materials);
    part.position.set(opening.x + opening.width / 2 - length / 2, opening.y, 0);
    // Doors and windows stay flat when the wall is bent.
    part.userData.opening = { x: part.position.x, width: opening.width };
    // Lets the scene find and swing the leaves that belong to this opening.
    for (const child of part.children) if (child.userData.openAngle) child.userData.openingId = opening.id;
    group.add(part);
  }
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.material !== materials.glass && !o.userData.noShadow;
    o.receiveShadow = true;
  });
  return group;
}
