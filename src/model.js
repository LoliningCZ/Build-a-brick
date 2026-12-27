// The building as plain data. Nothing in here knows about three.js.
// All lengths are in metres. Along a wall, x runs from 0 to wall.length and y up from the ground.

import { defaultFinish, describe } from './finishes.js';

/** Starting and smallest sizes. Every door and window can be scaled freely from there. */
export const OPENING_TYPES = {
  door: { width: 1.05, height: 2.1, minWidth: 0.65, minHeight: 1.1, onFloor: true },
  window: { width: 1.2, height: 1.15, minWidth: 0.4, minHeight: 0.4, onFloor: false },
};

/** Solid wall that must stay around every opening, so the frame never leaves the wall. */
export const MARGIN = { side: 0.4, top: 0.34, bottom: 0.36, between: 0.24 };

/** Gives the wall a finish. Stone needs a thicker wall than planks. */
export function applyFinish(wall, finish) {
  wall.finish = finish;
  wall.thickness = describe(finish).shape.thickness;
}

export function createModel() {
  const wall = { length: 8, height: 3, openings: [] };
  applyFinish(wall, defaultFinish('wood'));
  return { version: 2, nextId: 1, wall };
}
