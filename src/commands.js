// Every change to the building goes through here, which is what makes undo and redo work.
import { widestOpening } from './curve.js';
import { doorSizeFor } from './door-looks.js';
import { findFloor, settleFloors } from './floor-plan.js';
import { cutWall, fillGaps, findOpenRooms, followGaps, removeWall } from './gaps.js';
import { touchesOn } from './joints.js';
import { applyFinish, createWall, findWall, wallOfOpening } from './model.js';
import { findSpot, resizeSpot } from './openings.js';
import { lookOf, sizeFor } from './window-looks.js';
import { bendWall, reshape } from './reshape.js';
import { faceOutwards } from './rooms.js';

export function createCommands(model, onChange) {
  const past = [];
  const future = [];
  // The looks you last gave to a door and to a window. New ones take them over.
  const latest = { door: null, window: null };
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

  const newId = () => model.nextId++;

  /** Puts a new list of walls in place of the old one. */
  function setWalls(walls, gaps) {
    Object.assign(model, { walls, gaps });
    faceOutwards(model.walls, model.gaps);
  }

  const locate = (openingId) => {
    const wall = wallOfOpening(model, openingId);
    return [wall, wall?.openings.find((o) => o.id === openingId)];
  };

  function change(edit) {
    keep();
    const before = snapshot();
    const result = edit();
    const rooms = findOpenRooms(model.walls, model.gaps);
    // A gap only matters as the side of a room.
    model.gaps = model.gaps.filter(({ id }) => rooms.some(({ wallIds }) => wallIds.includes(id)));
    model.floors = settleFloors(model.floors, rooms, newId);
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
    addOpening: (wallId, type, x, y, { look, size } = {}) => change(() => {
      const wall = findWall(model, wallId);
      const spot = wall && findSpot(wall, type, x, y, { ...(size && { size }), touches: touchesOn(wall, model.walls) });
      if (!spot) return null;
      const id = model.nextId++;
      wall.openings.push({ id, type, ...spot, ...(look && { look: { ...look } }) });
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
    /** Changes the look of a window. With another shape it also gets the best size for that, unless it was scaled by hand. */
    setWindow: (id, look) => change(() => {
      latest.window = look;
      const [wall, opening] = locate(id);
      const size = look.shape !== lookOf(opening).shape && !wall.bend && sizeFor(opening, look.shape);
      const spot = size && findSpot(wall, 'window', opening.x + opening.width / 2, opening.y + opening.height / 2, { ignoreId: id, size, touches: touchesOn(wall, model.walls) });
      Object.assign(opening, spot, { look: { ...look } });
    }),
    /** The same for a door. One with a fan or side windows is larger too. */
    setDoor: (id, look) => change(() => {
      latest.door = look;
      const [wall, opening] = locate(id);
      const best = doorSizeFor(opening, look);
      const size = best && { ...best, width: Math.min(best.width, widestOpening(wall, 'door')) };
      const spot = size && findSpot(wall, 'door', opening.x + opening.width / 2, opening.height / 2, { ignoreId: id, size, touches: touchesOn(wall, model.walls) });
      Object.assign(opening, spot, { look: structuredClone(look) });
    }),
    removeOpening: (id) => change(() => {
      const [wall] = locate(id);
      if (wall) wall.openings = wall.openings.filter((o) => o.id !== id);
    }),
    /** Builds a wall from a to b, with the look of another one if given. Returns its id. */
    addWall: (a, b, like) => change(() => {
      const id = model.nextId++;
      const wall = createWall(id, a, b, like?.finish, like?.height);
      setWalls([...model.walls, wall], fillGaps(model.gaps, wall, newId));
      return id;
    }),
    /** Moves a corner, with all walls that meet there. Does nothing when they would not fit. */
    moveCorner: (from, to) => change(() => {
      const { walls, problem } = reshape(model.walls, from, to);
      if (problem) return;
      setWalls(walls, followGaps(model.gaps, model.walls, walls));
    }),
    /** Bends a wall into part of a circle, or makes it straight with 0. Does nothing when it would not fit. */
    bendWall: (id, bend) => change(() => {
      const { walls, problem } = bendWall(model.walls, id, bend);
      if (problem) return;
      setWalls(walls, followGaps(model.gaps, model.walls, walls));
    }),
    removeWall: (id) => change(() => {
      const { walls, gaps } = removeWall(model.walls, model.gaps, id, newId);
      setWalls(walls, gaps);
    }),
    /** Takes a piece out of a wall. What stays are walls of their own. Returns how many. */
    cutWall: (id, from, to) => change(() => {
      const before = model.walls.length;
      const { walls, gaps } = cutWall(model.walls, model.gaps, id, from, to, newId);
      setWalls(walls, gaps);
      return walls.length - before + 1;
    }),
    /** Takes away the floor of a room that has a gap. A closed room always has one. */
    removeFloor: (id) => change(() => {
      const { wallIds } = findFloor(model, id);
      model.gaps = model.gaps.filter((gap) => !wallIds.includes(gap.id));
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

    latestLook: (type) => latest[type],
    undo: () => step(past, future),
    redo: () => step(future, past),
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
