// Changes the shape of the building by moving one corner of it.
import { touchesOn, wallsThrough } from './joints.js';
import { findSpot } from './openings.js';
import { add, distance, samePlace, towards } from './plane.js';
import { wallProblem } from './wall-plan.js';

/** Puts doors and windows back into a wall that changed length. Returns false when they no longer fit. */
function refit(wall, before, walls) {
  const openings = wall.openings;
  // They keep their distance to the end that stayed where it was.
  const shift = samePlace(wall.b, before.b) ? wall.length - before.length : samePlace(wall.a, before.a) ? 0 : (wall.length - before.length) / 2;
  const touches = touchesOn(wall, walls);
  wall.openings = [];
  for (const o of openings) {
    const spot = findSpot(wall, o.type, o.x + shift + o.width / 2, o.y + o.height / 2, { size: o, touches });
    if (!spot) return false;
    wall.openings.push({ ...o, ...spot });
  }
  return true;
}

/**
 * Moves everything that ends at from to the place to. Walls that stand against a moved wall move along.
 * Returns { walls, problem }, where walls is a new list and problem says why it cannot stand like that.
 */
export function reshape(walls, from, to) {
  const next = structuredClone(walls);
  const moves = [[from, to]];
  const done = [];
  while (moves.length) {
    const [old, place] = moves.shift();
    if (done.some((p) => samePlace(p, old))) continue;
    done.push(old);
    walls.forEach((wall, i) => {
      for (const end of ['a', 'b']) if (samePlace(wall[end], old)) next[i][end] = [...place];
    });
    walls.forEach((wall, i) => {
      if (!samePlace(wall.a, old) && !samePlace(wall.b, old)) return;
      for (const other of walls) {
        for (const end of [other.a, other.b]) {
          const [hit] = other === wall ? [] : wallsThrough(end, [wall]);
          if (!hit) continue;
          const { a, b } = next[i];
          // This may be worked out again when the other end of the wall moves too.
          moves.push([end, add(a, towards(a, b), (hit.along / wall.length) * distance(a, b))]);
        }
      }
    });
  }

  const changed = next.filter((wall, i) => !samePlace(wall.a, walls[i].a) || !samePlace(wall.b, walls[i].b));
  for (const wall of changed) wall.length = distance(wall.a, wall.b);
  let problem = null;
  for (const wall of changed) {
    const others = next.filter((w) => w !== wall);
    problem ??= wallProblem(others.map((w) => (changed.includes(w) ? { ...w, openings: [] } : w)), wall.a, wall.b);
    if (!problem && !refit(wall, walls[next.indexOf(wall)], next)) problem = 'openings';
  }
  return { walls: next, problem };
}
