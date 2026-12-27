// The building as plain data. Nothing in here knows about three.js.
// All lengths are in metres. A wall runs over the ground from a to b, which are [x, z] places.
// Along a wall, x runs from 0 at a to wall.length at b, and y up from the ground.
// Seen from its outside, a is the left end and b the right end.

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

export function createWall(id, a, b, finish = defaultFinish('wood'), height = WALL_HEIGHT) {
  const wall = { id, a: [...a], b: [...b], length: Math.hypot(b[0] - a[0], b[1] - a[1]), height, openings: [] };
  applyFinish(wall, { ...finish });
  return wall;
}

/** Turns a wall around, so its outside is on the other side. Its doors and windows stay in place. */
export function turnAround(wall) {
  [wall.a, wall.b] = [wall.b, wall.a];
  for (const o of wall.openings) o.x = wall.length - o.x - o.width;
}

export function createModel() {
  return { version: 3, nextId: 2, walls: [createWall(1, [-4, 0], [4, 0])] };
}

export const findWall = (model, id) => model.walls.find((w) => w.id === id);
export const wallOfOpening = (model, id) => model.walls.find((w) => w.openings.some((o) => o.id === id));
