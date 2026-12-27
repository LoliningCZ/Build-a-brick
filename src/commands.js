// Every change to the building goes through here, which is what makes undo and redo work.
import { applyFinish } from './model.js';
import { findSpot, resizeSpot } from './openings.js';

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

  function change(edit) {
    keep();
    const before = snapshot();
    const result = edit();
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
    addOpening: (type, x, y) => change(() => {
      const spot = findSpot(model.wall, type, x, y);
      if (!spot) return null;
      const id = model.nextId++;
      model.wall.openings.push({ id, type, ...spot });
      return id;
    }),
    moveOpening: (id, x, y) => change(() => {
      const opening = model.wall.openings.find((o) => o.id === id);
      const spot = opening && findSpot(model.wall, opening.type, x, y, { ignoreId: id, size: opening });
      if (spot) Object.assign(opening, spot);
    }),
    resizeOpening: (id, edges, x, y) => change(() => {
      const opening = model.wall.openings.find((o) => o.id === id);
      if (opening) Object.assign(opening, resizeSpot(model.wall, opening, edges, x, y));
    }),
    removeOpening: (id) => change(() => {
      model.wall.openings = model.wall.openings.filter((o) => o.id !== id);
    }),
    /** Changes the wall's material, shape, type or special finish. */
    setFinish: (finish) => change(() => applyFinish(model.wall, { ...finish })),
    /** Shows a finish right away while a slider moves. keepFinish makes it a single step for undo. */
    tryFinish: (finish) => {
      beforeTrying ??= snapshot();
      applyFinish(model.wall, { ...finish });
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
