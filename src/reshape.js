// Changes the shape of the building, by moving one corner of it or by bending a wall.
import { lengthOf, mostBendAround, placeAt } from './curve.js';
import { touchesOn, wallsThrough } from './joints.js';
import { findSpot } from './openings.js';
import { samePlace } from './plane.js';
import { wallProblem } from './wall-plan.js';

/** Puts doors and windows back into a wall that changed length. Returns false when they no longer fit. */
function refit(wall, before, walls) {
  const openings = wall.openings;
  // They keep their distance to the end that stayed where it was.
  const longer = wall.length - before.length;
  const shift = samePlace(wall.a, before.a) === samePlace(wall.b, before.b) ? longer / 2 : samePlace(wall.b, before.b) ? longer : 0;
  const touches = touchesOn(wall, walls);
  wall.openings = [];
  for (const o of openings) {
    const spot = findSpot(wall, o.type, o.x + shift + o.width / 2, o.y + o.height / 2, { size: o, touches });
    if (!spot) return false;
    wall.openings.push({ ...o, ...spot });
  }
  return true;
}

/** The places where other walls stand against a wall, with where they go when it changes. */
const followers = (walls, wall, changed) => walls.flatMap((other) => (other === wall ? [] : [other.a, other.b])
  .flatMap((end) => wallsThrough(end, [wall]).map(({ along }) => [end, placeAt(changed, (along / wall.length) * changed.length)])));

/** Carries out moves, a list of [old place, new place], in next, which starts as a copy of walls. */
function follow(walls, next, moves) {
  const done = [];
  while (moves.length) {
    const [old, place] = moves.shift();
    if (done.some((p) => samePlace(p, old))) continue;
    done.push(old);
    walls.forEach((wall, i) => {
      if (!samePlace(wall.a, old) && !samePlace(wall.b, old)) return;
      for (const end of ['a', 'b']) if (samePlace(wall[end], old)) next[i][end] = [...place];
      next[i].length = lengthOf(next[i].a, next[i].b, next[i].bend);
    });
    // This may be worked out again when the other end of such a wall moves too.
    walls.forEach((wall, i) => {
      if (samePlace(wall.a, old) || samePlace(wall.b, old)) moves.push(...followers(walls, wall, next[i]));
    });
  }

  const changed = next.filter((wall, i) => !samePlace(wall.a, walls[i].a) || !samePlace(wall.b, walls[i].b) || wall.bend !== walls[i].bend);
  let problem = null;
  for (const wall of changed) {
    const others = next.filter((w) => w !== wall);
    problem ??= wallProblem(others.map((w) => (changed.includes(w) ? { ...w, openings: [] } : w)), wall.a, wall.b, wall.bend);
    if (!problem && !refit(wall, walls[next.indexOf(wall)], next)) problem = 'openings';
  }
  return { walls: next, problem };
}

/**
 * Moves everything that ends at from to the place to. Walls that stand against a moved wall move along.
 * Returns { walls, problem }, where walls is a new list and problem says why it cannot stand like that.
 */
export const reshape = (walls, from, to) => follow(walls, structuredClone(walls), [[from, to]]);

/** Bends a wall between its two ends. Returns the same as reshape. */
export function bendWall(walls, id, bend) {
  const next = structuredClone(walls);
  const i = walls.findIndex((w) => w.id === id);
  Object.assign(next[i], { bend, length: lengthOf(walls[i].a, walls[i].b, bend) });
  return follow(walls, next, followers(walls, walls[i], next[i]));
}

/** The most a wall can bend before one of its doors or windows no longer fits. */
export const mostBend = (wall) => Math.min(...[0.1, ...wall.openings.map((o) => o.width)].map((width) => mostBendAround(wall, width)));
