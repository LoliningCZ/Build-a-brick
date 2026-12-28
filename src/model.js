// The building as plain data. Nothing in here knows about three.js.
// All lengths are in metres. A wall runs over the ground from a to b, which are [x, z] places,
// in a straight line or along part of a circle (see curve.js for its bend).
// Along a wall, x runs from 0 at a to wall.length at b, and y up from the ground.
// Seen from its outside, a is the left end and b the right end.
// gaps are the places where a piece was cut out of a wall; see gaps.js.
// Doors and windows have a look; see door-looks.js and window-looks.js.
// floors has one floor for every room; see floor-plan.js.

import { lengthOf } from './curve.js';
import { defaultFinish, describe } from './finishes.js';

/** Starting and smallest sizes. Every door and window can be scaled freely from there. */
export const OPENING_TYPES = {
  door: { width: 1.05, height: 2.1, minWidth: 0.65, minHeight: 1.1, onFloor: true },
  window: { width: 1.2, height: 1.15, minWidth: 0.4, minHeight: 0.4, onFloor: false },
};

/** Solid wall that must stay around every opening, so the frame never leaves the wall. */
export const MARGIN = { side: 0.4, top: 0.34, bottom: 0.36, between: 0.24 };

export const WALL_HEIGHT = 3;

/** Gives a wall a finish. Stone needs a thicker wall than planks. */
export function applyFinish(wall, finish) {
  wall.finish = finish;
  wall.thickness = describe(finish).shape.thickness;
}

export function createWall(id, a, b, finish = defaultFinish('wood'), height = WALL_HEIGHT, bend = 0) {
  const wall = { id, a: [...a], b: [...b], bend, length: lengthOf(a, b, bend), height, openings: [] };
  applyFinish(wall, { ...finish });
  return wall;
}

/** Turns a wall around, so its outside is on the other side. Its doors and windows stay in place. */
export function turnAround(wall) {
  [wall.a, wall.b] = [wall.b, wall.a];
  if (wall.bend) wall.bend = -wall.bend;
  for (const o of wall.openings) o.x = wall.length - o.x - o.width;
}

export function createModel() {
  return { version: 8, nextId: 2, walls: [createWall(1, [-4, 0], [4, 0])], gaps: [], floors: [] };
}

export const findWall = (model, id) => model.walls.find((w) => w.id === id);
export const wallOfOpening = (model, id) => model.walls.find((w) => w.openings.some((o) => o.id === id));
