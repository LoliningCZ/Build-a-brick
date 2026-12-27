// Every change to the building goes through here, which is what makes undo and redo work.
import { findFloor, settleFloors } from './floor-plan.js';
import { touchesOn } from './joints.js';
import { applyFinish, createWall, findWall, wallOfOpening } from './model.js';
import { findSpot, resizeSpot } from './openings.js';
import { bendWall, reshape } from './reshape.js';
import { faceOutwards, findRooms } from './rooms.js';

export function createCommands(model, onChange) {
  const past = [];
  const future = [];
  // The building as it was before a slider started to move.
  let beforeTrying = null;

  const snapshot = () => JSON.stringify(model);
  const restore = (text) => Object.assign(model, JSON.parse(text));

  /** Ends a series of tries as one step, so undo goes back to where the slider was. */
  function keep() {
    if (beforeTrying && beforeTrying !== snapshot()) {
      past.push(beforeTrying);
      future.length = 0;
    }
    beforeTrying = null;
  }

  const locate = (openingId) => {
    const wall = wallOfOpening(model, openingId);
    return [wall, wall?.openings.find((o) => o.id === openingId)];
  };

  function change(edit) {
    keep();
    const before = snapshot();
    const result = edit();
    model.floors = settleFloors(model.floors, findRooms(model.walls), () => model.nextId++);
    if (snapshot() !== before) {
      past.push(before);
      future.length = 0;
      onChange();
    }
    return result;
  }

  function step(from, to) {
    keep();
    if (!from.length) return;
    to.push(snapshot());
    restore(from.pop());
    onChange();
  }

  return {
    /** Adds a door or window near the given point. Returns its id, or null when there is no room. */
    addOpening: (wallId, type, x, y) => change(() => {
      const wall = findWall(model, wallId);
      const spot = wall && findSpot(wall, type, x, y, { touches: touchesOn(wall, model.walls) });
      if (!spot) return null;
      const id = model.nextId++;
      wall.openings.push({ id, type, ...spot });
      return id;
    }),
    moveOpening: (id, x, y) => change(() => {
      const [wall, opening] = locate(id);
      const spot = opening && findSpot(wall, opening.type, x, y, { ignoreId: id, size: opening, touches: touchesOn(wall, model.walls) });
      if (spot) Object.assign(opening, spot);
    }),
    resizeOpening: (id, edges, x, y) => change(() => {
      const [wall, opening] = locate(id);
      if (opening) Object.assign(opening, resizeSpot(wall, opening, edges, x, y, touchesOn(wall, model.walls)));
    }),
    removeOpening: (id) => change(() => {
      const [wall] = locate(id);
      if (wall) wall.openings = wall.openings.filter((o) => o.id !== id);
    }),
    /** Builds a wall from a to b, with the look of another one if given. Returns its id. */
    addWall: (a, b, like) => change(() => {
      const id = model.nextId++;
      model.walls.push(createWall(id, a, b, like?.finish, like?.height));
      faceOutwards(model.walls);
      return id;
    }),
    /** Moves a corner, with all walls that meet there. Does nothing when they would not fit. */
    moveCorner: (from, to) => change(() => {
      const { walls, problem } = reshape(model.walls, from, to);
      if (problem) return;
      model.walls = walls;
      faceOutwards(model.walls);
    }),
    /** Bends a wall into part of a circle, or makes it straight with 0. Does nothing when it would not fit. */
    bendWall: (id, bend) => change(() => {
      const { walls, problem } = bendWall(model.walls, id, bend);
      if (problem) return;
      model.walls = walls;
      faceOutwards(model.walls);
    }),
    removeWall: (id) => change(() => {
      model.walls = model.walls.filter((w) => w.id !== id);
      faceOutwards(model.walls);
    }),
    /** Changes a wall's material, shape, type or special finish. */
    setFinish: (wallId, finish) => change(() => applyFinish(findWall(model, wallId), { ...finish })),
    /** Shows a finish right away while a slider moves. keepFinish makes it a single step for undo. */
    tryFinish: (wallId, finish) => {
      beforeTrying ??= snapshot();
      applyFinish(findWall(model, wallId), { ...finish });
      onChange();
    },
    /** Changes the look of a floor. */
    setFloor: (id, finish) => change(() => {
      findFloor(model, id).finish = { ...finish };
    }),
    tryFloor: (id, finish) => {
      beforeTrying ??= snapshot();
      findFloor(model, id).finish = { ...finish };
      onChange();
    },
    keepFinish: () => {
      keep();
      onChange();
    },

    undo: () => step(past, future),
    redo: () => step(future, past),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
