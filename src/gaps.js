// Cuts pieces out of walls. Where a piece was taken out, the building remembers a gap: a line without a wall that
// still counts as a side of its room, so the floor stays and keeps following the walls around it.
// A gap has the same measures as a wall, { id, a, b, bend, length, thickness, openings }, but is never built.
import { directionAt, lengthOf, placeAt, placeOn, radiusOf } from './curve.js';
import { MARGIN } from './model.js';
import { cross, distance, dot, samePlace } from './plane.js';
import { findRooms } from './rooms.js';
import { SHORTEST_WALL, wallProblem } from './wall-plan.js';

export const SMALLEST_CUT = 0.3;
/** A gap that gets smaller than this is closed. */
const CLOSED = 0.05;
const CLOSE_BY = 0.05;

const createGap = (id, a, b, bend, thickness) => ({ id, a: [...a], b: [...b], bend, length: lengthOf(a, b, bend), thickness, openings: [] });
/** The part of a wall or gap from one place along it to another. */
const partOf = (line, from, to) => ({ a: placeAt(line, from), b: placeAt(line, to), bend: (line.bend * (to - from)) / line.length });

/**
 * What a cut from one place along a wall to another takes away: { from, to, openings, pieces }. Leftovers that are
 * too short to stand go too. openings are the doors and windows that go, and pieces the parts that stay, as [from, to].
 */
export function planCut(wall, from, to) {
  // Next to a door or window that stays, enough wall stays to hold it.
  for (const { x, width } of wall.openings) {
    const [left, right] = [x - MARGIN.side, x + width + MARGIN.side];
    if (from >= x + width && from < right && to - right >= SMALLEST_CUT) from = right;
    if (to <= x && to > left && left - from >= SMALLEST_CUT) to = left;
  }
  if (from < SHORTEST_WALL) from = 0;
  if (wall.length - to < SHORTEST_WALL) to = wall.length;
  const pieces = [[0, from], [to, wall.length]].filter(([p, q]) => q > p);
  const stays = (o) => pieces.some(([p, q]) => o.x >= p + MARGIN.side - 1e-6 && o.x + o.width <= q - MARGIN.side + 1e-6);
  return { from, to, pieces, openings: wall.openings.filter((o) => !stays(o)) };
}

/** Joins gaps that lie in one line, or on one circle, with no wall between them. */
function joinGaps(gaps, walls) {
  const joined = [...gaps];
  const turned = (gap) => ({ ...gap, a: gap.b, b: gap.a, bend: -gap.bend });
  const next = () => {
    for (const first of joined) {
      for (const other of joined) {
        if (first === other) continue;
        for (const p of [first, turned(first)]) {
          for (const q of [other, turned(other)]) {
            if (!samePlace(p.b, q.a) || walls.some((w) => samePlace(w.a, p.b) || samePlace(w.b, p.b))) continue;
            const [d, e] = [directionAt(p, p.length), directionAt(q, 0)];
            const sameCurve = Math.abs(1 / radiusOf(p) - 1 / radiusOf(q)) < 0.001;
            if (sameCurve && dot(d, e) > 0 && Math.abs(cross(d, e)) < 0.001) return [first, other, createGap(first.id, p.a, q.b, p.bend + q.bend, first.thickness)];
          }
        }
      }
    }
    return null;
  };
  for (let found = next(); found; found = next()) {
    const [first, other, whole] = found;
    joined.splice(joined.indexOf(first), 1, whole);
    joined.splice(joined.indexOf(other), 1);
  }
  return joined;
}

/** Cuts a wall. Returns { walls, gaps }: the parts that stay are walls of their own, with their doors and windows. */
export function cutWall(walls, gaps, id, from, to, newId) {
  const wall = walls.find((w) => w.id === id);
  const plan = planCut(wall, from, to);
  const parts = plan.pieces.map(([p, q], i) => {
    const { a, b, bend } = partOf(wall, p, q);
    const openings = wall.openings.filter((o) => !plan.openings.includes(o) && o.x >= p && o.x < q).map((o) => ({ ...o, x: o.x - p }));
    return { ...structuredClone(wall), id: i ? newId() : wall.id, a, b, bend, length: lengthOf(a, b, bend), openings };
  });
  const { a, b, bend } = partOf(wall, plan.from, plan.to);
  const left = walls.flatMap((w) => (w === wall ? parts : [w]));
  return { walls: left, gaps: joinGaps([...gaps, createGap(newId(), a, b, bend, wall.thickness)], left) };
}

/** Takes a wall away. Beside a gap the room is open already, so there the gap only gets longer. */
export function removeWall(walls, gaps, id, newId) {
  const wall = walls.find((w) => w.id === id);
  const left = walls.filter((w) => w !== wall);
  const beside = wall && gaps.some((gap) => [gap.a, gap.b].some((p) => samePlace(p, wall.a) || samePlace(p, wall.b)));
  return { walls: left, gaps: beside ? joinGaps([...gaps, createGap(newId(), wall.a, wall.b, wall.bend, wall.thickness)], left) : gaps };
}

/** Moves gaps along when the walls they lie between change from before to after. */
export function followGaps(gaps, before, after) {
  const follow = (place) => {
    for (const wall of before) {
      const now = after.find((w) => w.id === wall.id);
      if (!now) continue;
      if (samePlace(wall.a, place)) return now.a;
      if (samePlace(wall.b, place)) return now.b;
    }
    for (const wall of before) {
      const now = after.find((w) => w.id === wall.id);
      const { along, off } = placeOn(wall, place);
      if (now && Math.abs(off) < 0.01 && along > 0 && along < wall.length) return placeAt(now, (along / wall.length) * now.length);
    }
    return place;
  };
  return gaps.map((gap) => createGap(gap.id, follow(gap.a), follow(gap.b), gap.bend, gap.thickness)).filter(({ a, b }) => distance(a, b) > CLOSED);
}

/** Closes gaps where a new wall stands in them. */
export function fillGaps(gaps, wall, newId) {
  return gaps.flatMap((gap) => {
    const ends = [placeOn(gap, wall.a), placeOn(gap, wall.b)];
    if (!gap.bend && !wall.bend && ends.every(({ off }) => Math.abs(off) < CLOSE_BY)) {
      const [from, to] = ends.map(({ along }) => Math.max(0, Math.min(gap.length, along))).sort((p, q) => p - q);
      if (to - from < CLOSED) return [gap];
      return [[0, from], [to, gap.length]].filter(([p, q]) => q - p > CLOSED).map(([p, q], i) => {
        const { a, b } = partOf(gap, p, q);
        return createGap(i ? newId() : gap.id, a, b, 0, gap.thickness);
      });
    }
    const same = (samePlace(gap.a, wall.a) && samePlace(gap.b, wall.b)) || (samePlace(gap.a, wall.b) && samePlace(gap.b, wall.a));
    return same || wallProblem([gap], wall.a, wall.b, wall.bend) === 'overlap' ? [] : [gap];
  });
}

/** All rooms, including those with a gap. Gaps alone do not make a room. */
export function findOpenRooms(walls, gaps) {
  return findRooms([...walls, ...gaps]).filter(({ wallIds }) => wallIds.some((id) => walls.some((w) => w.id === id)));
}
